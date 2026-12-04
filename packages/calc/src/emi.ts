export type EmiInput = {
  principal: number;
  /** Annual interest rate in percent, e.g. 8.5. */
  annualRate: number;
  months: number;
};

export type AmortizationYear = {
  /** 1-based loan year (months 1–12 are year 1). */
  year: number;
  principal: number;
  interest: number;
  /** Outstanding balance at the end of the year. */
  balance: number;
};

export type EmiResult = {
  emi: number;
  totalInterest: number;
  totalPayment: number;
  years: AmortizationYear[];
};

export const MAX_TENURE_MONTHS = 600;
export const MAX_RATE = 100;

/**
 * Reducing-balance EMI: P·r·(1+r)^n / ((1+r)^n − 1), where r is the monthly rate.
 * A 0% rate falls back to P / n.
 */
export function monthlyEmi(principal: number, annualRate: number, months: number): number {
  if (months <= 0 || principal <= 0) return 0;
  const r = annualRate / 12 / 100;
  if (r === 0) return principal / months;
  const growth = (1 + r) ** months;
  return (principal * r * growth) / (growth - 1);
}

/** EMI plus a year-by-year amortization summary. Values are unrounded. */
export function calculateEmi({ principal, annualRate, months }: EmiInput): EmiResult {
  const emi = monthlyEmi(principal, annualRate, months);
  const r = annualRate / 12 / 100;
  const years: AmortizationYear[] = [];
  let balance = principal;
  let totalInterest = 0;
  for (let m = 1; m <= months; m++) {
    const interest = balance * r;
    // The last instalment clears whatever float drift is left.
    const towardsPrincipal = m === months ? balance : emi - interest;
    balance = m === months ? 0 : balance - towardsPrincipal;
    totalInterest += interest;
    const yearIndex = Math.ceil(m / 12);
    let row = years[yearIndex - 1];
    if (!row) {
      row = { year: yearIndex, principal: 0, interest: 0, balance: 0 };
      years.push(row);
    }
    row.principal += towardsPrincipal;
    row.interest += interest;
    row.balance = Math.max(0, balance);
  }
  return { emi, totalInterest, totalPayment: principal + totalInterest, years };
}
