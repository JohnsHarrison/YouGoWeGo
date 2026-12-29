import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AdminAccountTools } from '@/components/admin-account-tools';
import { AdminDinerMarks } from '@/components/admin-diner-marks';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { ScoreSummary } from '@/components/ratings';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { describeAvailability } from '@/lib/availability';
import type { AvatarInfo } from '@/lib/avatar';
import { displayPhone, formatDate, formatHandle } from '@/lib/collab-status';
import { openUserLink } from '@/lib/links';
import { platformName } from '@/lib/socials';
import { loadAdminNames } from '@/lib/queries';
import { goBack } from '@/lib/navigation';
import { rpc, supabase } from '@/lib/supabase';
import type {
  ApprovalStatus,
  CreatorPlatform,
  CreatorProfile,
  PortfolioSample,
  Profile,
  RestaurantProfile,
} from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

/**
 * A creator's or restaurant's full profile. Restaurants use it to review a creator's
 * samples before offering (PRD 5.4); admins use it to approve accounts.
 */
export default function AccountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile: me } = useAuth();
  const isAdmin = me?.role === 'admin';

  const { state, reload } = useLoad(async () => {
    const profile = unwrap(
      await supabase
        .from('profiles')
        .select('id, role, approval_status, display_name, review_note, avatar_path, avatar_bg, avatar_fg')
        .eq('id', id)
        .single(),
    ) as Profile & AvatarInfo;
    // Only returned when contact sharing is allowed (accepted collab, or admin).
    const contact = unwrap(
      await supabase.from('contact_details').select('email, phone').eq('user_id', id).maybeSingle(),
    ) as { email: string | null; phone: string | null } | null;
    const reviews = isAdmin ? await loadReviews(id) : [];

    if (profile.role === 'creator') {
      const [creator, platforms, samples] = await Promise.all([
        supabase.from('creator_profiles').select('*').eq('user_id', id).maybeSingle(),
        supabase.from('creator_platforms').select('*').eq('creator_id', id),
        supabase.from('portfolio_samples').select('*').eq('creator_id', id).order('created_at'),
      ]);
      return {
        profile,
        contact,
        reviews,
        creator: unwrap(creator) as CreatorProfile | null,
        platforms: unwrap(platforms) as CreatorPlatform[],
        samples: unwrap(samples) as PortfolioSample[],
        restaurant: null,
      };
    }
    const restaurant = unwrap(
      await supabase.from('restaurant_profiles').select('*').eq('user_id', id).maybeSingle(),
    ) as RestaurantProfile | null;
    return { profile, contact, reviews, creator: null, platforms: [], samples: [], restaurant };
  }, [id, isAdmin]);

  return (
    <Screen variant="stack">
      <LoadView state={state}>
        {(data) => (
          <>
            <Stack.Screen options={{ title: data.profile.display_name ?? 'Profile' }} />
            <View style={styles.header}>
              {data.profile.role === 'creator' || data.profile.role === 'restaurant' ? (
                <Avatar info={data.profile} kind={data.profile.role} size={72} />
              ) : data.profile.role === 'diner' ? (
                <Avatar info={data.profile} kind="creator" size={72} />
              ) : null}
              <ThemedText type="subtitle" style={styles.headerName}>
                {data.profile.display_name ?? 'Unnamed'}
              </ThemedText>
            </View>
            {data.profile.role === 'creator' || data.profile.role === 'restaurant' ? (
              <ScoreSummary userId={id} />
            ) : null}

            {data.creator ? (
              <CreatorDetails
                creator={data.creator}
                platforms={data.platforms}
                samples={data.samples}
              />
            ) : null}
            {data.restaurant ? <RestaurantDetails restaurant={data.restaurant} /> : null}

            {data.contact ? (
              <Section title="Contact">
                <Card>
                  <ThemedText type="small">{data.contact.email ?? '—'}</ThemedText>
                  {data.contact.phone ? (
                    <ThemedText type="small">{displayPhone(data.contact.phone)}</ThemedText>
                  ) : null}
                </Card>
              </Section>
            ) : null}

            {isAdmin && data.profile.role === 'diner' ? (
              <Card>
                <ThemedText type="small" themeColor="textSecondary">
                  Diner account. Diners need no approval, and their profile is private.
                </ThemedText>
              </Card>
            ) : null}
            {isAdmin && data.profile.role === 'diner' ? <AdminDinerMarks userId={id} /> : null}
            {isAdmin && data.profile.role !== 'diner' ? (
              <ReviewHistory status={data.profile.approval_status} reviews={data.reviews} />
            ) : null}
            {isAdmin && data.profile.approval_status === 'pending' ? (
              <ReviewActions userId={id} onDone={reload} />
            ) : null}
            {isAdmin && data.profile.role ? (
              <AdminAccountTools
                userId={id}
                role={data.profile.role}
                status={data.profile.approval_status}
                acceptingOffers={data.creator?.accepting_offers ?? null}
                onDone={reload}
              />
            ) : null}
          </>
        )}
      </LoadView>
    </Screen>
  );
}

type Review = {
  approved: boolean;
  note: string | null;
  createdAt: string;
  reviewer: string | null;
};

