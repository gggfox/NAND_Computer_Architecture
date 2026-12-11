# PROTOTYPE for issue #38 - THROWAWAY, DO NOT MERGE

Question: how many ticks per second can the engine run on a 10k-50k NAND circuit,
and does flattening the chip tree help? This folder is a benchmark only.
It lives on branch `prototype/38-fast-forward`. Delete the branch after the decision.

Run: `nice -n 10 node prototype/38-fast-forward/bench.mjs` (Node 22.18 or newer, no install needed).
`engine.copy.ts` and `prng.copy.ts` are copies of the real engine files. `bench.mjs` checks the copies
still equal `src/features/simulation/domain/{engine,prng}.ts` apart from one import path.
