import { useEffect, useState } from "react";

import { toggleBreakpoint } from "../domain/breakpoints";
import { IDLE, pause, reply, start } from "../domain/run-control";
import type { RunState, Transition } from "../domain/run-control";

export interface RunControlInput {
  readonly pc: number | undefined;
  /** Changes with each engine reply; each change is one clock step done. */
  readonly stamp: unknown;
  /** Sends one clock step to the engine. */
  readonly step: () => void;
  /** Stops the free-running clock, so the debugger owns the clock. */
  readonly pauseClock: () => void;
}

export interface RunControl {
  readonly state: RunState;
  readonly breakpoints: readonly number[];
  readonly handleStep: () => void;
  readonly handleRun: () => void;
  readonly handlePause: () => void;
  readonly handleToggle: (address: number) => void;
}

export function useRunControl({ pc, stamp, step, pauseClock }: RunControlInput): RunControl {
  const [state, setState] = useState<RunState>(IDLE);
  const [breakpoints, setBreakpoints] = useState<readonly number[]>([]);
  const apply = (transition: Transition): void => {
    setState(transition.state);
    if (transition.send) {
      step();
    }
  };
  const begin = (kind: "step" | "run"): void => {
    pauseClock();
    apply(start(kind, pc));
  };
  useEffect(() => {
    if (state.mode !== "paused") {
      apply(reply(state, pc, breakpoints));
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- one reaction for each engine reply; `stamp` marks the reply
  }, [stamp]);
  return {
    state,
    breakpoints,
    handleStep: () => {
      begin("step");
    },
    handleRun: () => {
      begin("run");
    },
    handlePause: () => {
      apply(pause(state, pc));
    },
    handleToggle: (address) => {
      setBreakpoints(toggleBreakpoint(breakpoints, address));
    },
  };
}
