// A creator's weekly availability (creator_profiles.weekly_availability, migration 0011).

/** 0 = Sunday ... 6 = Saturday. */
export type DayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * All day, or from start to end ("HH:MM", 24-hour; "24:00" = midnight). An end earlier
 * than the start runs past midnight: 09:00 to 01:00 closes at 1 AM the next morning.
 */
export type DayAvailability = { all_day: true } | { start: string; end: string };

/** Only the days the creator is free appear. Keys are DayIndex as strings. */
export type WeeklyAvailability = Partial<Record<`${DayIndex}`, DayAvailability>>;

export const DAYS: { index: DayIndex; short: string; letter: string; name: string }[] = [
  { index: 0, short: 'Sun', letter: 'S', name: 'Sunday' },
  { index: 1, short: 'Mon', letter: 'M', name: 'Monday' },
  { index: 2, short: 'Tue', letter: 'T', name: 'Tuesday' },
  { index: 3, short: 'Wed', letter: 'W', name: 'Wednesday' },
  { index: 4, short: 'Thu', letter: 'T', name: 'Thursday' },
  { index: 5, short: 'Fri', letter: 'F', name: 'Friday' },
  { index: 6, short: 'Sat', letter: 'S', name: 'Saturday' },
];

/** Every half hour from midnight to midnight: "00:00", "00:30", ... "24:00". */
export const TIME_OPTIONS = Array.from({ length: 49 }, (_, i) => {
  const h = Math.floor(i / 2);
  return `${String(h).padStart(2, '0')}:${i % 2 ? '30' : '00'}`;
});

/** A new day starts as a typical afternoon-to-evening window. */
export const DEFAULT_RANGE = { start: '11:00', end: '21:00' } as const;

/** "13:30" -> "1:30 PM"; "24:00" and "00:00" -> "12:00 AM". */
export function formatTime(time: string) {
  const [h, m] = time.split(':').map(Number);
  const hour = h % 24;
  const suffix = hour < 12 ? 'AM' : 'PM';
  return `${hour % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function isAllDay(day: DayAvailability): day is { all_day: true } {
  return 'all_day' in day && day.all_day;
}

/** Does this range end after midnight (an end time earlier than its start)? */
export function isOvernight(day: DayAvailability) {
  return !isAllDay(day) && day.end < day.start;
}

/** "9:00 AM – 1:00 AM (next day)". */
export function formatRange(day: { start: string; end: string }) {
  const end = `${formatTime(day.end)}${day.end < day.start ? ' (next day)' : ''}`;
  return `${formatTime(day.start)} – ${end}`;
}

/** Same start and end isn't a range: either a mistake or meant to be "All day". */
export function isEmptyRange(day: DayAvailability) {
  return !isAllDay(day) && day.end === day.start;
}

/** The first problem found, or null if every range is valid. */
export function availabilityError(value: WeeklyAvailability) {
  for (const day of DAYS) {
    const d = value[`${day.index}`];
    if (d && isEmptyRange(d)) {
      return `${day.name}: the end time can't be the same as the start time.`;
    }
  }
  return null;
}

/** One line per available day, in week order, e.g. "Sat: 11:00 AM – 3:00 PM". */
export function describeAvailability(value: WeeklyAvailability | null | undefined) {
  return DAYS.flatMap((day) => {
    const d = value?.[`${day.index}`];
    if (!d) return [];
    return [
      `${day.short}: ${isAllDay(d) ? 'All day' : formatRange(d)}`,
    ];
  });
}

// Restaurants' hours of operation use the same shape (restaurant_profiles.hours, migration
// 0022): the days listed are the days it's open.

function minutes(time: string) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Each weekday's covered minutes [from, to) on that calendar day, counting the part of an
 * overnight range that spills past midnight into the next day (Saturday wraps to Sunday).
 */
function dailySpans(value: WeeklyAvailability) {
  const spans: [number, number][][] = DAYS.map(() => []);
  for (const day of DAYS) {
    const d = value[`${day.index}`];
    if (!d) continue;
    if (isAllDay(d)) {
      spans[day.index].push([0, 24 * 60]);
    } else if (isOvernight(d)) {
      spans[day.index].push([minutes(d.start), 24 * 60]);
      spans[(day.index + 1) % 7].push([0, minutes(d.end)]);
    } else {
      spans[day.index].push([minutes(d.start), minutes(d.end)]);
    }
  }
  return spans;
}

/** Is the restaurant open on this YYYY-MM-DD date? Restaurants with no hours set: yes. */
export function isOpenOn(hours: WeeklyAvailability | null | undefined, isoDate: string) {
  if (!hours || Object.keys(hours).length === 0) return true;
  const [y, m, d] = isoDate.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay() as DayIndex;
  return !!hours[`${weekday}`];
}

/**
 * When a creator's free time overlaps a restaurant's open hours. null when either side
 * hasn't set theirs, so there's nothing to compare. An empty list means no overlap.
 */
export function hoursOverlap(
  hours: WeeklyAvailability | null | undefined,
  availability: WeeklyAvailability | null | undefined,
) {
  if (!hours || !availability) return null;
  if (Object.keys(hours).length === 0 || Object.keys(availability).length === 0) return null;
  const open = dailySpans(hours);
  const free = dailySpans(availability);
  return DAYS.filter((day) =>
    open[day.index].some(([a1, a2]) =>
      free[day.index].some(([b1, b2]) => Math.max(a1, b1) < Math.min(a2, b2)),
    ),
  );
}
