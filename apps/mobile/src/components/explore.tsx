import { type Href, router } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { HorizontalScroll } from '@/components/horizontal-scroll';
import { LoadView } from '@/components/load-view';
import { PalettePicker } from '@/components/palette-picker';
import { Message } from '@/components/message';
import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { type BrowseRestaurant, guestMatch, searchScore, tagOptions } from '@/lib/browse';
import { CUISINES, VIBE_TAGS } from '@/lib/options';
import { rpc } from '@/lib/supabase';
import { useTabBarPlacement, WEB_BOTTOM_BAR_HEIGHT } from '@/lib/tab-bar';
import { useAuth } from '@/providers/auth-provider';

/** Wide enough to put the search bar on the same row as the logo and sign-in. */
const WIDE = 760;
const MAX_WIDTH = 1200;

/**
 * Explore: search restaurants by name or city, filter by food and vibe (with a match
 * percentage), and placeholders for photos, blog posts and events. Guests see it as the
 * public home page; signed-in accounts see it as their first tab.
 */
export function Explore() {
  const { state } = useLoad(async () => {
    const rows = (await rpc('browse_restaurants')) as BrowseRestaurant[] | null;
    return rows ?? [];
  });

  return <LoadView state={state}>{(restaurants) => <Home restaurants={restaurants} />}</LoadView>;
}

