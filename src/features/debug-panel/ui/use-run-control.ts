import { useCallback, useEffect, useRef, useState } from "react";

import { toggleBreakpoint } from "../domain/breakpoints";
import { IDLE, pause, reply, start } from "../domain/run-control";
import type { RunState, Transition } from "../domain/run-control";

export interface RunControlInput {
  /** Reads the program counter now; undefined when no chip carries the probe. */
  readonly readPc: () => number | undefined;
  /** Calls `listener` after each engine reply; returns a function that stops the calls. */
  readonly subscribe: (listener: () => void) => () => void;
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

function useBreakpoints() {
  const [breakpoints, setBreakpoints] = useState<readonly number[]>([]);
  const marked = useRef<readonly number[]>([]);
  const handleToggle = (address: number): void => {
    marked.current = toggleBreakpoint(marked.current, address);
    setBreakpoints(marked.current);
  };
  return { breakpoints, marked, handleToggle };
}

export function useRunControl({
  readPc,
  subscribe,
  step,
  pauseClock,
}: RunControlInput): RunControl {
  const [state, setState] = useState<RunState>(IDLE);
  const { breakpoints, marked, handleToggle } = useBreakpoints();
  const current = useRef<RunState>(IDLE);
  const apply = useCallback(
    (transition: Transition): void => {
      current.current = transition.state;
      setState(transition.state);
      if (transition.send) {
        step();
      }
    },
    [step],
  );
  useEffect(
    () =>
      subscribe(() => {
        if (current.current.mode !== "paused") {
          apply(reply(current.current, readPc(), marked.current));
        }
      }),
    [subscribe, readPc, apply, marked],
  );
  const begin = (kind: "step" | "run"): void => {
    pauseClock();
    apply(start(kind, readPc()));
  };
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
      apply(pause(current.current, readPc()));
    },
    handleToggle,
  };
}
