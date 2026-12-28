/** Suggestions while somebody's typing: the library's own at once, then the music catalogue's. */
import { useEffect, useMemo, useReducer, useState } from "react";

import { askingWords, fromLibrary, together, type Suggestions } from "../model/suggest";
import { words } from "../model/text";
import type { FoundAlbum, FoundArtist } from "../model/types";
import { albumsNear, artistsNear, searchArtists } from "./musicbrainz";
import { useStore } from "./store";

/** Long enough that a word being typed is one question, not five. */
const PAUSE = 350;

/** Everything the catalogue has suggested since the app was opened, so going back a letter is instant. The latest come first. */
const heard: Suggestions = { artists: [], albums: [] };
const asked = new Set<string>();

function hear({ artists = [], albums = [] }: { artists?: FoundArtist[]; albums?: FoundAlbum[] }) {
  heard.artists = [...artists, ...heard.artists].slice(0, 1000);
  heard.albums = [...albums, ...heard.albums].slice(0, 1000);
}

/** Part of a barcode, which there's no guessing at. */
const isBarcode = (typed: string): boolean => /^\d{5,}$/.test(typed.replace(/[\s-]/g, ""));

async function askFor(what: "artists" | "albums", question: string, signal: AbortSignal) {
  const id = `${what} ${question}`;
  if (asked.has(id)) return;
  const words = question.split(" ");
  hear(what === "artists" ? { artists: await artistsNear(words, signal) } : { albums: await albumsNear(words, signal) });
  asked.add(id);
}

/** The artist whose name is exactly this, however little known. */
export const askExactly = async (typed: string): Promise<void> => hear({ artists: await searchArtists(words(typed)) });

export interface Suggesting extends Suggestions {
  /** The catalogue hasn't answered yet. */
  busy: boolean;
  failed: string | null;
  again: () => void;
}

interface Wanted {
  albums?: boolean;
  /** The most artists to list. */
  most?: number;
  /** They've pressed Find, so make sure of the name just as it's typed. */
  exactly?: boolean;
}

export function useSuggestions(typed: string, { albums = false, most, exactly = false }: Wanted): Suggesting {
  const lib = useStore((s) => s.lib);
  const [answers, answered] = useReducer((n: number) => n + 1, 0);
  const [tries, again] = useReducer((n: number) => n + 1, 0);
  const [failure, setFailure] = useState<{ of: string; says: string } | null>(null);
  const [settled, setSettled] = useState("");
  const question = askingWords(typed).join(" ");
  const worth = question.length > 1 && !isBarcode(typed);

  useEffect(() => {
    setFailure(null);
    if (!worth) return;
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      try {
        await askFor("artists", question, stop.signal);
        if (stop.signal.aborted) return;
        answered();
        if (albums) await askFor("albums", question, stop.signal);
        if (stop.signal.aborted) return;
        if (exactly) await askExactly(typed);
        if (stop.signal.aborted) return;
        answered();
        setSettled(question);
      } catch (e) {
        if (!stop.signal.aborted) setFailure({ of: question, says: e instanceof Error ? e.message : "The search didn't work. Please try again." });
      }
    }, PAUSE);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [question, worth, albums, exactly, tries]);

  const found = useMemo(() => (worth ? together(fromLibrary(lib, typed), heard, typed, most) : { artists: [], albums: [] }), [lib, typed, worth, answers, most]);
  const failed = failure?.of === question ? failure.says : null;
  return { ...found, busy: worth && !failed && settled !== question, failed, again };
}
