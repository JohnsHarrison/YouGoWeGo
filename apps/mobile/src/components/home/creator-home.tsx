import { CollabLists } from '@/components/home/collab-lists';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { useLoad } from '@/hooks/use-load';
import { loadCollabs, loadNames } from '@/lib/queries';

export function CreatorHome() {
  const { state } = useLoad(async () => {
    const collabs = await loadCollabs();
    const names = await loadNames(collabs.map((c) => c.restaurant_id));
    return { collabs, names };
  });

  return (
    <Screen title="Your collabs">
      <LoadView state={state}>
        {({ collabs, names }) =>
          collabs.length === 0 ? (
            <Message>
              No offers yet. When a restaurant sends you one, it shows up here and you&apos;ll
              get an email.
            </Message>
          ) : (
            <CollabLists
              collabs={collabs}
              role="creator"
              names={names}
              otherSide={(c) => c.restaurant_id}
            />
          )
        }
      </LoadView>
    </Screen>
  );
}
