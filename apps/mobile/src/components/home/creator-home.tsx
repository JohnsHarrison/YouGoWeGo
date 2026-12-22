import { router } from 'expo-router';

import { Button } from '@/components/button';
import { CollabLists } from '@/components/home/collab-lists';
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

  const { state } = useLoad(async () => {
    const [collabs, me] = await Promise.all([
      loadCollabs(),
      supabase
        .from('creator_profiles')
        .select('weekly_availability, accepting_offers')
        .eq('user_id', userId)
        .maybeSingle(),
    ]);
    const names = await loadNames(collabs.map((c) => c.restaurant_id));
    const mine = unwrap(me) as {
      weekly_availability: WeeklyAvailability | null;
      accepting_offers: boolean;
    } | null;
    return {
      collabs,
      names,
      hoursSet: hasHours(mine?.weekly_availability),
      accepting: mine?.accepting_offers ?? true,
    };
  }, [userId]);

  return (
    <Screen title="Your collabs">
      <LoadView state={state}>
        {({ collabs, names, hoursSet, accepting }) => (
          <>
            {!accepting ? (
              <OffersPausedWarning>
                <Button
                  label="Go to Accepting offers"
                  variant="secondary"
                  onPress={() => router.push('/profile')}
                />
              </OffersPausedWarning>
            ) : !hoursSet ? (
              <NoHoursWarning>
                <Button
                  label="Set your availability"
                  variant="secondary"
                  onPress={() => router.push('/profile')}
                />
              </NoHoursWarning>
            ) : null}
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
