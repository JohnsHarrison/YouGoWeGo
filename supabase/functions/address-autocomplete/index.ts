// Address suggestions as the user types, from Geoapify (OpenStreetMap data).
//
// The app calls this instead of Geoapify directly so the API key never ships in the app.
// Only signed-in users can call it (the default JWT check stays on).
//
// Secrets: GEOAPIFY_API_KEY (supabase secrets set GEOAPIFY_API_KEY=...).
// To switch providers later, change only this file; the app reads the same response shape.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type GeoapifyResult = {
  formatted?: string;
  address_line1?: string;
  address_line2?: string;
  city?: string;
  town?: string;
  village?: string;
  state?: string;
  state_code?: string;
  postcode?: string;
  country_code?: string;
  lat?: number;
  lon?: number;
};

export type Suggestion = {
  /** Full one-line address, e.g. "123 Main St, Austin, TX 78701". */
  address: string;
  line1: string;
  line2: string;
  city: string | null;
  state: string | null;
  postcode: string | null;
  lat: number | null;
  lon: number | null;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const key = Deno.env.get('GEOAPIFY_API_KEY');
  if (!key) return json({ error: 'Address lookup is not set up.' }, 500);

  let text = '';
  // 'city' returns cities only (for a City, ST field); anything else returns addresses.
  let type = '';
  try {
    const body = await req.json();
    text = String(body?.text ?? '').trim();
    type = body?.type === 'city' ? 'city' : '';
  } catch {
    return json({ error: 'Send JSON like {"text": "123 Main"}.' }, 400);
  }
  if (text.length < (type === 'city' ? 2 : 3)) return json({ suggestions: [] });
  if (text.length > 200) text = text.slice(0, 200);

  const url = new URL('https://api.geoapify.com/v1/geocode/autocomplete');
  url.searchParams.set('text', text);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '5');
  url.searchParams.set('lang', 'en');
  url.searchParams.set('filter', 'countrycode:us');
  if (type) url.searchParams.set('type', type);
  url.searchParams.set('apiKey', key);

  const response = await fetch(url);
  if (!response.ok) {
    return json({ error: `Address lookup failed (${response.status}).` }, 502);
  }
  const body = (await response.json()) as { results?: GeoapifyResult[] };

  const seen = new Set<string>();
  const suggestions: Suggestion[] = [];
  for (const r of body.results ?? []) {
    const line1 = r.address_line1 ?? '';
    // "Austin, TX 78701, United States of America" -> "Austin, TX 78701"
    const line2 = (r.address_line2 ?? '').replace(/,\s*United States( of America)?$/i, '');
    const city = r.city ?? r.town ?? r.village ?? null;
    const state = r.state_code?.toUpperCase() ?? r.state ?? null;
    const address =
      type === 'city'
        ? [city, state].filter(Boolean).join(', ')
        : [line1, line2].filter(Boolean).join(', ');
    if (!address || seen.has(address) || (type === 'city' && !city)) continue;
    seen.add(address);
    suggestions.push({
      address,
      line1,
      line2,
      city,
      state,
      postcode: r.postcode ?? null,
      lat: r.lat ?? null,
      lon: r.lon ?? null,
    });
  }

  return json({ suggestions });
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
