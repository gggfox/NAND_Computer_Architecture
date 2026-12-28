import { createEngine } from "./engine";
import type { Engine } from "./engine";
import { compileNetlist } from "./netlist";
import type { Netlist } from "./netlist";
import { ToEngineSchema } from "./protocol";
import type { FromEngine, ToEngine } from "./protocol";
import { createRunClock } from "./run-clock";
import type { RunClock } from "./run-clock";
import { createTaskQueue, finished } from "./task-queue";
import type { TaskBody } from "./task-queue";

/** Tick budget for the settle that follows every `load`, `setInput` and clock step. */
export const SETTLE_TICKS = 1000;

/** Gate evaluations between two clock reads inside one settle; about 1 ms of work. */
const CHECK_WORK = 250_000;

const BAD_MESSAGE: FromEngine = { type: "error", error: { type: "BadMessage" } };

export interface SessionOptions {
  /** Milliseconds from any fixed origin; the worker passes `performance.now`. */
  readonly now?: () => number;
}

export interface EngineSession {
  /** Validates one untrusted message and queues it. Replies come from `work`, in message order. */
  readonly submit: (raw: unknown) => void;
  /**
   * Queues the clock steps due after `elapsedMs` of wall-clock time (supplied by the worker).
   * Queues nothing when not running, not loaded, no step is due, or earlier work is still queued.
   */
  readonly advance: (elapsedMs: number) => void;
  /**
   * Runs queued work until it is done or `sliceMs` has passed, and returns the replies finished
   * in this call. A task stops at the next check point after the deadline, so one call overruns
   * `sliceMs` by at most about `CHECK_WORK` gate evaluations.
   */
  readonly work: (sliceMs: number) => readonly FromEngine[];
  readonly pending: () => boolean;
  /** Queues one message and runs all queued work; returns the last reply. For tests and callers that do not slice. */
  readonly handle: (raw: unknown) => FromEngine;
}

/** One loaded netlist: its engine plus the clock level and last settle result. */
interface LoadedNetlist {
  readonly setInput: (index: number, value: 0 | 1) => Generator<undefined>;
  readonly settle: (maxTicks: number) => Generator<undefined>;
  /** One step is half a clock cycle: toggle the clock, then settle. */
  readonly runSteps: (count: number) => Generator<undefined>;
  readonly snapshot: (running: boolean) => FromEngine;
  readonly inputCount: number;
}

type LoadMessage = Extract<ToEngine, { type: "load" }>;
type ControlMessage = Exclude<ToEngine, LoadMessage>;

/** A fresh engine starts with the clock low. */
const loadNetlist = (
  engine: Engine,
  { inputCount, nandCount }: Netlist,
  outputCount: number,
): LoadedNetlist => {
  let clock: 0 | 1 = 0;
  let stable = true;
  const ticksPerCheck = Math.max(1, Math.floor(CHECK_WORK / Math.max(1, nandCount)));
  function* settle(maxTicks: number): Generator<undefined> {
    let left = maxTicks;
    while (left > 0) {
      const result = engine.runUntilStable(Math.min(ticksPerCheck, left));
      ({ stable } = result);
      left -= result.ticks;
      if (result.stable) {
        return;
      }
      if (left > 0) {
        yield;
      }
    }
  }
  return {
    setInput: function* setInput(index, value) {
      engine.setInput(index, value);
      yield* settle(SETTLE_TICKS);
    },
    settle,
    runSteps: function* runSteps(count) {
      for (let step = 0; step < count; step += 1) {
        clock = clock === 0 ? 1 : 0;
        engine.setClock(clock);
        yield* settle(SETTLE_TICKS);
        yield;
      }
    },
    inputCount,
    snapshot: (running) => ({
      type: "state",
      tick: engine.tickCount,
      stable,
      outputs: Array.from({ length: outputCount }, (_unused, index) => engine.readOutput(index)),
      clock,
      running,
    }),
  };
};

/** Applies a non-`load` message to a loaded netlist. */
function* control(
  loaded: LoadedNetlist,
  run: RunClock,
  message: ControlMessage,
): Generator<undefined> {
  switch (message.type) {
    case "setInput": {
      yield* loaded.setInput(message.index, message.value);
      return;
    }
    case "settle": {
      yield* loaded.settle(message.maxTicks);
      return;
    }
    case "step": {
      yield* loaded.runSteps(1);
      return;
    }
    case "setSpeed": {
      run.setSpeed(message.stepsPerSecond);
      return;
    }
    case "play":
    case "pause": {
      run.setRunning(message.type === "play");
    }
  }
}

interface SessionTasks {
  readonly apply: (message: ToEngine) => TaskBody;
  readonly startClockRun: (steps: number) => TaskBody | undefined;
}

const createSessionTasks = (run: RunClock): SessionTasks => {
  const loaded: { current: LoadedNetlist | undefined } = { current: undefined };

  function* load({ source, seed }: LoadMessage): TaskBody {
    const compiled = compileNetlist(source);
    if (!compiled.ok) {
      loaded.current = undefined;
      return { type: "error", error: compiled.error };
    }
    const next = loadNetlist(
      createEngine(compiled.value, seed),
      compiled.value,
      source.outputs.length,
    );
    loaded.current = next;
    run.resetCarry();
    yield* next.settle(SETTLE_TICKS);
    return next.snapshot(run.running());
  }

  function* apply(message: ToEngine): TaskBody {
    if (message.type === "load") {
      return yield* load(message);
    }
    const target = loaded.current;
    if (
      target === undefined ||
      (message.type === "setInput" && message.index >= target.inputCount)
    ) {
      return BAD_MESSAGE;
    }
    yield* control(target, run, message);
    return target.snapshot(run.running());
  }

  function* clockRun(target: LoadedNetlist, steps: number): TaskBody {
    yield* target.runSteps(steps);
    return target.snapshot(run.running());
  }

  const startClockRun = (steps: number): TaskBody | undefined =>
    loaded.current === undefined ? undefined : clockRun(loaded.current, steps);

  return { apply, startClockRun };
};

export const createEngineSession = (options?: SessionOptions): EngineSession => {
  const queue = createTaskQueue(options?.now ?? (() => 0));
  const run = createRunClock();
  const tasks = createSessionTasks(run);

  const submit = (raw: unknown): void => {
    const parsed = ToEngineSchema.safeParse(raw);
    if (!parsed.success) {
      queue.add(finished(BAD_MESSAGE), false);
      return;
    }
    if (parsed.data.type === "pause") {
      queue.dropClockRuns();
    }
    queue.add(tasks.apply(parsed.data), false);
  };

  const advance = (elapsedMs: number): void => {
    if (queue.size() > 0) {
      return;
    }
    const steps = run.due(elapsedMs);
    const task = steps > 0 ? tasks.startClockRun(steps) : undefined;
    if (task !== undefined) {
      queue.add(task, true);
    }
  };

  return {
    submit,
    advance,
    work: queue.work,
    pending: () => queue.size() > 0,
    handle: (raw) => {
      submit(raw);
      return queue.work(Number.POSITIVE_INFINITY).at(-1) ?? BAD_MESSAGE;
    },
  };
};
