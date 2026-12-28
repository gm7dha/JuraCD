/** Lower case, no accents or punctuation, "&" as "and": for comparing names. */
export function plain(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export const words = (s: string): string[] => plain(s).split(" ").filter(Boolean);

/** Edits needed to turn one word into the other, giving up past `most`. Two letters the wrong way round count as one. */
export function editDistance(a: string, b: string, most = 2): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j]!, before[j - 2]! + 1);
    }
    if (Math.min(...row, ...next) > most) return most + 1;
    before = row;
    row = next;
  }
  return row[b.length]!;
}

/** The same word, allowing for a letter or two misread in longer ones. */
export function alike(a: string, b: string): boolean {
  if (a === b) return true;
  const shorter = Math.min(a.length, b.length);
  const most = shorter >= 8 ? 2 : shorter >= 4 ? 1 : 0;
  return most > 0 && editDistance(a, b, most) <= most;
}

/** How a word that's been typed is compared with one in a name. */
export type Fits = (word: string, typed: string) => boolean;
export const starts: Fits = (word, typed) => word.startsWith(typed);

/** Whether what's been typed so far starts this word, allowing for a slip in longer ones. */
export const nearlyStarts: Fits = (word, typed) =>
  word.startsWith(typed) ||
  alike(word, typed) ||
  // A letter missed out or put in moves the rest along one.
  (word.length > typed.length && [-1, 0, 1].some((n) => alike(word.slice(0, typed.length + n), typed)));
