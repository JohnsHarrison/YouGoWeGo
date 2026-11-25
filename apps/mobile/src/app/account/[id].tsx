import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { openUserLink } from '@/lib/links';
import { rpc, supabase } from '@/lib/supabase';
import type {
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

  const { state, reload } = useLoad(async () => {
    const profile = unwrap(
      await supabase
        .from('profiles')
        .select('id, role, approval_status, display_name, review_note')
        .eq('id', id)
        .single(),
    ) as Profile;
    // Only returned when contact sharing is allowed (accepted collab, or admin).
    const contact = unwrap(
      await supabase.from('contact_details').select('email, phone').eq('user_id', id).maybeSingle(),
    ) as { email: string | null; phone: string | null } | null;

    if (profile.role === 'creator') {
      const [creator, platforms, samples] = await Promise.all([
        supabase.from('creator_profiles').select('*').eq('user_id', id).maybeSingle(),
        supabase.from('creator_platforms').select('*').eq('creator_id', id),
        supabase.from('portfolio_samples').select('*').eq('creator_id', id).order('created_at'),
      ]);
      return {
        profile,
        contact,
        creator: unwrap(creator) as CreatorProfile | null,
        platforms: unwrap(platforms) as CreatorPlatform[],
        samples: unwrap(samples) as PortfolioSample[],
        restaurant: null,
      };
    }
    const restaurant = unwrap(
      await supabase.from('restaurant_profiles').select('*').eq('user_id', id).maybeSingle(),
    ) as RestaurantProfile | null;
    return { profile, contact, creator: null, platforms: [], samples: [], restaurant };
  }, [id]);

  return (
    <Screen variant="stack">
      <LoadView state={state}>
        {(data) => (
          <>
            <Stack.Screen options={{ title: data.profile.display_name ?? 'Profile' }} />
            <ThemedText type="subtitle">{data.profile.display_name ?? 'Unnamed'}</ThemedText>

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
                    <ThemedText type="small">{data.contact.phone}</ThemedText>
                  ) : null}
                </Card>
              </Section>
            ) : null}

            {me?.role === 'admin' && data.profile.approval_status === 'pending' ? (
              <ReviewActions userId={id} onDone={reload} />
            ) : null}
            {me?.role === 'admin' && data.profile.approval_status !== 'pending' ? (
              <Message>Account status: {data.profile.approval_status}</Message>
            ) : null}
          </>
        )}
      </LoadView>
    </Screen>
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
              {x.platform}: {x.handle}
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
        <Field label="Availability" value={creator.availability} />
        <Field label="Bio" value={creator.bio} />
      </Section>
    </>
  );
}

function RestaurantDetails({ restaurant: r }: { restaurant: RestaurantProfile }) {
  return (
    <Section title="About">
      <Field label="Address" value={[r.address, r.city].filter(Boolean).join(', ')} />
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
      router.back();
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
