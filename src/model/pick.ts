/** One of these at random (`at` is 0…1), leaving out ones already had until they've all been; then only the last isn't repeated. */
export function pickOne(ids: string[], had: Set<string>, at: number): string | undefined {
  let left = ids.filter((id) => !had.has(id));
  if (!left.length) {
    const last = [...had].filter((id) => ids.includes(id)).pop();
    for (const id of ids) had.delete(id);
    left = ids.length > 1 ? ids.filter((id) => id !== last) : ids;
  }
  return left[Math.min(left.length - 1, Math.floor(at * left.length))];
}
