/** Reading what Wikidata and Wikimedia Commons answer about artists' photos. */

export interface CommonsPhoto {
  /** Its file name on Commons, without "File:". */
  file: string;
  /** A copy of a size to show. */
  url: string;
}

interface Claim {
  rank?: string;
  mainsnak?: { datavalue?: { value?: unknown } };
}

/** The values Wikidata gives for one property, its preferred ones first and withdrawn ones left out. */
export function claimValues(answer: unknown, property: string): string[] {
  const claims = (answer as { claims?: Record<string, Claim[]> } | null)?.claims?.[property] ?? [];
  const best = (c: Claim) => (c.rank === "preferred" ? 0 : 1);
  return claims
    .filter((c) => c.rank !== "deprecated")
    .sort((a, b) => best(a) - best(b))
    .map((c) => c.mainsnak?.datavalue?.value)
    .filter((v): v is string => typeof v === "string" && !!v);
}

interface Page {
  title?: string;
  index?: number;
  imageinfo?: { thumburl?: string; url?: string; mime?: string }[];
}

/** The photos in a Commons answer, in its order. Drawings, sound, video and documents are left out. */
export function readPhotos(answer: unknown): CommonsPhoto[] {
  const pages = Object.values((answer as { query?: { pages?: Record<string, Page> } } | null)?.query?.pages ?? {});
  return pages
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .flatMap((p) => {
      const info = p.imageinfo?.[0];
      const url = info?.thumburl ?? info?.url;
      return p.title && url && /^image\/(jpeg|png|webp)$/.test(info?.mime ?? "") ? [{ file: p.title.replace(/^File:/, ""), url }] : [];
    });
}
