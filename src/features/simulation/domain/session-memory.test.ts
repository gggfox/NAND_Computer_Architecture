import { describe, expect, test } from "vitest";

import { bitInputs, memorySource, wordOf } from "./memory.fixtures";
import { tooSlowWhenInstrumented } from "./mutation-run.fixtures";
import type { FromEngine, ToEngine } from "./protocol";
import { createEngineSession } from "./session";

const WORD_BITS = 8;
const ADDRESS_BITS = 2;
const WRITE_INPUT = ADDRESS_BITS + WORD_BITS;
/** An odd ring never settles, so every settle uses all its ticks and the slices run out. */
const RING = 301;

const ring = Array.from({ length: RING }, (_unused, index) => ({
  a: { kind: "nand" as const, index: (index + RING - 1) % RING },
  b: { kind: "nand" as const, index: (index + RING - 1) % RING },
}));

const source = memorySource({
  kind: "ram",
  wordWidth: WORD_BITS,
  size: 4,
  addressBits: ADDRESS_BITS,
  extraNands: ring,
});

const setBits = (first: number, count: number, value: number): readonly ToEngine[] =>
  bitInputs(first, count, value).map(({ index, value: bit }) => ({
    type: "setInput",
    index,
    value: bit,
  }));

const writeAt = (address: number, value: number): readonly ToEngine[] => [
  ...setBits(0, ADDRESS_BITS, address),
  ...setBits(ADDRESS_BITS, WORD_BITS, value),
  { type: "setInput", index: WRITE_INPUT, value: 1 },
  { type: "step" },
  { type: "step" },
  { type: "setInput", index: WRITE_INPUT, value: 0 },
];

const readAt = (address: number): readonly ToEngine[] => [
  ...setBits(0, ADDRESS_BITS, address),
  { type: "settle", maxTicks: 40 },
];

const segments: readonly (readonly ToEngine[])[] = [
  writeAt(1, 0xa5),
  writeAt(3, 0x3c),
  readAt(1),
  readAt(0),
  readAt(3),
  writeAt(1, 0x00),
  readAt(1),
];
const script: readonly ToEngine[] = segments.flat();

/** The index of the reply to the last message of segment `segment`; reply 0 answers the load. */
const lastReplyOf = (segment: number): number =>
  segments.slice(0, segment + 1).reduce((sum, item) => sum + item.length, 0);

const tickingClock = (stepMs: number) => {
  let time = 0;
  return () => {
    time += stepMs;
    return time;
  };
};

const runUnsliced = (): FromEngine[] => {
  const session = createEngineSession();
  return [{ type: "load", seed: 4, source } as const, ...script].map((message) =>
    session.handle(message),
  );
};

const runSliced = (sliceMs: number): FromEngine[] => {
  const session = createEngineSession({ now: tickingClock(1) });
  for (const message of [{ type: "load", seed: 4, source } as const, ...script]) {
    session.submit(message);
  }
  const replies: FromEngine[] = [];
  while (session.pending()) {
    replies.push(...session.work(sliceMs));
  }
  return replies;
};

const wordIn = (reply: FromEngine | undefined): number =>
  reply?.type === "state" ? wordOf(reply.outputs) : -1;

describe.skipIf(tooSlowWhenInstrumented)("memory in a session", () => {
  test("a word written by one message is read back by later ones", () => {
    const replies = runUnsliced();
    const read = (segment: number): number => wordIn(replies[lastReplyOf(segment)]);
    expect([read(2), read(3), read(4), read(6)]).toEqual([0xa5, 0, 0x3c, 0]);
  });

  test.each([1, 3, 9, 40])(
    "slices of %d clock reads give the replies of an unsliced run",
    (sliceMs) => {
      expect(runSliced(sliceMs)).toEqual(runUnsliced());
    },
  );

  test("a short slice splits the run into many work calls", () => {
    const session = createEngineSession({ now: tickingClock(1) });
    for (const message of [{ type: "load", seed: 4, source } as const, ...script]) {
      session.submit(message);
    }
    let calls = 0;
    while (session.pending()) {
      session.work(1);
      calls += 1;
    }
    expect(calls).toBeGreaterThan(script.length);
  });
});
