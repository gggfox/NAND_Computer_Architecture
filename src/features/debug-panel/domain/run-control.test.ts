import { describe, expect, test } from "vitest";

import {
  IDLE,
  MAX_RUN_HALF_CYCLES,
  MAX_STEP_HALF_CYCLES,
  pause,
  reply,
  start,
} from "./run-control";
import type { RunState } from "./run-control";

const NONE: readonly number[] = [];

const started = (kind: "step" | "run", pc: number): RunState => start(kind, pc).state;

describe("run control", () => {
  test("a step sends one clock step and stops when the counter changes", () => {
    const begun = start("step", 0);
    expect(begun.send).toBe(true);
    expect(reply(begun.state, 0, NONE).send).toBe(true);
    const done = reply(begun.state, 1, NONE);
    expect(done).toEqual({
      state: { mode: "paused", stop: { reason: "step", pc: 1 } },
      send: false,
    });
  });

  test("a step stalls when the counter never changes", () => {
    let state = started("step", 5);
    let last = reply(state, 5, NONE);
    for (let half = 1; half < MAX_STEP_HALF_CYCLES; half += 1) {
      ({ state } = last);
      last = reply(state, 5, NONE);
    }
    expect(last.state).toEqual({ mode: "paused", stop: { reason: "stalled", pc: 5 } });
  });
});

describe("run control: run", () => {
  test("a run goes on past an address that is not a breakpoint", () => {
    const next = reply(started("run", 0), 1, [4]);
    expect(next.send).toBe(true);
    expect(next.state.mode).toBe("running");
  });

  test("a run stops when the counter reaches a breakpoint", () => {
    const next = reply(started("run", 0), 4, [4]);
    expect(next).toEqual({
      state: { mode: "paused", stop: { reason: "breakpoint", pc: 4 } },
      send: false,
    });
  });

  test("a run that starts on a breakpoint moves off it first", () => {
    const first = reply(started("run", 4), 4, [4]);
    expect(first.send).toBe(true);
  });

  test("a run stops at the cycle limit", () => {
    const state: RunState = { mode: "running", lastPc: 2, halfCycles: MAX_RUN_HALF_CYCLES - 1 };
    expect(reply(state, 2, NONE).state).toEqual({
      mode: "paused",
      stop: { reason: "limit", pc: 2 },
    });
  });

  test("pause stops a run and records the address", () => {
    expect(pause(started("run", 0), 3).state).toEqual({
      mode: "paused",
      stop: { reason: "pause", pc: 3 },
    });
  });

  test("pause and reply do nothing while paused, and start does nothing without a counter", () => {
    expect(pause(IDLE, 0).send).toBe(false);
    expect(reply(IDLE, 0, NONE).state).toBe(IDLE);
    expect(start("run").state).toBe(IDLE);
  });
});
