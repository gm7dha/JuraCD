/**
 * Asking Claude which album a photo shows. Optional: used only when the person
 * has put their own Anthropic API key in Settings.
 */
import Anthropic from "@anthropic-ai/sdk";

export interface ClaudeAnswer {
  artist: string;
  title: string;
}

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

async function base64(blob: Blob): Promise<string> {
  const url = await new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
  return url.slice(url.indexOf(",") + 1);
}

/** Null when Claude doesn't recognise it. Throws a plain-English error when it couldn't be asked. */
export async function askClaude(photo: Blob, apiKey: string): Promise<ClaudeAnswer | null> {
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
    if (e instanceof Anthropic.AuthenticationError) throw new Error("Claude didn't accept the API key in Settings.");
    if (e instanceof Anthropic.RateLimitError) throw new Error("Claude is busy just now.");
    if (e instanceof Anthropic.APIConnectionError) throw new Error("Couldn't reach Claude.");
    if (e instanceof Anthropic.APIError) throw new Error("Claude couldn't look at the photo. Check there's credit on your Anthropic account.");
    throw e;
  }
}
