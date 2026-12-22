import { TextField } from '@/components/text-field';

/** Up to $99,999.99. */
const MAX_DIGITS = 7;

/** 1234 -> "12.34", 5 -> "0.05". */
export function formatCents(cents: number) {
  const dollars = Math.floor(cents / 100).toLocaleString('en-US');
  return `${dollars}.${String(cents % 100).padStart(2, '0')}`;
}

/**
 * A price entered like a cash register: it starts empty (with a "$0.00" hint), each digit typed enters on
 * the right and shifts the others left (1 -> 0.01, 2 -> 0.12, 5 -> 1.25), and backspace
 * removes the last digit. Only digits are accepted. The value is in cents (null = empty).
 */
export function MoneyField({
  label,
  accessibilityLabel,
  value,
  onChange,
}: {
  /** Shown above the field. */
  label?: string;
  /** Read by screen readers when there's no visible label. */
  accessibilityLabel?: string;
  value: number | null;
  onChange: (cents: number | null) => void;
}) {
  // Empty until something is typed; "$0.00" is only a hint.
  const text = value === null ? '' : `$${formatCents(value)}`;

  function change(next: string) {
    // Keep only digits; leading zeros fall away, so "$00.001" becomes 1 cent.
    const digits = next.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITS);
    onChange(digits ? Number(digits) : null);
  }

  return (
    <TextField
      label={label}
      value={text}
      placeholder="$0.00"
      onChangeText={change}
      keyboardType="number-pad"
      inputMode="numeric"
      // Keep the cursor at the end, so digits always enter on the right.
      selection={{ start: text.length, end: text.length }}
      contextMenuHidden
      accessibilityLabel={accessibilityLabel ?? label ?? 'Price'}
      accessibilityValue={{ text: value === null ? 'empty' : text }}
    />
  );
}
