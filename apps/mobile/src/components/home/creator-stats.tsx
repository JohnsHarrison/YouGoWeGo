import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { TrustScore } from '@/components/ratings';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { AvatarInfo } from '@/lib/avatar';
import type { Compatibility } from '@/lib/compatibility';
import { platformName } from '@/lib/socials';
import type { CreatorPlatform, Pair } from '@/lib/types';

/** One creator as the restaurant sees them: how well they fit, audience and trust score. */
export type CreatorMatch = {
  creatorId: string;
  city: string | null;
  fit: Compatibility;
  platforms: Pick<CreatorPlatform, 'creator_id' | 'platform' | 'site_name' | 'follower_count'>[];
  followers: number;
  score: number | null;
  pair: Pair | null;
  /** Days the creator is free while the restaurant is open; null if either hasn't set theirs. */
  hoursOverlap: { short: string }[] | null;
  /** False until the creator picks the days they're free; they can't get offers until then. */
  hoursSet: boolean;
  /** False while the creator has switched offers off (migration 0024). */
  accepting: boolean;
};

/** The match details shown on both suggested and past creator cards. */
export function CreatorStats({
  creator,
  name,
  avatar,
}: {
  creator: CreatorMatch;
  name: string;
  avatar: AvatarInfo | undefined;
}) {
  const theme = useTheme();
  const { city, fit, pair, platforms, followers, score, hoursOverlap } = creator;
  return (
    <>
      <View style={styles.titleRow}>
        <Avatar info={avatar} kind="creator" size={44} name={name} />
        <ThemedText type="smallBold" style={styles.name}>
          {name}
        </ThemedText>
        {fit.percent !== null ? (
          <View style={[styles.badge, { backgroundColor: theme.backgroundSelected }]}>
            <ThemedText type="smallBold">{fit.percent}% match</ThemedText>
          </View>
        ) : null}
      </View>
      <ThemedText type="small">
        {followers.toLocaleString('en-US')} followers
        {platforms.some((p) => p.follower_count)
          ? ` (${platforms
              .filter((p) => p.follower_count)
              .map((p) => `${platformName(p)} ${p.follower_count!.toLocaleString('en-US')}`)
              .join(' · ')})`
          : ''}
      </ThemedText>
      <TrustScore score={score} />
      {fit.percent === null ? (
        <ThemedText type="small" themeColor="textSecondary">
          Pick food types and platforms in your profile to see how well creators match.
        </ThemedText>
      ) : (
        <>
          {fit.cuisines.wanted ? (
            <ThemedText type="small" themeColor="textSecondary">
              Food: {fit.cuisines.matched.length} of {fit.cuisines.wanted}
              {fit.cuisines.matched.length ? ` (${fit.cuisines.matched.join(', ')})` : ''}
            </ThemedText>
          ) : null}
          {fit.platforms.wanted ? (
            <ThemedText type="small" themeColor="textSecondary">
              Platforms: {fit.platforms.matched.length} of {fit.platforms.wanted}
              {fit.platforms.matched.length ? ` (${fit.platforms.matched.join(', ')})` : ''}
            </ThemedText>
          ) : null}
        </>
      )}
      {!creator.accepting || !creator.hoursSet ? (
        <ThemedText type="smallBold" style={{ color: theme.warning }}>
          ⚠ Not accepting offers right now
          {creator.accepting ? ' (hasn’t set their availability)' : ''}
        </ThemedText>
      ) : null}
      {!creator.accepting ? (
        <ThemedText type="small" themeColor="textSecondary">
          Hours: paused while they’re not accepting offers
        </ThemedText>
      ) : !creator.hoursSet ? (
        <ThemedText type="small" style={{ color: theme.warning }}>
          Hours: not set
        </ThemedText>
      ) : hoursOverlap === null ? (
        <ThemedText type="small" themeColor="textSecondary">
          Hours: can&apos;t compare yet (hours or availability not set)
        </ThemedText>
      ) : hoursOverlap.length ? (
        <ThemedText type="small" style={{ color: theme.success }}>
          ✓ Hours compatible: free while you&apos;re open on{' '}
          {hoursOverlap.map((d) => d.short).join(', ')}
        </ThemedText>
      ) : (
        <ThemedText type="small" style={{ color: theme.warning }}>
          ⚠ Hours not compatible: they aren&apos;t free while you&apos;re open
        </ThemedText>
      )}
      <ThemedText type="small" themeColor="textSecondary">
        {[city, pair ? `Paired · Tier ${pair.tier}` : 'Not paired yet'].filter(Boolean).join(' · ')}
      </ThemedText>
    </>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  name: {
    flex: 1,
  },
  badge: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: 999,
  },
});
