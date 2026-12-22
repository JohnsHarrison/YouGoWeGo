import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

/** One suggestion from the address-autocomplete Edge Function. */
export type AddressSuggestion = {
  address: string;
  line1: string;
  line2: string;
  city: string | null;
  state: string | null;
  postcode: string | null;
  lat: number | null;
  lon: number | null;
};

const MIN_CHARS = 3;
const DEBOUNCE_MS = 300;

/**
 * An address field that suggests matching addresses as you type (via Geoapify, through
 * our own Edge Function so the key stays private). Typing freely still works: picking a
 * suggestion is optional. Phones and browsers can also offer the user's saved addresses.
 */
export function AddressField({
  label,
  value,
  onChangeText,
  onPick,
  placeholder = 'Start typing an address',
}: {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  /** Called when a suggestion is tapped, after the field is filled in with its street. */
  onPick?: (suggestion: AddressSuggestion) => void;
  placeholder?: string;
}) {
  const theme = useTheme();
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Only the latest request's answer is shown, even if an older one arrives later.
  const latest = useRef(0);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function search(text: string) {
    if (timer.current) clearTimeout(timer.current);
    const request = ++latest.current;
    if (text.trim().length < MIN_CHARS) {
      setSuggestions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(async () => {
      const { data, error } = await supabase.functions.invoke<{ suggestions: AddressSuggestion[] }>(
        'address-autocomplete',
        { body: { text } },
      );
      if (request !== latest.current) return;
      setLoading(false);
      // If lookup is down, the field still works as a plain text box.
      setUnavailable(!!error);
      setSuggestions(error ? [] : (data?.suggestions ?? []));
    }, DEBOUNCE_MS);
  }

  function change(text: string) {
    onChangeText(text);
    search(text);
  }

  function pick(s: AddressSuggestion) {
    if (timer.current) clearTimeout(timer.current);
    latest.current++;
    setSuggestions([]);
    setLoading(false);
    // Just the street ("1111 Vine Street"). The city and state go in their own fields
    // through onPick, and the zip code isn't kept.
    onChangeText(s.line1 || s.address);
    onPick?.(s);
  }

  return (
    <View style={styles.wrapper}>
      <TextField
        label={label}
        placeholder={placeholder}
        value={value}
        onChangeText={change}
        // Lets iOS, Android and browsers offer the user's own saved addresses too.
        autoComplete="street-address"
        textContentType="fullStreetAddress"
        autoCorrect={false}
      />
      {loading ? <ActivityIndicator style={styles.spinner} /> : null}
      {suggestions.length ? (
        <View style={[styles.list, { backgroundColor: theme.backgroundElement }]}>
          {suggestions.map((s, i) => (
            <Pressable
              key={s.address}
              onPress={() => pick(s)}
              accessibilityRole="button"
              accessibilityLabel={`Use ${s.address}`}
              style={({ pressed }) => [
                styles.option,
                i > 0 && { borderTopColor: theme.backgroundSelected, borderTopWidth: 1 },
                pressed && { backgroundColor: theme.backgroundSelected },
              ]}>
              <ThemedText type="small">{s.line1}</ThemedText>
              {s.line2 ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {s.line2}
                </ThemedText>
              ) : null}
            </Pressable>
          ))}
          <ThemedText type="small" themeColor="textSecondary" style={styles.credit}>
            Powered by Geoapify · © OpenStreetMap contributors
          </ThemedText>
        </View>
      ) : null}
      {unavailable ? (
        <ThemedText type="small" themeColor="textSecondary">
          Address suggestions aren&apos;t available right now. You can still type it in.
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.one,
  },
  spinner: {
    alignSelf: 'flex-start',
  },
  list: {
    borderRadius: Spacing.three,
    overflow: 'hidden',
  },
  option: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    gap: Spacing.half,
  },
  credit: {
    fontSize: 11,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
});
