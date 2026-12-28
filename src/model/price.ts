/** Is this a price in pounds: nothing yet, or an amount with or without its £? Not "€5" or "a gift". */
export const inPounds = (price: string): boolean => /^\s*(£|[\d.]|$)/.test(price);

/** What the price box holds: the £ is drawn beside it, so it stays put while a number is typed. */
export const amountOf = (price: string): string => price.replace(/^\s*£\s*/, "");

/** A price in pounds as a number: "£3", "£3.50", "£1,200", "50p". Undefined for anything else. */
export function poundsIn(price: string): number | undefined {
  const m = /^(\d[\d,]*(?:\.\d+)?|\.\d+)\s*(p)?$/i.exec(amountOf(price).trim());
  if (!m) return undefined;
  // "3,50" means 3.50; "1,200" means 1200.
  const n = Number(m[1]!.replace(/,(\d\d)$/, ".$1").replace(/,/g, ""));
  return Number.isFinite(n) ? (m[2] ? n / 100 : n) : undefined;
}

/** What's kept for what was typed: an amount gets its £, anything else is left alone. */
export function priceFrom(typed: string): string {
  const amount = amountOf(typed);
  return amount.trim() && inPounds(amount) ? `£${amount}` : amount;
}
