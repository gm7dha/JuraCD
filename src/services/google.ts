/**
 * Asking Google's Gemini which album a photo shows, words or no words. Optional
 * and free: it uses the person's own key from Google AI Studio, within Google's
 * free daily allowance.
 */
import { googleRefusal, readGuesses, type Guess } from "../model/guesses";
import { base64 } from "./pictures";

const API = "https://generativelanguage.googleapis.com/v1beta/models";
/** The best free one first; the others have allowances of their own, and are there if it's withdrawn. */
const MODELS = ["gemini-3.8-flash", "gemini-flash-latest", "gemini-3.5-flash-lite"];

const SCHEMA = {
  type: "object",
  properties: {
    albums: {
      type: "array",
      description: "Up to three albums it could be, likeliest first; empty if you have no idea",
      items: {
        type: "object",
        properties: {
          artist: { type: "string", description: "The artist as credited on the album" },
          title: { type: "string", description: "The album's title, without edition wording such as Deluxe or Remastered" },
        },
        required: ["artist", "title"],
      },
    },
  },
  required: ["albums"],
};

const PROBLEMS = {
  key: "Google didn't accept the key in Settings.",
  account: "Google won't let this key be used yet. Open Google AI Studio to see what it needs.",
  limit: "Google's free allowance is used up for now. It starts again each morning.",
  gone: "Google couldn't look at the photo just now.",
  busy: "Google couldn't look at the photo just now.",
};

async function ask(path: string, key: string, body?: unknown): Promise<Response> {
  try {
    return await fetch(`${API}/${path}`, {
      method: body ? "POST" : "GET",
      headers: { "x-goog-api-key": key, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(40_000),
    });
  } catch {
    throw new Error("Couldn't reach Google.");
  }
}

async function refusal(res: Response) {
  const said = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  return googleRefusal(res.status, said?.error?.message);
}

/** Albums the photo might show, likeliest first. Throws a plain-English error when Google couldn't be asked. */
export async function askGoogle(photo: Blob, key: string): Promise<Guess[]> {
  const body = {
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: "image/jpeg", data: await base64(photo) } },
          { text: "This is a photo of a music CD's cover. Which album is it? Go by the artwork as well as any words; many covers have none." },
        ],
      },
    ],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: SCHEMA, thinkingConfig: { thinkingLevel: "LOW" } },
  };
  let why: keyof typeof PROBLEMS = "busy";
  for (const model of MODELS) {
    const res = await ask(`${model}:generateContent`, key, body);
    if (res.ok) {
      const reply = (await res.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
      const parts = reply.candidates?.[0]?.content?.parts ?? [];
      return readGuesses(parts.map((p) => (p.thought ? "" : (p.text ?? ""))).join(""));
    }
    const no = await refusal(res);
    if (no === "key" || no === "account") throw new Error(PROBLEMS[no]);
    // Running out matters more to the person than a model that's been withdrawn.
    if (why !== "limit") why = no;
  }
  throw new Error(PROBLEMS[why]);
}

/** Does Google accept this key? Doesn't use any of the allowance. */
export async function checkGoogleKey(key: string): Promise<void> {
  const res = await ask(MODELS[0]!, key);
  if (res.ok) return;
  const no = await refusal(res);
  if (no === "account") throw new Error(PROBLEMS.account);
  if (no === "key") throw new Error("Google didn't accept that key. Check you copied all of it. A new key can take a minute to start working.");
}
