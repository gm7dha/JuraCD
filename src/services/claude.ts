/**
 * Asking Claude which album a photo shows. Optional: used only when the person
 * has put their own Anthropic API key in Settings.
 */
import Anthropic from "@anthropic-ai/sdk";

import type { Guess } from "../model/guesses";
import { readTips, type Tip } from "../model/pitchfork";
import { LIST_ASKED } from "./google";
import { base64 } from "./pictures";

const SCHEMA = {
  type: "object",
  properties: {
    recognised: { type: "boolean", description: "Whether this is a music album you can name" },
    artist: { type: "string", description: "The artist as credited on the album; empty if not recognised" },
    title: { type: "string", description: "The album's title, without edition wording such as Deluxe or Remastered; empty if not recognised" },
  },
  required: ["recognised", "artist", "title"],
  additionalProperties: false,
} as const;

const LIST_SCHEMA = {
  type: "object",
  properties: {
    albums: {
      type: "array",
      items: {
        type: "object",
        properties: {
          artist: { type: "string", description: "The artist as written" },
          title: { type: "string", description: "The album's or EP's title as written" },
          genre: { type: "string", description: "The genre heading it's listed under, or the genre it's said to be; empty if neither" },
        },
        required: ["artist", "title", "genre"],
        additionalProperties: false,
      },
    },
  },
  required: ["albums"],
  additionalProperties: false,
} as const;

function sorry(e: unknown): unknown {
  if (e instanceof Anthropic.AuthenticationError) return new Error("Claude didn't accept the API key in Settings.");
  if (e instanceof Anthropic.RateLimitError) return new Error("Claude is busy just now.");
  if (e instanceof Anthropic.APIConnectionError) return new Error("Couldn't reach Claude.");
  if (e instanceof Anthropic.APIError) return new Error("Claude couldn't look at it. Check there's credit on your Anthropic account.");
  return e;
}

/** The albums recommended in an email's words, or in screenshots of one. */
export async function readAlbumsWithClaude(from: string | Blob[], apiKey: string): Promise<Tip[]> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, timeout: 90_000, maxRetries: 1 });
  const pictures = typeof from === "string" ? [] : await Promise.all(from.map(base64));
  try {
    const reply = await client.beta.messages.create({
      model: "claude-opus-5-6",
      max_tokens: 16_000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: LIST_SCHEMA } },
      messages: [
        {
          role: "user",
          content: [
            ...pictures.map((data) => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data } })),
            ...(typeof from === "string" ? [{ type: "text" as const, text: from }] : []),
            { type: "text", text: LIST_ASKED },
          ],
        },
      ],
    });
    return reply.stop_reason === "end_turn" ? readTips(reply.content.map((b) => (b.type === "text" ? b.text : "")).join("")) : [];
  } catch (e) {
    throw sorry(e);
  }
}

/** Null when Claude doesn't recognise it. Throws a plain-English error when it couldn't be asked. */
export async function askClaude(photo: Blob, apiKey: string): Promise<Guess | null> {
  // The key is the person's own, typed on their own device and sent only to Anthropic.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, timeout: 45_000, maxRetries: 1 });
  try {
    const reply = await client.beta.messages.create({
      model: "claude-opus-5-6",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: await base64(photo) } },
            { type: "text", text: "This is a photo of a music CD's cover. Which album is it?" },
          ],
        },
      ],
    });
    if (reply.stop_reason !== "end_turn") return null;
    const text = reply.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const answer = JSON.parse(text) as { recognised?: boolean; artist?: string; title?: string };
    return answer.recognised && answer.title ? { artist: answer.artist ?? "", title: answer.title } : null;
  } catch (e) {
    if (e instanceof SyntaxError) return null;
    throw sorry(e);
  }
}
