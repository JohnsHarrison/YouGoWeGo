import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AddressField } from '@/components/address-field';
import { AvatarPicker } from '@/components/avatar';
import { Button } from '@/components/button';
import { ChipSelect } from '@/components/chip-select';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { parseCount } from '@/lib/collab-status';
import { CUISINES, PLATFORMS, VIBE_TAGS } from '@/lib/options';
import { supabase } from '@/lib/supabase';
import type { RestaurantProfile } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

/** Restaurant profile (PRD 5.2), including what it is seeking and its monthly budget. */
export function RestaurantProfileForm({ onSaved }: { onSaved?: () => void }) {
  const { session } = useAuth();
  const userId = session!.user.id;

  const { state } = useLoad(async () => {
    const result = await supabase
      .from('restaurant_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    return unwrap(result) as RestaurantProfile | null;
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
  initial: RestaurantProfile | null;
  onSaved?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [cuisines, setCuisines] = useState<string[]>(initial?.cuisines ?? []);
  const [specialties, setSpecialties] = useState(initial?.specialties ?? '');
  const [address, setAddress] = useState(initial?.address ?? '');
  const [city, setCity] = useState(initial?.city ?? '');
  const [vibeTags, setVibeTags] = useState<string[]>(initial?.vibe_tags ?? []);
  const [vibeNotes, setVibeNotes] = useState(initial?.vibe_notes ?? '');
  const [seekingPlatforms, setSeekingPlatforms] = useState<string[]>(
    initial?.seeking_platforms ?? [],
  );
  const [seekingStyle, setSeekingStyle] = useState(initial?.seeking_style ?? '');
  const [minAudience, setMinAudience] = useState(initial?.min_audience?.toString() ?? '');
  const [budget, setBudget] = useState(initial?.monthly_collab_budget?.toString() ?? '4');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      if (!name.trim()) throw new Error('Add your restaurant name.');
      const budgetNumber = Number(budget);
      if (!Number.isInteger(budgetNumber) || budgetNumber < 1) {
        throw new Error('Monthly collabs must be a whole number, 1 or more.');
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
          monthly_collab_budget: budgetNumber,
          updated_at: new Date().toISOString(),
        }),
      );
      unwrap(
        await supabase.from('profiles').update({ display_name: name.trim() }).eq('id', userId),
      );
      setMessage('Saved.');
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
          label="Address"
          value={address}
          onChangeText={setAddress}
          // Fill in the city too, as "Austin, TX".
          onPick={(s) => {
            if (s.city) setCity(s.state ? `${s.city}, ${s.state}` : s.city);
          }}
        />
        <TextField label="City" placeholder="Austin, TX" value={city} onChangeText={setCity} />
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
          onChangeText={setMinAudience}
        />
      </Section>

      <Section title="Budget">
        <TextField
          label="Collabs per month"
          hint="Offers stop once accepted collabs plus open offers reach this number."
          keyboardType="number-pad"
          value={budget}
          onChangeText={setBudget}
        />
      </Section>

      {message ? <Message>{message}</Message> : null}
      <Button label={busy ? 'Saving…' : 'Save profile'} disabled={busy} onPress={save} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: Spacing.four,
  },
});
