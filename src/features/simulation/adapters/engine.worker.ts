import { CLOCK_BATCH_MS, SLICE_MS } from "../domain/clock";
import type { FromEngine } from "../domain/protocol";
import { nextTimerAction } from "../domain/run-loop";
import { createEngineSession } from "../domain/session";
import type { EngineSession } from "../domain/session";

/**
 * The slice of `DedicatedWorkerGlobalScope` this worker uses. The project compiles with the DOM
 * lib (the WebWorker lib's globals conflict with it), and `globalThis` is structurally assignable
 * to this narrow interface, so neither a cast nor a second tsconfig is needed.
 */
interface WorkerScope {
  readonly addEventListener: (
    type: "message",
    listener: (event: MessageEvent<unknown>) => void,
  ) => void;
  readonly postMessage: (message: FromEngine) => void;
}

/**
 * Runs the session's queued work in slices of `SLICE_MS`. Between slices the event loop delivers
 * new messages, so a long fast-forward never keeps a `pause` waiting for longer than one slice.
 * A `MessageChannel` carries the continuation because `setTimeout(0)` adds a delay of 1 ms or more.
 * The returned function runs a slice now, unless a continuation is already due.
 */
const createSlicePump = (session: EngineSession, deliver: (reply: FromEngine) => void) => {
  const channel = new MessageChannel();
  let scheduled = false;
  const slice = (): void => {
    scheduled = false;
    for (const reply of session.work(SLICE_MS)) {
      deliver(reply);
    }
    if (session.pending() && !scheduled) {
      scheduled = true;
      channel.port2.postMessage(0);
    }
  };
  channel.port1.addEventListener("message", slice);
  channel.port1.start();
  return (): void => {
    if (!scheduled) {
      slice();
    }
  };
};

/**
 * Moves messages between the owner and the session, and drives the clock run loop. The worker
 * supplies wall-clock time; the session decides how many steps that is. The interval exists
 * from a `state` reply with `running: true` until one with `running: false`; `error` replies leave it alone.
 */
const serve = (scope: WorkerScope): void => {
  const session = createEngineSession({ now: () => performance.now() });
  const timer: { current: ReturnType<typeof setInterval> | undefined } = { current: undefined };
  let last = 0;

  const post = (reply: FromEngine): void => {
    /* oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker posts to its owner; there is no targetOrigin */
    scope.postMessage(reply);
    const action = nextTimerAction(reply, timer.current !== undefined);
    if (action === "start") {
      last = performance.now();
      timer.current = setInterval(onBatch, CLOCK_BATCH_MS);
    } else if (action === "stop") {
      clearInterval(timer.current);
      timer.current = undefined;
    }
  };
  const pump = createSlicePump(session, post);
  function onBatch(): void {
    const now = performance.now();
    session.advance(now - last);
    last = now;
    pump();
  }

  scope.addEventListener("message", (event) => {
    session.submit(event.data);
    pump();
  });
};

serve(globalThis);
