/** Is this a price in pounds: nothing yet, or an amount with or without its £? Not "€5" or "a gift". */
export const inPounds = (price: string): boolean => /^\s*(£|[\d.]|$)/.test(price);

/** What the price box holds: the £ is drawn beside it, so it stays put while a number is typed. */
export const amountOf = (price: string): string => price.replace(/^\s*£\s*/, "");

/** What's kept for what was typed: an amount gets its £, anything else is left alone. */
export function priceFrom(typed: string): string {
  const amount = amountOf(typed);
  return amount.trim() && inPounds(amount) ? `£${amount}` : amount;
}
