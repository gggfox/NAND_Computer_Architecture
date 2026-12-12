import type { FromEngine } from "./protocol";

/**
 * One unit of queued work. It yields at each point where the worker may stop and look at the
 * clock, and returns its reply when it is done. Its body starts only at the first `next()`, so it
 * sees the state left by the tasks queued before it.
 */
export type TaskBody = Generator<undefined, FromEngine>;

export interface Task {
  readonly next: () => IteratorResult<undefined, FromEngine>;
}

interface QueuedTask {
  readonly task: Task;
  /** A clock-run task started by `advance`; `pause` drops these. */
  readonly clockRun: boolean;
}

export const finished = (reply: FromEngine): Task => ({
  next: () => ({ done: true, value: reply }),
});

/** FIFO of tasks run in time slices; a task runs only when every task before it is done. */
export interface TaskQueue {
  readonly add: (task: Task, clockRun: boolean) => void;
  readonly dropClockRuns: () => void;
  readonly size: () => number;
  readonly work: (sliceMs: number) => readonly FromEngine[];
}

export const createTaskQueue = (now: () => number): TaskQueue => {
  let queued: readonly QueuedTask[] = [];
  return {
    add: (task, clockRun) => {
      queued = [...queued, { task, clockRun }];
    },
    dropClockRuns: () => {
      queued = queued.filter((entry) => !entry.clockRun);
    },
    size: () => queued.length,
    work: (sliceMs) => {
      const deadline = now() + sliceMs;
      const replies: FromEngine[] = [];
      for (let [head] = queued; head !== undefined; [head] = queued) {
        const step = head.task.next();
        if (step.done === true) {
          queued = queued.filter((entry) => entry !== head);
          replies.push(step.value);
        }
        if (now() >= deadline) {
          break;
        }
      }
      return replies;
    },
  };
};
