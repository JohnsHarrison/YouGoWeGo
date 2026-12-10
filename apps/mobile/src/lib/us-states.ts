/** US states plus DC, as [abbreviation, name], in order of abbreviation. */
export const US_STATES: readonly (readonly [string, string])[] = [
  ['AK', 'Alaska'],
  ['AL', 'Alabama'],
  ['AR', 'Arkansas'],
  ['AZ', 'Arizona'],
  ['CA', 'California'],
  ['CO', 'Colorado'],
  ['CT', 'Connecticut'],
  ['DC', 'District of Columbia'],
  ['DE', 'Delaware'],
  ['FL', 'Florida'],
  ['GA', 'Georgia'],
  ['HI', 'Hawaii'],
  ['IA', 'Iowa'],
  ['ID', 'Idaho'],
  ['IL', 'Illinois'],
  ['IN', 'Indiana'],
  ['KS', 'Kansas'],
  ['KY', 'Kentucky'],
  ['LA', 'Louisiana'],
  ['MA', 'Massachusetts'],
  ['MD', 'Maryland'],
  ['ME', 'Maine'],
  ['MI', 'Michigan'],
  ['MN', 'Minnesota'],
  ['MO', 'Missouri'],
  ['MS', 'Mississippi'],
  ['MT', 'Montana'],
  ['NC', 'North Carolina'],
  ['ND', 'North Dakota'],
  ['NE', 'Nebraska'],
  ['NH', 'New Hampshire'],
  ['NJ', 'New Jersey'],
  ['NM', 'New Mexico'],
  ['NV', 'Nevada'],
  ['NY', 'New York'],
  ['OH', 'Ohio'],
  ['OK', 'Oklahoma'],
  ['OR', 'Oregon'],
  ['PA', 'Pennsylvania'],
  ['RI', 'Rhode Island'],
  ['SC', 'South Carolina'],
  ['SD', 'South Dakota'],
  ['TN', 'Tennessee'],
  ['TX', 'Texas'],
  ['UT', 'Utah'],
  ['VA', 'Virginia'],
  ['VT', 'Vermont'],
  ['WA', 'Washington'],
  ['WI', 'Wisconsin'],
  ['WV', 'West Virginia'],
  ['WY', 'Wyoming'],
];

/** "TX" or "Texas" -> "TX"; anything else -> null. */
export function stateCode(text: string | null | undefined) {
  const t = (text ?? '').trim().toLowerCase();
  if (!t) return null;
  return US_STATES.find(([code, name]) => code.toLowerCase() === t || name.toLowerCase() === t)?.[0] ?? null;
}

/** "Austin, TX" -> { city: "Austin", state: "TX" }. Unrecognised text stays as the city. */
export function splitCityState(value: string | null | undefined) {
  const text = (value ?? '').trim();
  const comma = text.lastIndexOf(',');
  if (comma > 0) {
    const state = stateCode(text.slice(comma + 1));
    if (state) return { city: text.slice(0, comma).trim(), state };
  }
  return { city: text, state: null as string | null };
}

/** { "Austin", "TX" } -> "Austin, TX". */
export function joinCityState(city: string, state: string | null) {
  const c = city.trim();
  return c && state ? `${c}, ${state}` : c;
}
