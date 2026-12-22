import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, todayIso } from '@/lib/collab-status';

// Calendars for picking dates. All dates are YYYY-MM-DD strings, so there are no
// time-zone surprises. DateRangePicker: tap the first day, then the last.
// DatePicker: tap one day.

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;

/** A date range, YYYY-MM-DD. `end` is null while only the first day is picked. */
type Range = { start: string | null; end: string | null };

/** How one day cell looks. */
type DayLook = {
  /** Filled circle: a picked day. */
  selected: boolean;
  /** Blue band joining the picked days, to the left / right of the cell's centre. */
  bandLeft: boolean;
  bandRight: boolean;
  /** Grey band: a range shown for reference that can't be picked (e.g. the visit window). */
  blockedLeft: boolean;
  blockedRight: boolean;
  /** First or last day of the grey range: a grey circle, like the ends of a picked range. */
  blockedEdge: boolean;
  /** Can't be tapped. */
  disabled: boolean;
};

/** Band flags for a day inside [start, end]: joined to its neighbours inside the range. */
function bandFor(day: string, { start, end }: Range) {
  if (!start || !end || start === end || day < start || day > end) {
    return { left: false, right: false };
  }
  return { left: day > start, right: day < end };
}

type RangeProps = Range & {
  onChange: (start: string | null, end: string | null) => void;
  /** Days before this (YYYY-MM-DD) can't be picked. Defaults to today. */
  minDate?: string;
};

/** Month calendar for picking a range: tap the first day, then the last. */
export function DateRangePicker({ start, end, onChange, minDate }: RangeProps) {
  const min = minDate ?? todayIso();

  function pick(day: string) {
    // Begin a new range, or close the open one (the same day twice = a one-day range).
    if (!start || end || day < start) onChange(day, null);
    else onChange(start, day);
  }

  return (
    <MonthCalendar
      initialDay={start}
      minDate={min}
      onPick={pick}
      look={(day) => {
        const band = bandFor(day, { start, end });
        return {
          selected: day === start || day === end,
          bandLeft: band.left,
          bandRight: band.right,
          blockedLeft: false,
          blockedRight: false,
          blockedEdge: false,
          disabled: day < min,
        };
      }}
      summary={
        start && end
          ? `${formatDate(start)} – ${formatDate(end)}`
          : start
            ? `${formatDate(start)} – tap the last day`
            : 'Tap the first day'
      }
    />
  );
}

type SingleProps = {
  value: string | null;
  onChange: (day: string) => void;
  /** Days before this (YYYY-MM-DD) can't be picked. Defaults to today. */
  minDate?: string;
  /** Days after this (YYYY-MM-DD) can't be picked. No limit by default. */
  maxDate?: string;
  /** Shown as a grey band and can't be picked (e.g. the visit window). */
  blocked?: Range;
  /** Shown under the calendar, e.g. "Due 12/30/2026". */
  describe?: (value: string) => string;
  /** Days flagged for reference, e.g. the video due date: a red circle with a label. */
  markers?: Marker[];
  /** Days that are greyed out and can't be picked, e.g. when the restaurant is closed. */
  isClosed?: (day: string) => boolean;
};

/** A day flagged on the calendar (not pickable unless it's also in range). */
export type Marker = { day: string; label: string };

/** Month calendar for picking one day. */
export function DatePicker({
  value,
  onChange,
  minDate,
  maxDate,
  blocked,
  describe,
  markers = [],
  isClosed,
}: SingleProps) {
  const min = minDate ?? todayIso();
  const blockedStart = blocked?.start ?? null;
  const blockedEnd = blocked?.end ?? blocked?.start ?? null;
  // Let the month arrows reach a marker even when it's past the last pickable day.
  const lastVisible = [maxDate, ...markers.map((m) => m.day)].reduce<string | undefined>(
    (latest, d) => (d && (!latest || d > latest) ? d : latest),
    undefined,
  );
  const markerFor = (day: string) => markers.find((m) => m.day === day) ?? null;

  return (
    <MonthCalendar
      initialDay={value ?? blockedEnd ?? min}
      minDate={min}
      maxDate={maxDate ? lastVisible : undefined}
      onPick={onChange}
      marker={markerFor}
      look={(day) => {
        const inBlocked = !!blockedStart && !!blockedEnd && day >= blockedStart && day <= blockedEnd;
        const band = bandFor(day, { start: blockedStart, end: blockedEnd });
        return {
          selected: day === value,
          bandLeft: false,
          bandRight: false,
          blockedLeft: band.left,
          blockedRight: band.right,
          blockedEdge: day === blockedStart || day === blockedEnd,
          disabled:
            day < min || (!!maxDate && day > maxDate) || inBlocked || !!isClosed?.(day),
        };
      }}
      summary={value ? (describe ? describe(value) : formatDate(value)) : 'Tap a day'}
    />
  );
}

