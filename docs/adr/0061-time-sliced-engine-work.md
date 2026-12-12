# 61. The engine worker runs its work in time slices

Issue #38 asked whether a flat netlist makes a fast-forward fast. The engine already runs one flat netlist, because `to-netlist-source.ts` flattens the chip tree on load. A tick of a 49,152-NAND circuit costs about 0.2 to 0.4 ms. One settle of 1,000 ticks blocked the worker for up to 0.4 s, and a batch of due clock steps blocked it for seconds.

## Decisions

- The session keeps a queue of tasks. `submit` adds one task for each message. `work(sliceMs)` runs the queue for about 8 ms (`SLICE_MS`) and returns the finished replies. Replies keep the order of the messages.
- A settle checks the clock after about `CHECK_WORK` gate evaluations, so a slice ends at most about 1 ms late.
- The worker runs one slice, then continues through a `MessageChannel`. Between two slices the worker reads new messages.
- `pause` drops the queued clock steps. A `pause` waits for one slice, not for the whole batch.
- `advance` queues nothing while earlier work is queued. The clock then drops the due steps, as it already does above `MAX_STEPS_PER_BATCH`.
- The per-slice time limit replaces `MAX_SETTLE_WORK`. The load check and the `WorkBudgetExceeded` error are gone. A circuit of more than 50,000 NANDs now loads and runs slowly.
- The tick sequence does not change. A sliced run gives the same state and the same seeded race outcomes as an unsliced run.

## Consequences

- A settle still has to finish before the next message of its kind runs. Only `pause` cuts in. A cancel for a long settle needs its own message.
- In Node 26 (V8), a settle that runs in chunks of 325 ticks or fewer ran about 33% slower than one call of 1,000 ticks on an always-busy circuit. The cause is in V8 tiering. See issue #38 for the numbers.
- An event-driven engine stays a later step. The measured fraction of active gates switches it on.
