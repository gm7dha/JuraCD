/** What a picture-recognising service answers, and making sense of it when it can't. */
export interface Guess {
  artist: string;
  title: string;
}

const MOST = 3;

/** The albums named in an answer, likeliest first. Anything unreadable is no answer. */
export function readGuesses(answer: string): Guess[] {
  let read: unknown;
  try {
    read = JSON.parse(answer);
  } catch {
    return [];
  }
  const list = (read as { albums?: unknown } | null)?.albums;
  if (!Array.isArray(list)) return [];
  const text = (x: unknown) => (typeof x === "string" ? x.trim() : "");
  const guesses = list.map((x: { artist?: unknown; title?: unknown } | null) => ({ artist: text(x?.artist), title: text(x?.title) })).filter((g) => g.title);
  return [...new Map(guesses.map((g) => [`${g.artist}\n${g.title}`.toLowerCase(), g])).values()].slice(0, MOST);
}

/** Why Google said no: the key is wrong, the account needs sorting out, today's free photos are used up, or something else that may pass. */
export function googleRefusal(status: number, message = ""): "key" | "account" | "limit" | "gone" | "busy" {
  if (status === 401 || (status === 400 && /api key/i.test(message))) return "key";
  if (status === 403) return "account";
  if (status === 429) return "limit";
  if (status === 404) return "gone";
  return "busy";
}

/** Everything that can stop Google answering, whether it said no or was never heard from. */
export type NoAnswer = ReturnType<typeof googleRefusal> | "slow" | "offline" | "dropped";

/** Of the reasons several of Google's models gave, the one worth telling the person. */
export function whyNoAnswer(whys: NoAnswer[]): NoAnswer {
  const real = whys.filter((w) => w !== "gone");
  if (!real.length) return "gone";
  // The allowance only explains it if every one of them has run out.
  if (real.every((w) => w === "limit")) return "limit";
  return (["key", "account", "offline", "slow", "dropped", "busy"] as const).find((w) => real.includes(w)) ?? "busy";
}