function Home({ restaurants }: { restaurants: BrowseRestaurant[] }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // Signed in, this is the Explore tab: the tab bar does the navigating.
  const { session, profile } = useAuth();
  const signedIn = Boolean(session && profile);
  const placement = useTabBarPlacement();
  const wide = width >= WIDE;
  // The wide web tab bar floats over the top of the page, and already shows the name.
  const underTopBar = signedIn && placement === 'top';
  const bottomSpace = !signedIn
    ? 0
    : placement === 'bottom'
      ? WEB_BOTTOM_BAR_HEIGHT
      : placement === 'native'
        ? BottomTabInset
        : 0;

  const [search, setSearch] = useState('');
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [vibes, setVibes] = useState<string[]>([]);

  const cuisineOptions = tagOptions(
    CUISINES,
    restaurants.flatMap((r) => r.cuisines ?? []),
  );
  const vibeOptions = tagOptions(
    VIBE_TAGS,
    restaurants.flatMap((r) => r.vibe_tags ?? []),
  );

  const searching = search.trim().length > 0;
  const filtering = cuisines.length + vibes.length > 0;
  const results = restaurants
    .map((r) => ({
      restaurant: r,
      score: searchScore(r, search),
      match: guestMatch(r, cuisines, vibes),
    }))
    .filter(({ score }) => score > 0)
    // With filters on, only places that match at least one pick.
    .filter(({ match }) => !filtering || (match.percent ?? 0) > 0)
    // Best match first, then the closest name match, then by name.
    .sort(
      (a, b) =>
        (b.match.percent ?? 0) - (a.match.percent ?? 0) ||
        b.score - a.score ||
        a.restaurant.name.localeCompare(b.restaurant.name),
    );

  const toggle = (list: string[], set: (next: string[]) => void, value: string) =>
    set(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

  const searchBar = (
    <View style={[styles.search, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <ThemedText style={styles.searchIcon}>🔍</ThemedText>
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Search restaurants by name or city, state"
        placeholderTextColor={theme.textSecondary}
        style={[styles.searchInput, { color: theme.text }]}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel="Search restaurants by name or city"
      />
      {searching ? (
        <Pressable accessibilityLabel="Clear search" onPress={() => setSearch('')}>
          <ThemedText themeColor="textSecondary">✕</ThemedText>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={{ paddingBottom: insets.bottom + bottomSpace + Spacing.five }}
      keyboardShouldPersistTaps="handled">
      {/* Top bar: logo, search, sign in */}
      <View
        style={[
          styles.topBar,
          {
            backgroundColor: theme.text,
            paddingTop: underTopBar ? Spacing.six + Spacing.five : insets.top + Spacing.two,
          },
        ]}>
        <View style={[styles.inner, styles.topRow]}>
          {underTopBar ? null : (
            <ThemedText type="subtitle" style={[styles.brand, { color: theme.background }]}>
              MeGoWeGo
            </ThemedText>
          )}
          {wide ? <View style={styles.flex}>{searchBar}</View> : <View style={styles.flex} />}
          {signedIn ? null : (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/sign-in')}
              style={({ pressed }) => [styles.signIn, pressed && styles.pressed]}>
              {wide ? (
                <ThemedText type="small" style={{ color: theme.background, opacity: 0.8 }}>
                  Hello, sign in
                </ThemedText>
              ) : null}
              <ThemedText type="smallBold" style={{ color: theme.background }}>
                {wide ? 'Log in / Create account' : 'Log in'}
              </ThemedText>
            </Pressable>
          )}
          <PalettePicker style={{ alignSelf: 'center' }} />
        </View>
        {!wide ? <View style={[styles.inner, styles.searchRow]}>{searchBar}</View> : null}
      </View>

      {/* Filters: food and vibe */}
      <View style={[styles.filterBand, { backgroundColor: theme.backgroundElement }]}>
        <View style={styles.inner}>
          <TagRow
            label="Food"
            options={cuisineOptions}
            selected={cuisines}
            onToggle={(v) => toggle(cuisines, setCuisines, v)}
          />
          <TagRow
            label="Vibe"
            options={vibeOptions}
            selected={vibes}
            onToggle={(v) => toggle(vibes, setVibes, v)}
          />
        </View>
      </View>

      <View style={[styles.inner, styles.body]}>
        {/* Results */}
        {searching || filtering ? (
          <View style={styles.section}>
            <View style={styles.resultsHeader}>
              <ThemedText type="subtitle">
                {results.length} {results.length === 1 ? 'restaurant' : 'restaurants'}
              </ThemedText>
              <Pressable
                onPress={() => {
                  setSearch('');
                  setCuisines([]);
                  setVibes([]);
                }}>
                <ThemedText type="linkPrimary">Clear all</ThemedText>
              </Pressable>
            </View>
            {filtering ? (
              <ThemedText type="small" themeColor="textSecondary">
                Best match first. The match is how many of your picks each restaurant has.
              </ThemedText>
            ) : null}
            {results.length === 0 ? (
              <Message>No restaurants match yet. Try fewer filters or another city.</Message>
            ) : (
              <View style={styles.cards}>
                {results.map(({ restaurant, match }) => (
                  <RestaurantCard
                    key={restaurant.user_id}
                    restaurant={restaurant}
                    match={match}
                    wide={wide}
                  />
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* Placeholders: photos, blog posts, events */}
        <View
          style={[styles.hero, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}>
          <ThemedText type="title" style={styles.heroTitle}>
            Find your next favorite spot
          </ThemedText>
          <ThemedText themeColor="textSecondary">
            Real videos from local creators, made with the restaurants you love.
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Featured photo coming soon
          </ThemedText>
        </View>

        <View style={[styles.placeholders, wide && styles.placeholdersWide]}>
          <Placeholder icon="📸" title="Photos" text="Dishes and moments from local restaurants." />
          <Placeholder
            icon="📝"
            title="From the blog"
            text="Guides, interviews and new openings."
          />
          <Placeholder icon="📅" title="Events" text="Tastings, pop-ups and creator meetups." />
        </View>
      </View>
    </ScrollView>
  );
}

function TagRow({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.tagRow}>
      <ThemedText type="smallBold" style={styles.tagLabel}>
        {label}
      </ThemedText>
      <HorizontalScroll style={styles.flex} contentContainerStyle={styles.tags}>
        {options.map((option) => {
          const on = selected.includes(option);
          return (
            <Pressable
              key={option}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => onToggle(option)}
              style={[
                styles.tag,
                {
                  backgroundColor: on ? theme.accent : theme.background,
                  borderColor: on ? theme.accent : theme.backgroundSelected,
                },
              ]}>
              <ThemedText type="small" style={{ color: on ? '#fff' : theme.text }}>
                {on ? '✓ ' : ''}
                {option}
              </ThemedText>
            </Pressable>
          );
        })}
      </HorizontalScroll>
    </View>
  );
}

function RestaurantCard({
  restaurant: r,
  match,
  wide,
}: {
  restaurant: BrowseRestaurant;
  match: ReturnType<typeof guestMatch>;
  wide: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`See ${r.name}'s Showcase`}
      onPress={() => router.push(`/restaurant/${r.user_id}` as Href)}
      style={({ pressed }) => [
        styles.card,
        wide && styles.cardWide,
        { backgroundColor: theme.backgroundElement },
        pressed && styles.pressed,
      ]}>
      <View style={styles.cardTop}>
        <Avatar info={r} kind="restaurant" size={52} name={r.name} />
        <View style={styles.flex}>
          <ThemedText type="smallBold">{r.name}</ThemedText>
          {r.city ? (
            <ThemedText type="small" themeColor="textSecondary">
              📍 {r.city}
            </ThemedText>
          ) : null}
        </View>
        {match.percent !== null ? (
          <View style={[styles.badge, { backgroundColor: theme.backgroundSelected }]}>
            <ThemedText type="smallBold">{match.percent}% match</ThemedText>
          </View>
        ) : null}
      </View>
      {r.cuisines?.length ? (
        <ThemedText type="small">Food: {r.cuisines.join(', ')}</ThemedText>
      ) : null}
      {r.vibe_tags?.length ? (
        <ThemedText type="small" themeColor="textSecondary">
          Vibe: {r.vibe_tags.join(', ')}
        </ThemedText>
      ) : null}
      {match.cuisines.length + match.vibes.length ? (
        <ThemedText type="small" style={{ color: theme.success }}>
          ✓ Has {[...match.cuisines, ...match.vibes].join(', ')}
        </ThemedText>
      ) : null}
      <ThemedText type="linkPrimary">See their Showcase →</ThemedText>
    </Pressable>
  );
}

function Placeholder({ icon, title, text }: { icon: string; title: string; text: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.placeholder, { backgroundColor: theme.backgroundElement }]}>
      <View style={[styles.placeholderImage, { backgroundColor: theme.backgroundSelected }]}>
        <ThemedText style={styles.placeholderIcon}>{icon}</ThemedText>
      </View>
      <ThemedText type="smallBold">{title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {text}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Coming soon
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
  inner: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
  },
  topBar: {
    // Above the page below, so the open palette dropdown covers it.
    zIndex: 10,
    paddingBottom: Spacing.three,
    gap: Spacing.three,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
  },
  searchRow: {
    paddingTop: 0,
  },
  brand: {
    fontSize: 24,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.three,
    borderWidth: 2,
    paddingHorizontal: Spacing.three,
    minHeight: 44,
  },
  searchIcon: {
    fontSize: 16,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: Spacing.two,
  },
  signIn: {
    alignItems: 'flex-end',
  },
  filterBand: {
    paddingVertical: Spacing.three,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  tagLabel: {
    width: 40,
  },
  tags: {
    gap: Spacing.two,
    paddingRight: Spacing.four,
  },
  tag: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
  },
  body: {
    paddingTop: Spacing.four,
    gap: Spacing.four,
  },
  section: {
    gap: Spacing.three,
  },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cards: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  card: {
    width: '100%',
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  cardWide: {
    width: '48.5%',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  badge: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: 999,
  },
  hero: {
    borderWidth: 1,
    borderRadius: Spacing.four,
    padding: Spacing.five,
    minHeight: 220,
    justifyContent: 'center',
    gap: Spacing.two,
  },
  heroTitle: {
    fontSize: 32,
    lineHeight: 38,
  },
  placeholders: {
    gap: Spacing.three,
  },
  placeholdersWide: {
    flexDirection: 'row',
  },
  placeholder: {
    flex: 1,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  placeholderImage: {
    height: 140,
    borderRadius: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  placeholderIcon: {
    fontSize: 36,
    lineHeight: 44,
  },
});
