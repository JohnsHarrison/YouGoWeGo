import { type Href, router } from 'expo-router';

import { AccountWarnings } from '@/components/account-warnings';
import { Button } from '@/components/button';
import { CollabLists } from '@/components/home/collab-lists';
import { type ShowcasedVideo, ShowcaseCredits } from '@/components/home/showcase-credits';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { hasHours, NoHoursWarning, OffersPausedWarning } from '@/components/no-hours-warning';
import { Screen } from '@/components/screen';
import { unwrap, useLoad } from '@/hooks/use-load';
import type { WeeklyAvailability } from '@/lib/availability';
import { loadCollabs, loadNames } from '@/lib/queries';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export function CreatorHome() {
  const { session } = useAuth();
  const userId = session!.user.id;

  const { state, reload } = useLoad(async () => {
    const [collabs, me, showcased] = await Promise.all([
      loadCollabs(),
      supabase
        .from('creator_profiles')
        .select('weekly_availability, accepting_offers')
        .eq('user_id', userId)
        .maybeSingle(),
      // Row level security limits this to collabs where I'm the creator.
      supabase
        .from('showcase_items')
        .select('collab_id, credit_creator, created_at, collabs!inner(restaurant_id, creator_id, comp_menu_name), videos(deleted_at)')
        .eq('shown', true)
        .eq('collabs.creator_id', userId)
        .order('created_at', { ascending: false }),
    ]);
    const showcaseRows = (unwrap(showcased) ?? []) as unknown as {
      collab_id: string;
      credit_creator: boolean | null;
      collabs: { restaurant_id: string; comp_menu_name: string | null };
      videos: { deleted_at: string | null } | null;
    }[];
    const live = showcaseRows.filter((r) => r.videos && !r.videos.deleted_at);
    const names = await loadNames([
      ...collabs.map((c) => c.restaurant_id),
      ...live.map((r) => r.collabs.restaurant_id),
    ]);
    const videos: ShowcasedVideo[] = live.map((r) => ({
      collabId: r.collab_id,
      restaurantName: names[r.collabs.restaurant_id] ?? 'A restaurant',
      menuName: r.collabs.comp_menu_name,
      credit: r.credit_creator,
    }));
    const mine = unwrap(me) as {
      weekly_availability: WeeklyAvailability | null;
      accepting_offers: boolean;
    } | null;
    return {
      collabs,
      videos,
      names,
      hoursSet: hasHours(mine?.weekly_availability),
      accepting: mine?.accepting_offers ?? true,
    };
  }, [userId]);

  return (
    <Screen title="Your collabs">
      <AccountWarnings />
      <LoadView state={state}>
        {({ collabs, videos, names, hoursSet, accepting }) => (
          <>
            {!accepting ? (
              <OffersPausedWarning>
                <Button
                  label="Go to Accepting offers"
                  variant="secondary"
                  onPress={() => router.push('/more/profile' as Href)}
                />
              </OffersPausedWarning>
            ) : !hoursSet ? (
              <NoHoursWarning>
                <Button
                  label="Set your availability"
                  variant="secondary"
                  onPress={() => router.push('/more/profile' as Href)}
                />
              </NoHoursWarning>
            ) : null}
            <ShowcaseCredits videos={videos} onChanged={reload} />
            {collabs.length === 0 ? (
              <Message>
                No offers yet. When a restaurant sends you one, it shows up here and you&apos;ll get
                an email.
              </Message>
            ) : (
              <CollabLists
                collabs={collabs}
                role="creator"
                names={names}
                otherSide={(c) => c.restaurant_id}
              />
            )}
          </>
        )}
      </LoadView>
    </Screen>
  );
}
