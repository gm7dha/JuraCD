/** Asking several places the same thing, without waiting on a slow one. */

/**
 * The first good answer. Each place is asked once the one before has failed or
 * has had `patience` milliseconds, and slow ones carry on in the running. An
 * answer that isn't `good` is only used when nobody has a better one. When all
 * fail, throws the list of what went wrong. `hopeless` failures stop everything.
 */
export function firstAnswer<T>(
  places: ((stop: AbortSignal) => Promise<T>)[],
  { patience, good, hopeless }: { patience: number; good: (answer: T) => boolean; hopeless: (why: unknown) => boolean },
): Promise<T> {
  return new Promise((ok, no) => {
    const stop = new AbortController();
    const failed: unknown[] = [];
    let poor: { answer: T } | undefined;
    let next = 0;
    let running = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let over = false;
    const finish = (say: () => void) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      say();
      stop.abort();
    };
    const more = () => {
      clearTimeout(timer);
      if (over) return;
      const place = places[next++];
      if (!place) {
        if (!running) finish(() => (poor ? ok(poor.answer) : no(failed)));
        return;
      }
      running++;
      timer = setTimeout(more, patience);
      place(stop.signal).then(
        (answer) => {
          running--;
          if (good(answer)) return finish(() => ok(answer));
          poor ??= { answer };
          // It answered, so nobody new need be asked; those already asked may know better.
          next = places.length;
          more();
        },
        (why) => {
          running--;
          if (hopeless(why)) return finish(() => no([why]));
          failed.push(why);
          more();
        },
      );
    };
    more();
  });
}
