/** Half clock cycles that one instruction may take before the step counts as stalled. */
export const MAX_STEP_HALF_CYCLES = 8;

/** Half clock cycles that one run may take before it stops without a breakpoint. */
export const MAX_RUN_HALF_CYCLES = 100_000;

export type StopReason = "step" | "breakpoint" | "pause" | "stalled" | "limit";

export interface Stop {
  readonly reason: StopReason;
  /** The program counter value where the run stopped. */
  readonly pc: number | undefined;
}

export type RunState =
  | { readonly mode: "paused"; readonly stop: Stop | undefined }
  | {
      readonly mode: "stepping" | "running";
      readonly lastPc: number;
      readonly halfCycles: number;
    };

export interface Transition {
  readonly state: RunState;
  /** True when the caller must send one more clock step. */
  readonly send: boolean;
}

export const IDLE: RunState = { mode: "paused", stop: undefined };

const stopped = (reason: StopReason, pc: number | undefined): Transition => ({
  state: { mode: "paused", stop: { reason, pc } },
  send: false,
});

/** Starts a step or a run at the current program counter. It does nothing without a counter. */
export const start = (kind: "step" | "run", pc?: number): Transition =>
  pc === undefined
    ? { state: IDLE, send: false }
    : {
        state: { mode: kind === "step" ? "stepping" : "running", lastPc: pc, halfCycles: 0 },
        send: true,
      };

export const pause = (state: RunState, pc: number | undefined): Transition =>
  state.mode === "paused" ? { state, send: false } : stopped("pause", pc);

const next = (
  state: RunState & { readonly mode: "stepping" | "running" },
  pc: number,
): Transition => {
  const halfCycles = state.halfCycles + 1;
  const stalled = state.mode === "stepping";
  if (halfCycles >= (stalled ? MAX_STEP_HALF_CYCLES : MAX_RUN_HALF_CYCLES)) {
    return stopped(stalled ? "stalled" : "limit", pc);
  }
  return { state: { mode: state.mode, lastPc: pc, halfCycles }, send: true };
};

/**
 * Takes one engine reply. A step ends when the program counter changes. A run ends when the
 * counter changes to a breakpoint address. Both end at a cycle limit.
 */
export const reply = (
  state: RunState,
  pc: number | undefined,
  breakpoints: readonly number[],
): Transition => {
  if (state.mode === "paused") {
    return { state, send: false };
  }
  if (pc === undefined) {
    return stopped("stalled", pc);
  }
  if (pc !== state.lastPc) {
    if (state.mode === "stepping") {
      return stopped("step", pc);
    }
    if (breakpoints.includes(pc)) {
      return stopped("breakpoint", pc);
    }
  }
  return next(state, pc);
};
