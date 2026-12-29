import { FoodLog } from '@/components/food-log';
import { Screen } from '@/components/screen';

/** A diner's private food log (only diners get this tab). */
export default function FoodLogScreen() {
  return (
    <Screen title="Food log">
      <FoodLog />
    </Screen>
  );
}
