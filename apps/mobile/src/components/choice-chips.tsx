import { ChipSelect } from '@/components/chip-select';

/** Chips where exactly one option is on. Tapping the one that's on keeps it on. */
export function ChoiceChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <ChipSelect
      label={label}
      options={options}
      selected={[value]}
      onChange={(next) => {
        const picked = next.find((o) => o !== value) as T | undefined;
        if (picked) onChange(picked);
      }}
    />
  );
}
