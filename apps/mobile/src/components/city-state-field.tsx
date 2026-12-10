import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import type { AddressSuggestion } from '@/components/address-field';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { joinCityState, splitCityState, stateCode, US_STATES } from '@/lib/us-states';

const MIN_CHARS = 2;
const DEBOUNCE_MS = 300;
const OPTION_HEIGHT = 44;

/**
 * A city typed with suggestions (Geoapify, through our Edge Function) plus a state picked
 * from a list of abbreviations. The value is one string, "Austin, TX", the same format
 * restaurants' cities use. Picking a suggestion fills in both the city and the state.
 */
export function CityStateField({
  label = 'City',
  value,
  onChange,
}: {
  label?: string;
  /** "City, ST". Read when the field first shows. */
  value: string;
  onChange: (value: string) => void;
}) {
  const theme = useTheme();
  const [initial] = useState(() => splitCityState(value));
  const [city, setCity] = useState(initial.city);
  const [state, setState] = useState<string | null>(initial.state);
  const [suggestions, setSuggestions] = useState<{ city: string; state: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Only the latest request's answer is shown, even if an older one arrives later.
  const latest = useRef(0);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function update(nextCity: string, nextState: string | null) {
    setCity(nextCity);
    setState(nextState);
    onChange(joinCityState(nextCity, nextState));
  }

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
      const { data, error } = await supabase.functions.invoke<{
        suggestions: AddressSuggestion[];
      }>('address-autocomplete', { body: { text, type: 'city' } });
      if (request !== latest.current) return;
      setLoading(false);
      // If lookup is down, the fields still work by hand.
      const seen = new Set<string>();
      const cities: { city: string; state: string }[] = [];
      for (const s of error ? [] : (data?.suggestions ?? [])) {
        const code = stateCode(s.state);
        if (!s.city || !code) continue;
        const key = `${s.city}, ${code}`;
        if (seen.has(key)) continue;
        seen.add(key);
        cities.push({ city: s.city, state: code });
      }
      setSuggestions(cities);
    }, DEBOUNCE_MS);
  }

  function pick(s: { city: string; state: string }) {
    if (timer.current) clearTimeout(timer.current);
    latest.current++;
    setSuggestions([]);
    setLoading(false);
    update(s.city, s.state);
  }

  return (
    <View style={styles.wrapper}>
      <View style={styles.row}>
        <View style={styles.city}>
          <TextField
            label={label}
            placeholder="Austin"
            value={city}
            onChangeText={(text) => {
              update(text, state);
              search(text);
            }}
            textContentType="addressCity"
            autoCorrect={false}
          />
        </View>
        <View style={styles.state}>
          <StateSelect value={state} onChange={(code) => update(city, code)} />
        </View>
      </View>
      {loading ? <ActivityIndicator style={styles.spinner} /> : null}
      {suggestions.length ? (
        <View style={[styles.list, { backgroundColor: theme.backgroundElement }]}>
          {suggestions.map((s, i) => (
            <Pressable
              key={`${s.city}, ${s.state}`}
              onPress={() => pick(s)}
              accessibilityRole="button"
              accessibilityLabel={`Use ${s.city}, ${s.state}`}
              style={({ pressed }) => [
                styles.suggestion,
                i > 0 && { borderTopColor: theme.backgroundSelected, borderTopWidth: 1 },
                pressed && { backgroundColor: theme.backgroundSelected },
              ]}>
              <ThemedText type="small">
                {s.city}, {s.state}
              </ThemedText>
            </Pressable>
          ))}
          <ThemedText type="small" themeColor="textSecondary" style={styles.credit}>
            Powered by Geoapify · © OpenStreetMap contributors
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

/** A button showing the state's abbreviation; tapping it opens the list of states. */
function StateSelect({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (code: string) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const index = US_STATES.findIndex(([code]) => code === value);

  return (
    <View style={styles.selectWrapper}>
      <ThemedText type="smallBold">State</ThemedText>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`State: ${value ?? 'not picked'}. Change`}
        style={[styles.select, { backgroundColor: theme.backgroundElement }]}>
        <ThemedText themeColor={value ? 'text' : 'textSecondary'}>{value ?? 'ST'} ▾</ThemedText>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close">
          <View style={[styles.sheet, { backgroundColor: theme.background }]}>
            <ThemedText type="smallBold" style={styles.sheetTitle}>
              State
            </ThemedText>
            <ScrollView
              contentOffset={{ x: 0, y: Math.max(0, index - 3) * OPTION_HEIGHT }}>
              {US_STATES.map(([code, name]) => {
                const on = code === value;
                return (
                  <Pressable
                    key={code}
                    onPress={() => {
                      onChange(code);
                      setOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={[styles.option, on && { backgroundColor: theme.accentSoft }]}>
                    <ThemedText type={on ? 'smallBold' : 'small'}>
                      {code} · {name}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'flex-end',
  },
  city: {
    flex: 1,
  },
  state: {
    width: 96,
  },
  spinner: {
    alignSelf: 'flex-start',
  },
  list: {
    borderRadius: Spacing.three,
    overflow: 'hidden',
  },
  suggestion: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  credit: {
    fontSize: 11,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  selectWrapper: {
    gap: Spacing.one,
  },
  select: {
    // Matches TextField's height.
    paddingVertical: Spacing.two + Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  sheet: {
    maxHeight: '70%',
    width: '100%',
    maxWidth: 360,
    alignSelf: 'center',
    borderRadius: Spacing.three,
    paddingVertical: Spacing.two,
  },
  sheetTitle: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
  },
  option: {
    height: OPTION_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
});
