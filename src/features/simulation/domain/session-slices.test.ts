import { describe, expect, test } from "vitest";

import { tooSlowWhenInstrumented } from "./mutation-run.fixtures";
import { MAX_SETTLE_TICKS } from "./protocol";
import type { FromEngine, ToEngine } from "./protocol";
import { createEngineSession, SETTLE_TICKS } from "./session";

/** A ring of `count` inverting NANDs; an odd `count` never settles, so every settle uses all its ticks. */
const ring = (count: number) => ({
  inputCount: 1,
  nands: Array.from({ length: count }, (_unused, index) => ({
    a: { kind: "nand", index: (index + count - 1) % count },
    b: { kind: "nand", index: (index + count - 1) % count },
  })),
  outputs: [
    { kind: "nand", index: 0 },
    { kind: "nand", index: count - 1 },
  ],
});

/** A fake clock: each read adds `stepMs`, so a slice ends after a fixed number of reads. */
const tickingClock = (stepMs: number) => {
  let time = 0;
  return () => {
    time += stepMs;
    return time;
  };
};

const script: readonly ToEngine[] = [
  { type: "setInput", index: 0, value: 1 },
  { type: "settle", maxTicks: 2500 },
  { type: "step" },
  { type: "setInput", index: 0, value: 0 },
  { type: "settle", maxTicks: 37 },
  { type: "step" },
];

const runUnsliced = (source: unknown, seed: number): FromEngine[] => {
  const session = createEngineSession();
  return [{ type: "load", seed, source } as const, ...script].map((message) =>
    session.handle(message),
  );
};

const drain = (session: ReturnType<typeof createEngineSession>, sliceMs: number): FromEngine[] => {
  const replies: FromEngine[] = [];
  while (session.pending()) {
    replies.push(...session.work(sliceMs));
  }
  return replies;
};

const runCounted = (source: unknown, seed: number, sliceMs: number) => {
  const session = createEngineSession({ now: tickingClock(1) });
  for (const message of [{ type: "load", seed, source } as const, ...script]) {
    session.submit(message);
  }
  const replies: FromEngine[] = [];
  let slices = 0;
  while (session.pending()) {
    replies.push(...session.work(sliceMs));
    slices += 1;
  }
  return { replies, slices };
};

const runSliced = (source: unknown, seed: number, sliceMs: number): FromEngine[] =>
  runCounted(source, seed, sliceMs).replies;

describe("sliced work", () => {
  test.skipIf(tooSlowWhenInstrumented)("a short slice needs many work calls", () => {
    const session = createEngineSession({ now: tickingClock(1) });
    session.submit({ type: "load", seed: 1, source: ring(4001) });
    session.submit({ type: "settle", maxTicks: 2500 });
    let calls = 0;
    while (session.pending()) {
      session.work(1);
      calls += 1;
    }
    expect(calls).toBeGreaterThan(10);
  });

  test.each([1, 2, 5, 40])("slices of %d clock reads give the replies of an unsliced run", (ms) => {
    const source = ring(5);
    expect(runSliced(source, 3, ms)).toEqual(runUnsliced(source, 3));
  });

  test.skipIf(tooSlowWhenInstrumented)(
    "a large unstable circuit is cut into many slices and still ends equal",
    () => {
      const source = ring(1001);
      const { replies, slices } = runCounted(source, 9, 3);
      expect(slices).toBeGreaterThan(10);
      expect(replies).toEqual(runUnsliced(source, 9));
    },
  );

  test.skipIf(tooSlowWhenInstrumented)(
    "a circuit over the old 50M work budget loads and settles",
    () => {
      const nands = Math.floor(50_000_000 / SETTLE_TICKS) + 1;
      const session = createEngineSession();
      session.submit({ type: "load", seed: 1, source: ring(nands) });
      expect(session.work(Number.POSITIVE_INFINITY)).toHaveLength(1);
      expect(MAX_SETTLE_TICKS * nands).toBeGreaterThan(50_000_000);
    },
    60_000,
  );
});

const submitAll = (
  session: ReturnType<typeof createEngineSession>,
  messages: readonly unknown[],
) => {
  for (const message of messages) {
    session.submit(message);
  }
};

describe("sliced work and the queue", () => {
  test.skipIf(tooSlowWhenInstrumented)(
    "one slice stops at the first check point past its deadline",
    () => {
      const session = createEngineSession({ now: tickingClock(10) });
      session.submit({ type: "load", seed: 1, source: ring(1001) });
      session.submit({ type: "settle", maxTicks: MAX_SETTLE_TICKS });
      expect(session.work(5)).toEqual([]);
      expect(session.pending()).toBe(true);
    },
  );

  test("replies keep message order, including a bad message queued behind work", () => {
    const session = createEngineSession({ now: tickingClock(1) });
    submitAll(session, [
      { type: "load", seed: 1, source: ring(5) },
      { type: "settle", maxTicks: 3000 },
      { type: "nope" },
      { type: "settle", maxTicks: 1 },
    ]);
    const replies = drain(session, 1);
    expect(replies.map((reply) => reply.type)).toEqual(["state", "state", "error", "state"]);
    expect(replies.map((reply) => (reply.type === "state" ? reply.tick : -1))).toEqual([
      SETTLE_TICKS,
      SETTLE_TICKS + 3000,
      -1,
      SETTLE_TICKS + 3001,
    ]);
  });
});

describe("run control in the queue", () => {
  test("pause drops queued clock steps and the next work call replies to it", () => {
    const session = createEngineSession({ now: tickingClock(1) });
    submitAll(session, [{ type: "load", seed: 1, source: ring(5) }, { type: "play" }]);
    session.work(Number.POSITIVE_INFINITY);
    session.advance(1000);
    expect(session.pending()).toBe(true);
    session.submit({ type: "pause" });
    const replies = session.work(Number.POSITIVE_INFINITY);
    expect(replies).toHaveLength(1);
    expect(replies[0]).toMatchObject({ type: "state", running: false });
    expect(session.pending()).toBe(false);
  });

  test("advance queues nothing while earlier work is queued", () => {
    const session = createEngineSession({ now: tickingClock(1) });
    submitAll(session, [{ type: "load", seed: 1, source: ring(5) }, { type: "play" }]);
    session.work(Number.POSITIVE_INFINITY);
    session.submit({ type: "settle", maxTicks: 5000 });
    session.advance(1000);
    const replies = session.work(Number.POSITIVE_INFINITY);
    expect(replies).toHaveLength(1);
  });
});
