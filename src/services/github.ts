/**
 * Keeping one library on several devices: it's saved as a file in the person's
 * own private GitHub repository, which each device reads, merges and writes.
 */
export const REPO = "juracd-library";
const FILE = "library.json";
/** The Pitchfork list, apart from the library so neither can harm the other. */
export const PICKS_FILE = "pitchfork.json";
const API = "https://api.github.com";

export interface Connection {
  token: string;
  owner: string;
}

/** `kind` "token": the key is wrong or has run out. "offline": worth trying again later. */
export class SyncError extends Error {
  constructor(
    message: string,
    readonly kind: "token" | "repo" | "offline" | "other",
  ) {
    super(message);
  }
}

async function call(token: string, path: string, init: RequestInit & { accept?: string } = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(API + path, {
      ...init,
      // GitHub lets browsers reuse answers for a minute, which would hide the other device's changes.
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, Accept: init.accept ?? "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new SyncError("Couldn't reach GitHub. Your changes are safe here and will sync later.", "offline");
  }
  if (res.status === 401) throw new SyncError("GitHub didn't accept the key. It may have been deleted or run out: make a new one in Settings.", "token");
  return res;
}

const failed = (res: Response) =>
  res.status >= 500 || res.status === 429
    ? new SyncError("GitHub is busy just now. Your changes are safe here and will sync later.", "offline")
    : new SyncError(`GitHub refused (${res.status}). Check the key allows "Contents: Read and write" on ${REPO}.`, "other");

/** Check a key works, and find whose it is. */
export async function connect(token: string): Promise<Connection> {
  const me = await call(token, "/user");
  if (!me.ok) throw failed(me);
  const { login } = (await me.json()) as { login: string };
  const res = await call(token, `/repos/${login}/${REPO}`);
  if (res.status === 404) throw new SyncError(`The key works, but it can't see ${login}/${REPO}. Make that repository, and choose it when making the key.`, "repo");
  if (!res.ok) throw failed(res);
  const repo = (await res.json()) as { private: boolean; permissions?: { push?: boolean } };
  if (!repo.private) throw new SyncError(`${login}/${REPO} is public, so anyone could see your library. Make it private on GitHub, then try again.`, "repo");
  if (repo.permissions && !repo.permissions.push) throw new SyncError(`The key can read ${REPO} but not save to it. It needs "Contents: Read and write".`, "repo");
  return { token, owner: login };
}

const path = (c: Connection, file: string) => `/repos/${c.owner}/${REPO}/contents/${file}`;
const RAW = "application/vnd.github.raw+json";

/** The id git gives a file with these bytes: needed to replace it, and to know if it has changed. */
export async function gitSha(bytes: Uint8Array): Promise<string> {
  const head = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const all = new Uint8Array(head.length + bytes.length);
  all.set(head);
  all.set(bytes, head.length);
  const hash = await crypto.subtle.digest("SHA-1", all);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** The shared library file, or null before the first save. */
export async function readShared(c: Connection, file = FILE): Promise<{ text: string; sha: string } | null> {
  const res = await call(c.token, path(c, file), { accept: RAW });
  if (res.status === 404) {
    // An empty repository says 404 too; one that has gone or is out of the key's reach mustn't look like that.
    await connect(c.token);
    return null;
  }
  if (!res.ok) throw failed(res);
  const bytes = new Uint8Array(await res.arrayBuffer());
  return { text: new TextDecoder().decode(bytes), sha: await gitSha(bytes) };
}

/** Save the shared file. False when another device saved first: read, merge and try again. */
export async function writeShared(c: Connection, text: string, sha: string | null, message: string, file = FILE): Promise<boolean> {
  const res = await call(c.token, path(c, file), {
    method: "PUT",
    body: JSON.stringify({ message, content: toBase64(new TextEncoder().encode(text)), ...(sha ? { sha } : {}) }),
  });
  if (res.status === 409 || res.status === 422) return false;
  if (!res.ok) throw failed(res);
  return true;
}

export async function readSharedPhoto(c: Connection, key: string): Promise<Blob | null> {
  const res = await call(c.token, path(c, `photos/${key}.jpg`), { accept: RAW });
  if (res.status === 404) return null;
  if (!res.ok) throw failed(res);
  return new Blob([await res.arrayBuffer()], { type: "image/jpeg" });
}

export async function writeSharedPhoto(c: Connection, key: string, photo: Blob): Promise<void> {
  const res = await call(c.token, path(c, `photos/${key}.jpg`), {
    method: "PUT",
    body: JSON.stringify({ message: "Add a cover photo", content: toBase64(new Uint8Array(await photo.arrayBuffer())) }),
  });
  // 422: it's there already (photos never change once named).
  if (!res.ok && res.status !== 422) throw failed(res);
}
