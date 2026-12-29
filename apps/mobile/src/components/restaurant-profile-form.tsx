import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AddressField } from '@/components/address-field';
import { CityStateField } from '@/components/city-state-field';
import { AvatarPicker } from '@/components/avatar';
import {
  type BookedVisit,
  BookedVisitWarnings,
  findClosedDayVisits,
  visitDay,
} from '@/components/booked-visit-warnings';
import { Button } from '@/components/button';
import { ChipSelect } from '@/components/chip-select';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { MoneyField } from '@/components/money-field';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { WeeklyAvailabilityPicker } from '@/components/weekly-availability-picker';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { availabilityError, type WeeklyAvailability } from '@/lib/availability';
import { formatCountInput, parseCount } from '@/lib/collab-status';
import { CUISINES, PLATFORMS, VIBE_TAGS } from '@/lib/options';
import { supabase } from '@/lib/supabase';
import { joinCityState, splitCityState, stateCode } from '@/lib/us-states';
import type { RestaurantProfile } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

/** Restaurant profile (PRD 5.2), including what it is seeking and its monthly budget. */
export function RestaurantProfileForm({ onSaved }: { onSaved?: () => void }) {
  const { session } = useAuth();
  const userId = session!.user.id;

  const { state } = useLoad(async () => {
    const [profile, budget] = await Promise.all([
      supabase.from('restaurant_profiles').select('*').eq('user_id', userId).maybeSingle(),
      // Kept apart from the profile (which creators can read) so only the restaurant sees it.
      supabase
        .from('restaurant_budgets')
        .select('monthly_budget_cents')
        .eq('restaurant_id', userId)
        .maybeSingle(),
    ]);
    return {
      profile: unwrap(profile) as RestaurantProfile | null,
      budgetCents:
        (unwrap(budget) as { monthly_budget_cents: number } | null)?.monthly_budget_cents ?? null,
    };
  }, [userId]);

  return (
    <LoadView state={state}>
      {(data) => (
        <Form
          userId={userId}
          initial={data.profile}
          initialBudget={data.budgetCents}
          onSaved={onSaved}
        />
      )}
    </LoadView>
  );
}