function MonthCalendar({
  initialDay,
  minDate,
  maxDate,
  onPick,
  look,
  marker = () => null,
  summary,
}: {
  initialDay: string | null;
  minDate: string;
  /** The last month the arrows can reach is the one holding this day. */
  maxDate?: string;
  onPick: (day: string) => void;
  look: (day: string) => DayLook;
  marker?: (day: string) => Marker | null;
  summary: string;
}) {
  const theme = useTheme();
  const today = todayIso();

  // The month on screen: start on the given day's month, else this month.
  const initial = initialDay ?? today;
  const [year, setYear] = useState(Number(initial.slice(0, 4)));
  const [month, setMonth] = useState(Number(initial.slice(5, 7)) - 1);

  // No paging back past the month that holds the earliest pickable day.
  const canGoBack = iso(year, month, 1) > `${minDate.slice(0, 8)}01`;
  // Nor forward past the month that holds the last pickable day, when there is one.
  const canGoForward = !maxDate || iso(year, month, 1) < `${maxDate.slice(0, 8)}01`;
  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(year, month + delta, 1));
    setYear(next.getUTCFullYear());
    setMonth(next.getUTCMonth());
  }

  const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => iso(year, month, i + 1)),
  ];

  return (
    <View
      style={[
        styles.calendar,
        { backgroundColor: theme.background, borderColor: theme.backgroundSelected },
      ]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          disabled={!canGoBack}
          onPress={() => shiftMonth(-1)}
          style={[styles.arrow, { backgroundColor: theme.backgroundElement }, !canGoBack && styles.faded]}>
          <ThemedText style={{ color: theme.accent }}>‹</ThemedText>
        </Pressable>
        <ThemedText type="smallBold" style={styles.monthTitle}>
          {MONTHS[month]} {year}
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          disabled={!canGoForward}
          onPress={() => shiftMonth(1)}
          style={[
            styles.arrow,
            { backgroundColor: theme.backgroundElement },
            !canGoForward && styles.faded,
          ]}>
          <ThemedText style={{ color: theme.accent }}>›</ThemedText>
        </Pressable>
      </View>

      <View style={styles.grid}>
        {WEEKDAYS.map((w) => (
          <View key={w} style={styles.cell}>
            <ThemedText type="small" themeColor="textSecondary">
              {w}
            </ThemedText>
          </View>
        ))}

        {cells.map((day, i) => {
          if (!day) return <View key={`blank-${i}`} style={styles.cell} />;
          const d = look(day);
          // A flagged day (e.g. "Video due") shows as a red circle with its label above,
          // unless it's the picked day, which stays blue.
          const flag = d.selected ? null : marker(day);
          const band = (side: 'left' | 'right', color: string) => (
            <View
              style={[
                styles.band,
                side === 'left' ? styles.bandLeft : styles.bandRight,
                { backgroundColor: color },
              ]}
            />
          );

          return (
            <Pressable
              key={day}
              accessibilityRole="button"
              accessibilityLabel={[
                formatDate(day),
                day === today ? 'today' : null,
                marker(day)?.label ?? null,
              ]
                .filter(Boolean)
                .join(', ')}
              accessibilityState={{ disabled: d.disabled, selected: d.selected }}
              disabled={d.disabled}
              onPress={() => onPick(day)}
              style={styles.cell}>
              {d.bandLeft ? band('left', theme.accentSoft) : null}
              {d.bandRight ? band('right', theme.accentSoft) : null}
              {d.blockedLeft ? band('left', theme.backgroundElement) : null}
              {d.blockedRight ? band('right', theme.backgroundElement) : null}
              {flag ? (
                // Label and red circle stacked as one unit, centred in the cell, so the
                // label sits squarely above the date.
                <View style={styles.markerGroup}>
                  <ThemedText
                    numberOfLines={1}
                    style={[styles.markerLabel, { color: theme.danger }]}>
                    {flag.label}
                  </ThemedText>
                  <View style={[styles.day, styles.markerDay, { backgroundColor: theme.danger }]}>
                    <ThemedText type="smallBold" style={styles.onAccent}>
                      {Number(day.slice(8))}
                    </ThemedText>
                  </View>
                </View>
              ) : (
                // Only picked days get a filled circle (blue); flagged days are red, above.
                <View
                  style={[
                    styles.day,
                    d.selected && { backgroundColor: theme.accent },
                    !d.selected && d.blockedEdge && { backgroundColor: theme.backgroundSelected },
                  ]}>
                  <ThemedText
                    type={d.selected ? 'smallBold' : 'small'}
                    style={[
                      d.selected && styles.onAccent,
                      d.disabled && { color: theme.textSecondary, opacity: 0.45 },
                    ]}>
                    {Number(day.slice(8))}
                  </ThemedText>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      <ThemedText type="small" themeColor="textSecondary" style={styles.summary}>
        {summary}
      </ThemedText>
    </View>
  );
}

const CELL = `${100 / 7}%` as const;

const styles = StyleSheet.create({
  calendar: {
    borderWidth: 1,
    borderRadius: Spacing.four,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthTitle: {
    fontSize: 16,
  },
  arrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faded: {
    opacity: 0.35,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: CELL,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  band: {
    position: 'absolute',
    top: '12%',
    bottom: '12%',
  },
  bandLeft: {
    left: 0,
    right: '50%',
  },
  bandRight: {
    left: '50%',
    right: 0,
  },
  day: {
    width: '76%',
    aspectRatio: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onAccent: {
    color: '#ffffff',
  },
  // A flagged day: label stacked directly above a smaller circle, both centred.
  markerGroup: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerLabel: {
    // Wider than the cell and centred on it, so "Video due" fits on one line without
    // shifting to either side.
    width: '160%',
    textAlign: 'center',
    fontSize: 9,
    lineHeight: 11,
    fontWeight: 700,
    marginBottom: 1,
  },
  markerDay: {
    width: '60%',
  },
  summary: {
    textAlign: 'center',
  },
});
