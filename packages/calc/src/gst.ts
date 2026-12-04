/** `add`: the amount is the net (pre-tax) price. `remove`: the amount already includes GST. */
export type GstMode = 'add' | 'remove';

export type GstResult = {
  net: number;
  gst: number;
  cgst: number;
  sgst: number;
  gross: number;
};

export const GST_RATES = [0.25, 3, 5, 12, 18, 28] as const;
export const MAX_GST_RATE = 100;

/** CGST and SGST are equal halves of the GST (intra-state supply). */
export function calculateGst(amount: number, ratePercent: number, mode: GstMode): GstResult {
  let net: number;
  let gross: number;
  if (mode === 'add') {
    net = amount;
    gross = amount + (amount * ratePercent) / 100;
  } else {
    gross = amount;
    net = (amount * 100) / (100 + ratePercent);
  }
  const gst = gross - net;
  return { net, gst, cgst: gst / 2, sgst: gst / 2, gross };
}
