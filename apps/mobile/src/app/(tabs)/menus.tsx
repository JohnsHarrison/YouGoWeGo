import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { unwrap, useLoad } from '@/hooks/use-load';
import { formatMoney } from '@/lib/collab-status';
import { supabase } from '@/lib/supabase';
import type { CompMenu } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

/** Comp menus (PRD 5.3): the restaurant decides exactly what it comps, up front. */
export default function MenusScreen() {
  const { session } = useAuth();
  const userId = session!.user.id;

  const { state } = useLoad(async () => {
    const result = await supabase
      .from('comp_menus')
      .select('*, comp_menu_items(*)')
      .eq('restaurant_id', userId)
      .is('archived_at', null)
      .order('created_at');
    return unwrap(result) as CompMenu[];
  }, [userId]);

  return (
    <Screen
      title="Comp menus"
      subtitle="Plan exactly what you'll comp. Every offer uses one of these, and creators can't swap items.">
      <LoadView state={state}>
        {(menus) =>
          menus.length === 0 ? (
            <Message>No menus yet. Start with something like 3 small plates and a drink.</Message>
          ) : (
            menus.map((menu) => {
              const items = menu.comp_menu_items ?? [];
              const total = items.reduce((sum, i) => sum + i.retail_value_cents, 0);
              return (
                <Pressable key={menu.id} onPress={() => router.push(`/menu/${menu.id}`)}>
                  <Card>
                    <ThemedText type="smallBold">{menu.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {items.length} items · {formatMoney(total)} retail
                    </ThemedText>
                  </Card>
                </Pressable>
              );
            })
          )
        }
      </LoadView>
      <Button label="New comp menu" onPress={() => router.push('/menu/new')} />
    </Screen>
  );
}
