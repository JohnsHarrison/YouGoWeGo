import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  DAYS,
  DEFAULT_RANGE,
  type DayAvailability,
  type DayIndex,
  formatTime,
  isAllDay,
  TIME_OPTIONS,
  type WeeklyAvailability,
} from '@/lib/availability';

/**
 * Pick the days of the week you're free (round toggles, S M T W T F S), then for each
 * picked day choose "All day" or a from/to time range.
 */
export function WeeklyAvailabilityPicker({
  value,
  onChange,
}: {
  value: WeeklyAvailability;
  onChange: (next: WeeklyAvailability) => void;
}) {
  const theme = useTheme();

  function setDay(index: DayIndex, day: DayAvailability | null) {
    const next = { ...value };
    if (day) next[`${index}`] = day;
    else delete next[`${index}`];
    onChange(next);
  }

  const picked = DAYS.filter((d) => value[`${d.index}`]);

  return (
    <View style={styles.wrapper}>
      <View style={styles.days}>
        {DAYS.map((day) => {
          const on = !!value[`${day.index}`];
          return (
            <Pressable
              key={day.index}
              onPress={() => setDay(day.index, on ? null : { ...DEFAULT_RANGE })}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={day.name}
              style={[
                styles.dayCircle,
                { backgroundColor: on ? theme.accent : theme.backgroundElement },
              ]}>
              <ThemedText type="smallBold" style={{ color: on ? '#fff' : theme.text }}>
                {day.letter}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      {picked.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Tap the days you&apos;re usually free to visit restaurants.
        </ThemedText>
      ) : null}

      {picked.map((day) => {
        const d = value[`${day.index}`]!;
        const allDay = isAllDay(d);
        const range = allDay ? DEFAULT_RANGE : d;
        const invalid = !allDay && d.end <= d.start;
        return (
          <View
            key={day.index}
            style={[styles.dayRow, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.dayHeader}>
              <ThemedText type="smallBold">{day.name}</ThemedText>
              <Pressable
                onPress={() => setDay(day.index, allDay ? { ...DEFAULT_RANGE } : { all_day: true })}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: allDay }}
                accessibilityLabel={`${day.name}: all day`}
                style={[
                  styles.allDay,
                  { backgroundColor: allDay ? theme.accent : theme.backgroundSelected },
                ]}>
                <ThemedText type="small" style={{ color: allDay ? '#fff' : theme.text }}>
                  {allDay ? '✓ All day' : 'All day'}
                </ThemedText>
              </Pressable>
            </View>
            {!allDay ? (
              <View style={styles.range}>
                <TimeSelect
                  label={`${day.name} from`}
                  value={range.start}
                  options={TIME_OPTIONS.slice(0, -1)}
                  onChange={(start) => setDay(day.index, { start, end: range.end })}
                />
                <ThemedText type="small" themeColor="textSecondary">
                  to
                </ThemedText>
                <TimeSelect
                  label={`${day.name} until`}
                  value={range.end}
                  options={TIME_OPTIONS.slice(1)}
                  onChange={(end) => setDay(day.index, { start: range.start, end })}
                />
              </View>
            ) : null}
            {invalid ? (
              <ThemedText type="small" style={{ color: theme.danger }}>
                The end time must be after the start time.
              </ThemedText>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** A button showing a time; tapping it opens a list of half-hour times to pick from. */
function TimeSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (time: string) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatTime(value)}. Change`}
        style={[styles.timeButton, { backgroundColor: theme.backgroundSelected }]}>
        <ThemedText type="small">{formatTime(value)} ▾</ThemedText>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close">
          <View style={[styles.sheet, { backgroundColor: theme.background }]}>
            <ThemedText type="smallBold" style={styles.sheetTitle}>
              {label}
            </ThemedText>
            <ScrollView
              contentOffset={{ x: 0, y: Math.max(0, options.indexOf(value) - 3) * 44 }}>
              {options.map((time) => {
                const on = time === value;
                return (
                  <Pressable
                    key={time}
                    onPress={() => {
                      onChange(time);
                      setOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={[styles.option, on && { backgroundColor: theme.accentSoft }]}>
                    <ThemedText type={on ? 'smallBold' : 'small'}>
                      {formatTime(time)}
                      {time === '24:00' ? ' (midnight)' : ''}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.two,
  },
  days: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.one,
  },
  dayCircle: {
    flex: 1,
    maxWidth: 44,
    aspectRatio: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayRow: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  allDay: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.five,
  },
  range: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  timeButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Spacing.two,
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
    height: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
});
