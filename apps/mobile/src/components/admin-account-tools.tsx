import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChipSelect } from '@/components/chip-select';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { formatDate } from '@/lib/collab-status';
import { ACCOUNT_REASONS } from '@/lib/end-reasons';
import { loadAdminNames } from '@/lib/queries';
import { rpc, supabase } from '@/lib/supabase';
import type { ApprovalStatus, UserRole } from '@/lib/types';

export type AccountAction = {
  id: number;
  action: 'warn' | 'suspend' | 'unsuspend' | 'pause_offers';
  reason: string | null;
  message: string | null;
  admin_id: string | null;
  created_at: string;
  acknowledged_at: string | null;
};

const ACTION_TEXT: Record<AccountAction['action'], string> = {
  warn: 'Warned',
  suspend: 'Suspended',
  unsuspend: 'Unsuspended',
  pause_offers: 'Accepting offers turned off',
};

export function accountReasonLabel(code: string | null) {
  return ACCOUNT_REASONS.find((r) => r.code === code)?.label ?? null;
}

/**
 * Case 15: an admin acts on a whole account. Warn (policy violation), turn off a creator's
 * Accepting offers (user request), suspend, or unsuspend. Suspending ends every open collab
 * as "Cancelled by MeGoWeGo" with no penalty to the other side.
 */
export function AdminAccountTools({
  userId,
  role,
  status,
  acceptingOffers,
  onDone,
}: {
  userId: string;
  role: UserRole;
  status: ApprovalStatus;
  acceptingOffers: boolean | null;
  onDone: () => void;
}) {
  const theme = useTheme();
  const [reason, setReason] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmSuspend, setConfirmSuspend] = useState(false);

  const { state: history, reload: reloadHistory } = useLoad(async () => {
    const rows = unwrap(
      await supabase
        .from('account_actions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
    ) as AccountAction[];
    const names = await loadAdminNames(rows.flatMap((r) => (r.admin_id ? [r.admin_id] : [])));
    return { rows, names };
  }, [userId]);

  if (role !== 'creator' && role !== 'restaurant' && role !== 'diner') return null;
  const suspended = status === 'suspended';

  async function act(name: string, args: Record<string, unknown>) {
    setBusy(true);
    setMessage(null);
    try {
      await rpc(name, { target: userId, ...args });
      setReason(null);
      setText('');
      setConfirmSuspend(false);
      reloadHistory();
      onDone();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const messageText = text.trim() || null;
  const noteNeeded = reason === 'other';

  const suspendButton = !confirmSuspend ? (
    <Button
      label="Suspend this account"
      variant="secondary"
      disabled={busy || (noteNeeded && !messageText)}
      onPress={() => setConfirmSuspend(true)}
    />
  ) : (
    <>
      <ThemedText type="small" style={{ color: theme.danger }}>
        Suspending hides them everywhere and ends every open collab as &quot;Cancelled by
        MeGoWeGo&quot;. The other side isn&apos;t penalized. They can still sign in to see why.
      </ThemedText>
      <Button
        label={busy ? 'Suspending…' : 'Yes, suspend'}
        disabled={busy}
        onPress={() => act('admin_suspend_user', { reason, message: messageText })}
      />
      <Button
        label="Don't suspend"
        variant="secondary"
        disabled={busy}
        onPress={() => setConfirmSuspend(false)}
      />
    </>
  );

  return (
    <Section title="Account actions">
      <View style={[styles.box, { borderColor: theme.danger }]}>
        {suspended ? (
          <>
            <ThemedText type="smallBold" style={{ color: theme.danger }}>
              This account is suspended.
            </ThemedText>
            <TextField
              placeholder="Message to them (optional)"
              multiline
              value={text}
              onChangeText={setText}
            />
            <Button
              label={busy ? 'Saving…' : 'Unsuspend'}
              disabled={busy}
              onPress={() => act('admin_unsuspend_user', { message: messageText })}
            />
          </>
        ) : (
          <>
            <ThemedText type="smallBold">Reason</ThemedText>
            <ChipSelect
              options={ACCOUNT_REASONS.map((r) => r.label)}
              selected={reason ? [accountReasonLabel(reason)!] : []}
              onChange={(next) => {
                const picked = next.find((n) => n !== accountReasonLabel(reason));
                setReason(ACCOUNT_REASONS.find((r) => r.label === picked)?.code ?? null);
                setConfirmSuspend(false);
                setMessage(null);
              }}
            />
            {reason ? (
              <TextField
                placeholder={
                  reason === 'policy_violation'
                    ? 'Message to them (required for a warning)'
                    : noteNeeded
                      ? 'Message to them (required)'
                      : 'Message to them (optional)'
                }
                multiline
                value={text}
                onChangeText={setText}
              />
            ) : null}

            {reason === 'policy_violation' ? (
              <>
                <ThemedText type="small" themeColor="textSecondary">
                  Try this first: warn them. They see your message on their home screen.
                </ThemedText>
                <Button
                  label={busy ? 'Sending…' : 'Warn instead'}
                  disabled={busy || !messageText}
                  onPress={() => act('admin_warn_user', { reason, message: messageText })}
                />
              </>
            ) : null}

            {reason === 'user_request' && role === 'creator' ? (
              <>
                <ThemedText type="small" themeColor="textSecondary">
                  {acceptingOffers === false
                    ? 'Their Accepting offers is already off.'
                    : 'Try this first: turn off their Accepting offers. They stay visible but get no new offers.'}
                </ThemedText>
                {acceptingOffers !== false ? (
                  <Button
                    label={busy ? 'Saving…' : 'Turn off their Accepting offers instead'}
                    disabled={busy}
                    onPress={() => act('admin_pause_offers', { message: messageText })}
                  />
                ) : null}
              </>
            ) : null}

            {reason === 'user_request' && role === 'diner' ? (
              <ThemedText type="small" themeColor="textSecondary">
                Diners can delete their own account in their profile. Suspend only if they want
                to keep it but stop using it.
              </ThemedText>
            ) : null}

            {reason === 'user_request' && role === 'restaurant' ? (
              <ThemedText type="small" themeColor="textSecondary">
                Suggest they stop sending offers. Suspend only if they want to be hidden from
                guests too.
              </ThemedText>
            ) : null}

            {reason ? suspendButton : null}
          </>
        )}
        {message ? <Message>{message}</Message> : null}
      </View>

      {history.status === 'ready' && history.data.rows.length ? (
        history.data.rows.map((a) => (
          <Card key={a.id}>
            <ThemedText type="small">
              {ACTION_TEXT[a.action]}
              {a.admin_id && history.data.names[a.admin_id] ? ` by ${history.data.names[a.admin_id]}` : ''}{' '}
              on {formatDate(a.created_at)}
              {a.reason ? ` · ${accountReasonLabel(a.reason) ?? a.reason}` : ''}
            </ThemedText>
            {a.message ? (
              <ThemedText type="small" themeColor="textSecondary">
                Message: {a.message}
              </ThemedText>
            ) : null}
            {a.action === 'warn' ? (
              <ThemedText type="small" themeColor="textSecondary">
                {a.acknowledged_at ? `Seen ${formatDate(a.acknowledged_at)}` : 'Not seen yet'}
              </ThemedText>
            ) : null}
          </Card>
        ))
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
});
