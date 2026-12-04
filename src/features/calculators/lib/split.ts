export type SplitInput = {
  total: number;
  tipPercent: number;
  people: number;
  /** Round each share up to the next whole rupee. */
  roundUp: boolean;
};

export type SplitResult = {
  tip: number;
  grandTotal: number;
  perPerson: number;
  /** What everyone pays together (more than grandTotal when rounding up). */
  collected: number;
  /** Extra collected because of rounding up. */
  extra: number;
};

export const TIP_RATES = [0, 5, 10, 15, 20] as const;
export const MAX_PEOPLE = 1000;
export const MAX_TIP = 100;

export function calculateSplit({ total, tipPercent, people, roundUp }: SplitInput): SplitResult {
  const tip = (total * tipPercent) / 100;
  const grandTotal = total + tip;
  // Work in paise so an exact ₹100.00 share isn't pushed to ₹101 by float noise.
  const sharePaise = Math.round((grandTotal / people) * 100);
  const perPerson = roundUp ? Math.ceil(sharePaise / 100) : sharePaise / 100;
  const collected = roundUp ? perPerson * people : grandTotal;
  return { tip, grandTotal, perPerson, collected, extra: Math.max(0, collected - grandTotal) };
}
