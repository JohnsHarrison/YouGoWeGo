import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipSelect } from '@/components/chip-select';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { cleanTags, MAX_TAG_LENGTH, SUGGESTED_TAGS } from '@/lib/showcase';

/**
 * Picks a showcase video's tags: the collab's comp items (all on to start; tap to drop one)
 * and custom tags, from suggestions or typed in.
 */
export function ShowcaseTagsEditor({
  itemOptions,
  items,
  onItemsChange,
  custom,
  onCustomChange,
}: {
  itemOptions: string[];
  items: string[];
  onItemsChange: (next: string[]) => void;
  custom: string[];
  onCustomChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState('');

  // Suggestions plus any custom tags already added, so they can be tapped off again.
  const customOptions = cleanTags([...SUGGESTED_TAGS, ...custom]);

  function addDraft() {
    const next = cleanTags([...custom, draft]);
    onCustomChange(next);
    setDraft('');
  }

  return (
    <View style={styles.wrap}>
      {itemOptions.length ? (
        <ChipSelect
          label="Items in this video"
          options={itemOptions}
          selected={items}
          onChange={onItemsChange}
        />
      ) : null}
      <ChipSelect
        label="Your tags"
        options={customOptions}
        selected={custom}
        onChange={(next) => onCustomChange(cleanTags(next))}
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
        <Button label="Add" variant="secondary" disabled={!draft.trim()} onPress={addDraft} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        Tap a tag to turn it on or off.
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.three,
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
