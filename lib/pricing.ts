/** Sell price for a part from its supplier cost and the store's markup. Rounded up to the next .99 when marked up. */
export function partPrice(costCents: number, markupBps: number) {
  if (!markupBps) return costCents;
  const raw = Math.round(costCents * (1 + markupBps / 10000));
  return Math.ceil((raw + 1) / 100) * 100 - 1;
}
/** Automatic repair quote: part sell price + labor (labor defaults to the store's fixed labor but can be overridden per job). */
export function repairQuote(partCents: number, laborCents: number, discountCents = 0) {
  return Math.max(0, partCents + laborCents - discountCents);
}
