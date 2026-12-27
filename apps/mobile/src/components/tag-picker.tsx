import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipSelect } from '@/components/chip-select';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { cleanTags, MAX_TAG_LENGTH } from '@/lib/showcase';

/**
 * Picks tags: tap one from `options` (e.g. tags already in use plus suggestions) to turn it
 * on or off, or type a new one.
 */
export function TagPicker({
  label,
  options,
  selected,
  onChange,
  max,
}: {
  label: string;
  options: readonly string[];
  selected: string[];
  onChange: (next: string[]) => void;
  max: number;
}) {
  const [draft, setDraft] = useState('');
  // Selected tags stay listed so they can be tapped off again.
  const shown = cleanTags([...options, ...selected]);
  const full = selected.length >= max;

  function addDraft() {
    if (!draft.trim() || full) return;
    onChange(cleanTags([...selected, draft]));
    setDraft('');
  }

  return (
    <View style={styles.wrap}>
      <ChipSelect
        label={label}
        options={shown}
        selected={selected}
        onChange={(next) => onChange(cleanTags(next).slice(0, max))}
      />
      <View style={styles.addRow}>
        <View style={styles.flex}>
          <TextField
            placeholder="Add your own tag"
            value={draft}
            onChangeText={setDraft}
            maxLength={MAX_TAG_LENGTH}
            onSubmitEditing={addDraft}
            returnKeyType="done"
          />
        </View>
        <Button
          label="Add"
          variant="secondary"
          disabled={!draft.trim() || full}
          onPress={addDraft}
        />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {full ? `That's the most tags (${max}).` : 'Tap a tag to turn it on or off.'}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.two,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
});
