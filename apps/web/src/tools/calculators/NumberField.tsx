import { TextInput } from '../../components/ui';

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  placeholder?: string;
  /** `decimal` (default), `integer` or `signed` (allows a minus sign). */
  kind?: 'decimal' | 'integer' | 'signed';
};

/**
 * A text input for numbers. Kept as text so "1,00,000" and "₹" are accepted
 * (`parseNumber` from @everything/calc cleans them), with the right phone keypad.
 */
export function NumberField({
  label,
  value,
  onChange,
  error,
  placeholder,
  kind = 'decimal',
}: Props) {
  return (
    <TextInput
      label={label}
      value={value}
      onChange={onChange}
      error={error ?? undefined}
      placeholder={placeholder}
      inputMode={kind === 'integer' ? 'numeric' : kind === 'signed' ? 'text' : 'decimal'}
      autoComplete="off"
      className="tabular-nums"
    />
  );
}
