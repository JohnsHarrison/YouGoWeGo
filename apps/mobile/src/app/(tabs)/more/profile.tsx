import { useState } from 'react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { DeleteAccount } from '@/components/delete-account';
import { DinerProfile } from '@/components/diner-profile';
import { MoreBack } from '@/components/more-back';
import { CreatorProfileForm } from '@/components/creator-profile-form';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { ScoreSummary } from '@/components/ratings';
import { RestaurantProfileForm } from '@/components/restaurant-profile-form';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { formatPhone } from '@/lib/collab-status';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export default function ProfileScreen() {
  const { session, profile } = useAuth();

  if (profile?.role === 'diner') return <DinerProfile />;

  return (
    <Screen title="Profile">
      <MoreBack />
      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          Signed in as
        </ThemedText>
        <ThemedText type="smallBold">{session?.user.email}</ThemedText>
      </Card>

      {profile && (profile.role === 'creator' || profile.role === 'restaurant') ? (
        <ScoreSummary userId={profile.id} />
      ) : null}
      {profile?.role === 'creator' ? <CreatorProfileForm /> : null}
      {profile?.role === 'restaurant' ? <RestaurantProfileForm /> : null}
      {profile?.role !== 'admin' ? <ContactForm /> : null}

      <Button label="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
      <DeleteAccount />
    </Screen>
  );
}

/** Phone number, shared with the other side only after they accept an offer (PRD 6.4). */
function ContactForm() {
  const { session } = useAuth();
  const userId = session!.user.id;
  const { state } = useLoad(async () => {
    const row = unwrap<{ phone: string | null }>(
      await supabase.from('contact_details').select('phone').eq('user_id', userId).single(),
    );
    return row?.phone ?? '';
  }, [userId]);

  return (
    <Section title="Contact">
      <ThemedText type="small" themeColor="textSecondary">
        Your email and phone are shared only with partners whose collab is accepted.
      </ThemedText>
      <LoadView state={state}>{(phone) => <PhoneField userId={userId} initial={phone} />}</LoadView>
    </Section>
  );
}

function PhoneField({ userId, initial }: { userId: string; initial: string }) {
  const [phone, setPhone] = useState(() => formatPhone(initial));
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    try {
      const digits = phone.replace(/\D/g, '');
      if (digits && digits.length !== 10) {
        throw new Error('Enter the full 10-digit phone number, like (555) 555-5555.');
      }
      unwrap(
        await supabase
          .from('contact_details')
          .update({ phone: digits ? phone : null })
          .eq('user_id', userId),
      );
      setMessage('Saved.');
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  return (
    <>
      <TextField
        placeholder="Phone (optional)"
        keyboardType="phone-pad"
        inputMode="tel"
        autoComplete="tel"
        value={phone}
        onChangeText={(text) => {
          setMessage(null);
          setPhone((previous) => formatPhone(text, previous));
        }}
      />
      {message ? <Message>{message}</Message> : null}
      <Button label="Save phone" variant="secondary" onPress={save} />
    </>
  );
}