function Form({
  userId,
  initial,
  initialBudget,
  onSaved,
}: {
  userId: string;
  initial: RestaurantProfile | null;
  initialBudget: number | null;
  onSaved?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [cuisines, setCuisines] = useState<string[]>(initial?.cuisines ?? []);
  const [specialties, setSpecialties] = useState(initial?.specialties ?? '');
  const [address, setAddress] = useState(initial?.address ?? '');
  const [city, setCity] = useState(initial?.city ?? '');
  const [cityKey, setCityKey] = useState(0);
  const [vibeTags, setVibeTags] = useState<string[]>(initial?.vibe_tags ?? []);
  const [vibeNotes, setVibeNotes] = useState(initial?.vibe_notes ?? '');
  const [seekingPlatforms, setSeekingPlatforms] = useState<string[]>(
    initial?.seeking_platforms ?? [],
  );
  const [seekingStyle, setSeekingStyle] = useState(initial?.seeking_style ?? '');
  const [minAudience, setMinAudience] = useState(
    formatCountInput(initial?.min_audience?.toString() ?? ''),
  );
  /** Monthly budget in cents; null for none. */
  const [budget, setBudget] = useState<number | null>(initialBudget);
  const [hours, setHours] = useState<WeeklyAvailability>(initial?.hours ?? {});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  /** Booked visits on a day the new hours close (case 6), to decide about after saving. */
  const [closedVisits, setClosedVisits] = useState<BookedVisit[]>([]);

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      if (!name.trim()) throw new Error('Add your restaurant name.');
      if (Object.keys(hours).length === 0) {
        throw new Error('Add your hours of operation: tap the days you’re open.');
      }
      const hoursProblem = availabilityError(hours);
      if (hoursProblem) throw new Error(`Hours of operation: ${hoursProblem}`);
      if (city.trim() && !splitCityState(city).state) {
        throw new Error('Pick the state for your city.');
      }
      unwrap(
        await supabase.from('restaurant_profiles').upsert({
          user_id: userId,
          name: name.trim(),
          cuisines,
          specialties: specialties.trim() || null,
          address: address.trim() || null,
          city: city.trim() || null,
          vibe_tags: vibeTags,
          vibe_notes: vibeNotes.trim() || null,
          seeking_platforms: seekingPlatforms,
          seeking_style: seekingStyle.trim() || null,
          min_audience: parseCount(minAudience),
          hours,
          updated_at: new Date().toISOString(),
        }),
      );
      // After the profile, which the budget row refers to. Blank means no budget.
      if (budget === null) {
        unwrap(await supabase.from('restaurant_budgets').delete().eq('restaurant_id', userId));
      } else {
        unwrap(
          await supabase.from('restaurant_budgets').upsert({
            restaurant_id: userId,
            monthly_budget_cents: budget,
            updated_at: new Date().toISOString(),
          }),
        );
      }
      unwrap(
        await supabase.from('profiles').update({ display_name: name.trim() }).eq('id', userId),
      );
      setMessage('Saved.');
      // A warning that can't load shouldn't undo a good save.
      const affected = await findClosedDayVisits(userId, hours).catch(() => []);
      if (affected.length) {
        setClosedVisits(affected);
        return;
      }
      onSaved?.();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.form}>
      <Section title="Your restaurant">
        <AvatarPicker userId={userId} kind="restaurant" />
        <TextField label="Name" value={name} onChangeText={setName} />
        <AddressField
          label="Street address"
          value={address}
          onChangeText={setAddress}
          // Fill in the city and state too, as "Austin, TX".
          onPick={(s) => {
            if (!s.city) return;
            setCity(joinCityState(s.city, stateCode(s.state)));
            setCityKey((k) => k + 1);
          }}
        />
        {/* Re-created when an address pick fills it, since it reads its value once. */}
        <CityStateField key={cityKey} value={city} onChange={setCity} />
      </Section>

      <Section title="Hours of operation (required)">
        <ThemedText type="small" themeColor="textSecondary">
          Tap the days you&apos;re open, then set the hours for each. Creators can only book
          visits on days you&apos;re open.
        </ThemedText>
        <WeeklyAvailabilityPicker value={hours} onChange={setHours} />
      </Section>

      <Section title="Food">
        <ChipSelect options={CUISINES} selected={cuisines} onChange={setCuisines} />
        <TextField
          label="Specialties"
          placeholder="What people come back for"
          value={specialties}
          onChangeText={setSpecialties}
        />
      </Section>

      <Section title="Vibe">
        <ChipSelect options={VIBE_TAGS} selected={vibeTags} onChange={setVibeTags} />
        <TextField
          placeholder="Anything else about the feel of the place"
          value={vibeNotes}
          onChangeText={setVibeNotes}
        />
      </Section>

      <Section title="Creators you're looking for">
        <ChipSelect
          label="Platforms"
          options={PLATFORMS}
          selected={seekingPlatforms}
          onChange={setSeekingPlatforms}
        />
        <TextField
          label="Content style"
          placeholder="Fast cuts, honest reviews, cooking-focused…"
          value={seekingStyle}
          onChangeText={setSeekingStyle}
        />
        <TextField
          label="Minimum audience (optional)"
          keyboardType="number-pad"
          value={minAudience}
          inputMode="numeric"
          onChangeText={(text) => setMinAudience(formatCountInput(text))}
        />
      </Section>

      <Section title="Monthly budget">
        <MoneyField
          label="Monthly budget (optional)"
          accessibilityLabel="Monthly budget in dollars"
          value={budget}
          onChange={setBudget}
        />
        <ThemedText type="small" themeColor="textSecondary">
          The most you want comped food to cost you to make each month. Each offer you send
          counts its cost against this; you&apos;ll get a warning before going over. Leave blank
          for no budget. Only your restaurant sees this.
        </ThemedText>
      </Section>

      {message ? <Message>{message}</Message> : null}
      {closedVisits.length ? (
        <BookedVisitWarnings
          visits={closedVisits}
          describe={(v) =>
            `${v.creatorName}'s visit on ${visitDay(v)} is now on a day you're closed.`
          }
          choices={[
            { label: 'Propose new visit dates', primary: true, open: { end: 'closed_that_day' } },
            { label: 'Keep the visit' },
            { label: 'Cancel the visit', open: { end: 'closed_that_day' } },
          ]}
          onDone={() => {
            setClosedVisits([]);
            onSaved?.();
          }}
        />
      ) : (
        <Button label={busy ? 'Saving…' : 'Save profile'} disabled={busy} onPress={save} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: Spacing.four,
  },
});
