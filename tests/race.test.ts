import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { firstAnswer } from "../src/model/race";

const after = <T>(ms: number, answer: T) => () => new Promise<T>((ok) => setTimeout(() => ok(answer), ms));
const failing = (ms: number, why: string) => () => new Promise<string>((_, no) => setTimeout(() => no(why), ms));
const rules = { patience: 8, good: (a: string) => a !== "", hopeless: (w: unknown) => w === "key" };

describe("asking several places", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const run = async (places: Parameters<typeof firstAnswer<string>>[0], ms: number) => {
    const end = firstAnswer(places, rules).then(
      (answer) => ({ answer }),
      (failed) => ({ failed }),
    );
    await vi.advanceTimersByTimeAsync(ms);
    return Promise.race([end, Promise.resolve("still waiting")]);
  };

  it("only asks the first when it's quick", async () => {
    const second = vi.fn(after(1, "b"));
    expect(await run([after(5, "a"), second], 50)).toEqual({ answer: "a" });
    expect(second).not.toHaveBeenCalled();
  });
  it("doesn't wait for a slow one", async () => {
    expect(await run([after(60, "a"), after(3, "b")], 11)).toEqual({ answer: "b" });
  });
  it("still takes the slow one's answer if it comes first", async () => {
    expect(await run([after(10, "a"), after(30, "b")], 11)).toEqual({ answer: "a" });
  });
  it("tells the others to stop", async () => {
    let stopped = false;
    const slow = (stop: AbortSignal) => {
      stop.addEventListener("abort", () => (stopped = true));
      return new Promise<string>(() => {});
    };
    await run([slow, after(1, "b")], 10);
    expect(stopped).toBe(true);
  });
  it("moves on at once from a failure, and says what went wrong when all fail", async () => {
    expect(await run([failing(1, "x"), after(1, "b")], 3)).toEqual({ answer: "b" });
    expect(await run([failing(1, "x"), failing(1, "y")], 3)).toEqual({ failed: ["x", "y"] });
    expect(await run([failing(1, "key"), after(1, "b")], 3)).toEqual({ failed: ["key"] });
  });
  it("uses an answer of don't know only when no one already asked knows better", async () => {
    const third = vi.fn(after(1, "c"));
    expect(await run([after(1, ""), third], 20)).toEqual({ answer: "" });
    expect(await run([after(20, "a"), after(1, ""), third], 30)).toEqual({ answer: "a" });
    expect(third).not.toHaveBeenCalled();
  });
});
