import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { AvatarPicker } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChipSelect } from '@/components/chip-select';
import { CityStateField } from '@/components/city-state-field';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { countWaitingOffers, WaitingOffersPrompt } from '@/components/waiting-offers';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { hasHours, NoHoursWarning } from '@/components/no-hours-warning';
import { WeeklyAvailabilityPicker } from '@/components/weekly-availability-picker';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { availabilityError, type WeeklyAvailability } from '@/lib/availability';
import { formatCountInput, formatHandle, parseCount } from '@/lib/collab-status';
import { isWebUrl } from '@/lib/links';
import { CUISINES, PLATFORMS } from '@/lib/options';
import { supabase } from '@/lib/supabase';
import { splitCityState } from '@/lib/us-states';
import type { CreatorPlatform, CreatorProfile, PortfolioSample } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

export const MIN_SAMPLES = 3;

type PlatformDraft = { platform: string; siteName: string; handle: string; followers: string };

/** The platform after the last one picked, stopping at "Other". */
function nextPlatform(last: string | undefined) {
  if (!last) return PLATFORMS[0];
  const i = PLATFORMS.indexOf(last as (typeof PLATFORMS)[number]);
  return i === -1 ? 'Other' : PLATFORMS[Math.min(i + 1, PLATFORMS.length - 1)];
}
type SampleDraft = { url: string; caption: string };

type FormData = {
  displayName: string;
  profile: CreatorProfile | null;
  platforms: CreatorPlatform[];
  samples: PortfolioSample[];
};

/** Creator profile (PRD 5.1). Loads the saved profile, edits it, and saves everything. */
export function CreatorProfileForm({ onSaved }: { onSaved?: () => void }) {
  const { session } = useAuth();
  const userId = session!.user.id;

  const { state } = useLoad<FormData>(async () => {
    const [profile, creator, platforms, samples] = await Promise.all([
      supabase.from('profiles').select('display_name').eq('id', userId).single(),
      supabase.from('creator_profiles').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('creator_platforms').select('*').eq('creator_id', userId),
      supabase.from('portfolio_samples').select('*').eq('creator_id', userId).order('created_at'),
    ]);
    return {
      displayName: unwrap(profile).display_name ?? '',
      profile: unwrap(creator),
      platforms: unwrap(platforms),
      samples: unwrap(samples),
    };
  }, [userId]);

  return (
    <LoadView state={state}>
      {(data) => <Form userId={userId} initial={data} onSaved={onSaved} />}
    </LoadView>
  );
}