/** Every approve / send-back decision on this account, newest first (admins only). */
async function loadReviews(userId: string): Promise<Review[]> {
  const rows = unwrap(
    await supabase
      .from('account_reviews')
      .select('approved, note, created_at, reviewer_id')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ) as { approved: boolean; note: string | null; created_at: string; reviewer_id: string | null }[];
  const names = await loadAdminNames(rows.flatMap((r) => (r.reviewer_id ? [r.reviewer_id] : [])));
  return rows.map((r) => ({
    approved: r.approved,
    note: r.note,
    createdAt: r.created_at,
    reviewer: r.reviewer_id ? (names[r.reviewer_id] ?? null) : null,
  }));
}

const STATUS_TEXT: Record<ApprovalStatus, string> = {
  draft: 'Still filling in their profile',
  pending: 'Waiting for review',
  approved: 'Approved',
  rejected: 'Sent back for changes',
  suspended: 'Suspended',
};

function ReviewHistory({ status, reviews }: { status: ApprovalStatus; reviews: Review[] }) {
  return (
    <Section title="Review">
      <ThemedText type="smallBold">Status: {STATUS_TEXT[status]}</ThemedText>
      {reviews.map((r, i) => (
        <Card key={i}>
          <ThemedText type="small">
            {r.approved ? 'Approved' : 'Sent back for changes'}
            {r.reviewer ? ` by ${r.reviewer}` : ' (reviewer not recorded)'} on{' '}
            {formatDate(r.createdAt)}
          </ThemedText>
          {r.note ? (
            <ThemedText type="small" themeColor="textSecondary">
              Note: {r.note}
            </ThemedText>
          ) : null}
        </Card>
      ))}
    </Section>
  );
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <Card>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="small">{value}</ThemedText>
    </Card>
  );
}

function CreatorDetails({
  creator,
  platforms,
  samples,
}: {
  creator: CreatorProfile;
  platforms: CreatorPlatform[];
  samples: PortfolioSample[];
}) {
  const theme = useTheme();
  return (
    <>
      <Section title="Past work">
        {samples.map((s) => (
          <Pressable key={s.id} onPress={() => openUserLink(s.url)}>
            <Card>
              <ThemedText type="linkPrimary" numberOfLines={1}>
                {s.url}
              </ThemedText>
              {s.caption ? <ThemedText type="small">{s.caption}</ThemedText> : null}
            </Card>
          </Pressable>
        ))}
      </Section>
      <Section title="Platforms">
        {platforms.map((x) => (
          <Card key={x.id}>
            <ThemedText type="small">
              {platformName(x)}: {formatHandle(x.handle)}
              {x.follower_count !== null ? ` · ${x.follower_count.toLocaleString()} followers` : ''}
            </ThemedText>
          </Card>
        ))}
      </Section>
      <Section title="About">
        <Field
          label="Food they love"
          value={[creator.cuisines.join(', '), creator.cuisine_notes].filter(Boolean).join(' · ')}
        />
        <Field label="City" value={creator.city} />
        {creator.accepting_offers === false ? (
          // Saved hours stay visible but faded: they aren't in effect while offers are paused.
          <Card>
            <ThemedText type="small" themeColor="textSecondary">
              Availability
            </ThemedText>
            <ThemedText type="smallBold" style={{ color: theme.warning }}>
              ⚠ Not accepting offers right now
            </ThemedText>
            <ThemedText type="small" style={styles.paused}>
              {[...describeAvailability(creator.weekly_availability), creator.availability]
                .filter(Boolean)
                .join('\n') || 'No hours set'}
            </ThemedText>
          </Card>
        ) : (
          <Field
            label="Availability"
            value={
              [...describeAvailability(creator.weekly_availability), creator.availability]
                .filter(Boolean)
                .join('\n') || 'Not set yet: can’t get offers until it is'
            }
          />
        )}
        <Field label="Bio" value={creator.bio} />
      </Section>
    </>
  );
}

function RestaurantDetails({ restaurant: r }: { restaurant: RestaurantProfile }) {
  return (
    <Section title="About">
      <Field label="Address" value={[r.address, r.city].filter(Boolean).join(', ')} />
      <Field label="Hours" value={describeAvailability(r.hours).join('\n') || null} />
      <Field label="Cuisine" value={r.cuisines.join(', ')} />
      <Field label="Specialties" value={r.specialties} />
      <Field label="Vibe" value={[r.vibe_tags.join(', '), r.vibe_notes].filter(Boolean).join(' · ')} />
      <Field
        label="Looking for"
        value={[
          r.seeking_platforms.join(', '),
          r.seeking_style,
          r.min_audience ? `${r.min_audience.toLocaleString()}+ followers` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      />
    </Section>
  );
}

function ReviewActions({ userId, onDone }: { userId: string; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  async function review(approve: boolean) {
    setMessage(null);
    try {
      await rpc('admin_review_account', { target: userId, approve, note: note.trim() || null });
      onDone();
      goBack();
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  return (
    <Section title="Review">
      <TextField
        placeholder="Note to them (required if rejecting)"
        multiline
        value={note}
        onChangeText={setNote}
      />
      {message ? <Message>{message}</Message> : null}
      <Button label="Approve" onPress={() => review(true)} />
      <Button
        label="Send back for changes"
        variant="secondary"
        disabled={!note.trim()}
        onPress={() => review(false)}
      />
    </Section>
  );
}

const styles = StyleSheet.create({
  paused: {
    opacity: 0.45,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  headerName: {
    flex: 1,
  },
});
