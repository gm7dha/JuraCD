import type { SortBy } from "../model/library";

export const ALBUM_SORT_NAMES: [SortBy, string][] = [
  ["artist", "Artist A–Z"],
  ["artist-z", "Artist Z–A"],
  ["title", "Album A–Z"],
  ["title-z", "Album Z–A"],
  ["year-new", "Newest release"],
  ["year", "Oldest release"],
  ["added", "Latest added"],
];

/** Choosing the order of a list. */
export function SortBox<T extends string>({ value, names, onChange }: { value: T; names: [T, string][]; onChange: (by: T) => void }) {
  return (
    <label className="sort">
      <span>Sort by</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {names.map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