function Form({
  userId,
  initial,
  onSaved,
}: {
  userId: string;
  initial: FormData;
  onSaved?: () => void;
}) {
  const p = initial.profile;
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [cuisines, setCuisines] = useState<string[]>(p?.cuisines ?? []);
  const [cuisineNotes, setCuisineNotes] = useState(p?.cuisine_notes ?? '');
  const [city, setCity] = useState(p?.city ?? '');
  const [availability, setAvailability] = useState(p?.availability ?? '');
  const [weekly, setWeekly] = useState<WeeklyAvailability>(p?.weekly_availability ?? {});
  const [warnNoHours, setWarnNoHours] = useState(false);
  const [accepting, setAccepting] = useState(p?.accepting_offers ?? true);
  const [acceptingNote, setAcceptingNote] = useState<string | null>(null);
  const [bio, setBio] = useState(p?.bio ?? '');
  const [platforms, setPlatforms] = useState<PlatformDraft[]>(
    initial.platforms.length > 0
      ? initial.platforms.map((x) => ({
          platform: x.platform,
          siteName: x.site_name ?? '',
          handle: formatHandle(x.handle),
          followers: formatCountInput(x.follower_count?.toString() ?? ''),
        }))
      : [{ platform: 'TikTok', siteName: '', handle: '', followers: '' }],
  );
  const [samples, setSamples] = useState<SampleDraft[]>(() => {
    const saved = initial.samples.map((s) => ({ url: s.url, caption: s.caption ?? '' }));
    while (saved.length < MIN_SAMPLES) saved.push({ url: '', caption: '' });
    return saved;
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  /** Offers still waiting when Accepting offers is turned off (case 17). */
  const [waiting, setWaiting] = useState(0);

  /** Saved straight away once the profile exists, so it takes effect without pressing Save. */
  async function toggleAccepting(on: boolean) {
    setAccepting(on);
    setAcceptingNote(null);
    if (!p) return;
    const { error } = await supabase
      .from('creator_profiles')
      .update({ accepting_offers: on })
      .eq('user_id', userId);
    if (error) {
      setAccepting(!on);
      setAcceptingNote(error.message);
    } else {
      setAcceptingNote(
        on ? 'You’re accepting offers again.' : 'Offers paused. Your availability is saved.',
      );
      setWaiting(on ? 0 : await countWaitingOffers(userId));
    }
  }

  function updatePlatform(index: number, change: Partial<PlatformDraft>) {
    setPlatforms((list) => list.map((x, i) => (i === index ? { ...x, ...change } : x)));
  }

  function updateSample(index: number, change: Partial<SampleDraft>) {
    setSamples((list) => list.map((x, i) => (i === index ? { ...x, ...change } : x)));
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      if (!displayName.trim()) throw new Error('Enter your name.');
      const filledPlatforms = platforms.filter((x) => x.handle.trim());
      const filledSamples = samples.filter((s) => s.url.trim());
      if (filledPlatforms.some((x) => x.platform === 'Other' && !x.siteName.trim())) {
        throw new Error('Add the name of the website for each "Other" handle.');
      }
      const platformNames = filledPlatforms.map((x) =>
        x.platform === 'Other' ? `other:${x.siteName.trim().toLowerCase()}` : x.platform,
      );
      if (new Set(platformNames).size !== platformNames.length) {
        throw new Error('Each platform can only be listed once.');
      }
      if (city.trim() && !splitCityState(city).state)
        throw new Error('Pick the state for your city.');
      const timeProblem = availabilityError(weekly);
      if (timeProblem) throw new Error(timeProblem);
      const badSample = filledSamples.find((s) => !isWebUrl(s.url));
      if (badSample) {
        throw new Error(`"${badSample.url.trim()}" isn't a link. Use the full https:// address.`);
      }

      unwrap(
        await supabase
          .from('profiles')
          .update({ display_name: displayName.trim() })
          .eq('id', userId),
      );
      unwrap(
        await supabase.from('creator_profiles').upsert({
          user_id: userId,
          cuisines,
          cuisine_notes: cuisineNotes.trim() || null,
          city: city.trim() || null,
          availability: availability.trim() || null,
          weekly_availability: weekly,
          accepting_offers: accepting,
          bio: bio.trim() || null,
          updated_at: new Date().toISOString(),
        }),
      );

      // Platforms and samples are small lists: replace them wholesale.
      unwrap(await supabase.from('creator_platforms').delete().eq('creator_id', userId));
      if (filledPlatforms.length > 0) {
        unwrap(
          await supabase.from('creator_platforms').insert(
            filledPlatforms.map((x) => ({
              creator_id: userId,
              platform: x.platform,
              site_name: x.platform === 'Other' ? x.siteName.trim() : null,
              handle: formatHandle(x.handle),
              follower_count: parseCount(x.followers),
            })),
          ),
        );
      }
      unwrap(await supabase.from('portfolio_samples').delete().eq('creator_id', userId));
      if (filledSamples.length > 0) {
        unwrap(
          await supabase.from('portfolio_samples').insert(
            filledSamples.map((s) => ({
              creator_id: userId,
              url: s.url.trim(),
              caption: s.caption.trim() || null,
            })),
          ),
        );
      }
      setMessage('Saved.');
      onSaved?.();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      // Saving without hours is allowed, but they won't get offers (migration 0023).
      setWarnNoHours(!hasHours(weekly));
      setBusy(false);
    }
  }

  return (
    <View style={styles.form}>
      <AvatarPicker userId={userId} kind="creator" />
      <TextField
        label="Your name (required)"
        value={displayName}
        onChangeText={setDisplayName}
        autoComplete="name"
        textContentType="name"
      />

      <Section title="Food you love">
        <ChipSelect options={CUISINES} selected={cuisines} onChange={setCuisines} />
        <TextField
          placeholder="Anything else? (e.g. hole-in-the-wall tacos, natural wine)"
          value={cuisineNotes}
          onChangeText={setCuisineNotes}
        />
      </Section>

      <Section title="Where you post">
        {platforms.map((x, i) => (
          <Card key={i}>
            <ChipSelect
              options={PLATFORMS}
              selected={[x.platform]}
              onChange={(next) => {
                const picked = next.find((n) => n !== x.platform);
                if (picked) updatePlatform(i, { platform: picked });
              }}
            />
            {x.platform === 'Other' ? (
              <TextField
                placeholder="Website name (required, e.g. Substack)"
                accessibilityLabel="Website name, required"
                maxLength={60}
                value={x.siteName}
                onChangeText={(text) => updatePlatform(i, { siteName: text })}
              />
            ) : null}
            <TextField
              placeholder="@handle"
              autoCapitalize="none"
              value={x.handle}
              onChangeText={(text) => updatePlatform(i, { handle: formatHandle(text) })}
            />
            <TextField
              placeholder="Followers (optional)"
              keyboardType="number-pad"
              value={x.followers}
              inputMode="numeric"
              onChangeText={(text) => updatePlatform(i, { followers: formatCountInput(text) })}
            />
            {platforms.length > 1 ? (
              <Button
                label="Remove"
                variant="secondary"
                onPress={() => setPlatforms((list) => list.filter((_, j) => j !== i))}
              />
            ) : null}
          </Card>
        ))}
        <Button
          label="Add a platform"
          variant="secondary"
          onPress={() =>
            setPlatforms((list) => [
              ...list,
              {
                platform: nextPlatform(list.at(-1)?.platform),
                siteName: '',
                handle: '',
                followers: '',
              },
            ])
          }
        />
      </Section>

      <Section title={`Past work (at least ${MIN_SAMPLES})`}>
        <ThemedText type="small" themeColor="textSecondary">
          Links to videos you&apos;re proud of. Restaurants review these before sending an offer.
        </ThemedText>
        {samples.map((s, i) => (
          <Card key={i}>
            <TextField
              placeholder="https://www.tiktok.com/@you/video/…"
              autoCapitalize="none"
              keyboardType="url"
              value={s.url}
              onChangeText={(url) => updateSample(i, { url })}
            />
            <TextField
              placeholder="What is it? (optional)"
              value={s.caption}
              onChangeText={(caption) => updateSample(i, { caption })}
            />
          </Card>
        ))}
        <Button
          label="Add another"
          variant="secondary"
          onPress={() => setSamples((list) => [...list, { url: '', caption: '' }])}
        />
      </Section>

      <Section title="Where and when">
        <CityStateField value={city} onChange={setCity} />
        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <ThemedText type="smallBold">Accepting offers</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {accepting
                ? 'Restaurants can send you offers.'
                : 'Paused: restaurants can’t send you offers. Your availability below is kept for when you turn this back on.'}
            </ThemedText>
          </View>
          <Switch
            value={accepting}
            onValueChange={toggleAccepting}
            accessibilityLabel="Accepting offers"
          />
        </View>
        {acceptingNote ? <Message>{acceptingNote}</Message> : null}
        {waiting ? (
          <WaitingOffersPrompt count={waiting} other={false} onDone={() => setWaiting(0)} />
        ) : null}
        <ThemedText type="smallBold">When are you free?</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {hasHours(weekly)
            ? 'The days and times you’re normally free. You can change them any time.'
            : 'Pick the days and times you’re normally free. You can change them any time. Restaurants can only send you offers once you pick at least one day. If you can’t take offers for a while, turn off Accepting offers instead.'}
        </ThemedText>
        <View style={!accepting && styles.paused}>
          <WeeklyAvailabilityPicker value={weekly} onChange={setWeekly} />
        </View>
        <TextField
          label="Availability notes (optional)"
          placeholder="e.g. Not free the first week of the month"
          value={availability}
          onChangeText={setAvailability}
        />
        <TextField label="About you (optional)" multiline value={bio} onChangeText={setBio} />
      </Section>

      {message ? <Message>{message}</Message> : null}
      {warnNoHours && !hasHours(weekly) ? <NoHoursWarning /> : null}
      <Button label={busy ? 'Saving…' : 'Save profile'} disabled={busy} onPress={save} />
    </View>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  switchText: {
    flex: 1,
    gap: Spacing.half,
  },
  // Availability is kept but not in effect while offers are paused.
  paused: {
    opacity: 0.4,
  },
  form: {
    gap: Spacing.four,
  },
});
