import { DEFAULT_STEPS_PER_SECOND, stepsDue } from "./clock";

/** Run state that outlives a reload, so a reload while playing keeps playing at the same speed. */
export interface RunClock {
  readonly running: () => boolean;
  readonly setRunning: (running: boolean) => void;
  readonly setSpeed: (stepsPerSecond: number) => void;
  readonly resetCarry: () => void;
  /** Whole steps due after `elapsedMs`; always 0 while paused. */
  readonly due: (elapsedMs: number) => number;
}

export const createRunClock = (): RunClock => {
  let running = false;
  let stepsPerSecond = DEFAULT_STEPS_PER_SECOND;
  let carrySteps = 0;
  return {
    running: () => running,
    setRunning: (next) => {
      running = next;
    },
    setSpeed: (next) => {
      stepsPerSecond = next;
    },
    resetCarry: () => {
      carrySteps = 0;
    },
    due: (elapsedMs) => {
      if (!running) {
        return 0;
      }
      const due = stepsDue(carrySteps, elapsedMs, stepsPerSecond);
      ({ carrySteps } = due);
      return due.steps;
    },
  };
};
