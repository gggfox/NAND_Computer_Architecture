/* oxlint-disable -- PROTOTYPE, throwaway benchmark: lint rules do not apply */
import { readFileSync } from "node:fs";
import os from "node:os";
// PROTOTYPE for issue #38. THROWAWAY. DO NOT MERGE.
// Engines: A = real engine (flat netlist), B = hierarchical (chip tree kept), C = flat + event-driven.
import { Worker, isMainThread } from "node:worker_threads";

import { createEngine } from "./engine.copy.ts";
import { createPrng } from "./prng.copy.ts";

const HOLD = 0.125;
const REPEATS = Number(process.env.REPEATS ?? 7);
const TRIAL_MS = Number(process.env.TRIAL_MS ?? 300);
const SIZES = (process.env.SIZES ?? "12288,20480,49152").split(",").map(Number);
const here = new URL(".", import.meta.url).pathname;

if (isMainThread && !process.env.NO_WORKER) {
  // The real engine runs in a Web Worker (ADR 12); run the whole bench in a worker thread (same V8).
  const w = new Worker(new URL(import.meta.url), { execArgv: process.execArgv });
  w.on("error", (e) => {
    console.error(e);
    process.exit(1);
  });
  w.on("exit", (c) => process.exit(c));
} else {
  queueMicrotask(main);
}

// ---------- copy check ----------
function checkCopies() {
  const d = `${here}../../src/features/simulation/domain/`;
  const eng = readFileSync(d + "engine.ts", "utf8");
  const mine = readFileSync(here + "engine.copy.ts", "utf8")
    .split("\n")
    .slice(1)
    .join("\n")
    .replace('"./prng.copy.ts"', '"./prng"');
  const prng = readFileSync(d + "prng.ts", "utf8") === readFileSync(here + "prng.copy.ts", "utf8");
  if (eng !== mine || !prng) throw new Error("engine copy differs from src");
}

// ---------- circuit generator: chip tree ----------
function mulberry(seed) {
  return createPrng(seed);
}
// src: {p:-1,k} chip input k | {p:j,k} output k of part j. Parts only read earlier parts (acyclic).
function genChip(level, rnd, kidDefs) {
  const nIn = 4,
    nOut = 4;
  const count = level === 0 ? 16 : level === 3 ? kidDefs.count : 16;
  const parts = [];
  for (let j = 0; j < count; j += 1) {
    const def = level === 0 ? null : kidDefs.def;
    const nIns = def ? def.nIn : 2;
    const srcs = [];
    for (let i = 0; i < nIns; i += 1) {
      const back = Math.min(j, 4);
      const r = rnd();
      if (back === 0 || r < 0.25) srcs.push({ p: -1, k: Math.floor(rnd() * nIn) });
      else {
        const pj = j - 1 - Math.floor(rnd() * back);
        const po = parts[pj].def ? parts[pj].def.nOut : 1;
        srcs.push({ p: pj, k: Math.floor(rnd() * po) });
      }
    }
    parts.push({ def, srcs });
  }
  const outs = [];
  for (let k = 0; k < nOut; k += 1) {
    const pj = count - 1 - Math.floor(rnd() * Math.min(count, 4));
    const po = parts[pj].def ? parts[pj].def.nOut : 1;
    outs.push({ p: pj, k: Math.floor(rnd() * po) });
  }
  return {
    nIn,
    nOut,
    parts,
    outs,
    nands: parts.reduce((s, p) => s + (p.def ? p.def.nands : 1), 0),
  };
}
function genTree(nands, seed) {
  const rnd = mulberry(seed);
  const cell = genChip(0, rnd);
  const l1 = genChip(1, rnd, { def: cell });
  const l2 = genChip(2, rnd, { def: l1 });
  const kids = nands / l2.nands;
  return genChip(3, rnd, { def: l2, count: kids });
}
function flatten(def) {
  const nands = [];
  const go = (d, ins) => {
    const outs = [];
    for (const part of d.parts) {
      const get = (s) => (s.p === -1 ? ins[s.k] : outs[d.parts.indexOf(part) * 0 + 0] && null);
      void get;
      break;
    }
    const partOuts = [];
    for (const part of d.parts) {
      const args = part.srcs.map((s) => (s.p === -1 ? ins[s.k] : partOuts[s.p][s.k]));
      if (part.def) partOuts.push(go(part.def, args));
      else {
        const idx = nands.length;
        nands.push({ a: args[0], b: args[1] });
        partOuts.push([{ kind: "nand", index: idx }]);
      }
    }
    return d.outs.map((s) => partOuts[s.p][s.k]);
  };
  const topIns = [0, 1, 2, 3].map((index) => ({ kind: "input", index }));
  const outs = go(def, topIns);
  return { nands, outs };
}
function buildFlat(def, rnd) {
  const { nands, outs } = flatten(def);
  const sample = [...outs];
  for (let i = 0; i < 252; i += 1)
    sample.push({ kind: "nand", index: Math.floor(rnd() * nands.length) });
  return { inputCount: 4, nands, outputs: sample };
}
function toNetlist(src) {
  const n = src.nands.length,
    ic = src.inputCount;
  const ix = (r) => (r.kind === "input" ? r.index : r.kind === "clock" ? ic : ic + 1 + r.index);
  return {
    inputCount: ic,
    nandCount: n,
    nandA: Int32Array.from(src.nands, (g) => ix(g.a)),
    nandB: Int32Array.from(src.nands, (g) => ix(g.b)),
    outputs: Int32Array.from(src.outputs, ix),
  };
}

// ---------- circuit generator: rings (controllable activity) ----------
function buildRings(nands) {
  const rings = Math.floor(nands / 3);
  const list = [];
  for (let r = 0; r < rings; r += 1) {
    const b = r * 3;
    list.push({ a: { kind: "input", index: r }, b: { kind: "nand", index: b + 2 } });
    list.push({ a: { kind: "nand", index: b }, b: { kind: "nand", index: b } });
    list.push({ a: { kind: "nand", index: b + 1 }, b: { kind: "nand", index: b + 1 } });
  }
  const outputs = Array.from({ length: Math.min(256, rings * 3) }, (_, i) => ({
    kind: "nand",
    index: (i * 7919) % (rings * 3),
  }));
  return { inputCount: rings, nands: list, outputs };
}

// ---------- engine B: hierarchical (chip tree kept; ports copied each tick) ----------
function buildHier(def, rnd) {
  let gid = 0;
  const locOf = [];
  const enc = (s, partKinds) => {
    if (s.p === -1) return [0, s.k, 0];
    const pk = partKinds[s.p];
    return pk.nand ? [1, pk.local, 0] : [2, s.k, pk.child];
  };
  const build = (d) => {
    const inst = { nIn: d.nIn, nOut: d.nOut, children: [], gids: [] };
    const partKinds = [];
    const nA = [],
      nB = [],
      kidSrcs = [];
    let nandLocal = 0;
    for (const part of d.parts) {
      if (part.def) {
        const child = build(part.def);
        partKinds.push({ nand: false, child: inst.children.length });
        inst.children.push(child);
        kidSrcs.push(part.srcs.map((s) => enc(s, partKinds.slice(0, partKinds.length - 1))));
      } else {
        const local = nandLocal++;
        partKinds.push({ nand: true, local });
        const g = gid++;
        inst.gids.push(g);
        locOf[g] = [inst, local];
        nA.push(enc(part.srcs[0], partKinds.slice(0, partKinds.length - 1)));
        nB.push(enc(part.srcs[1], partKinds.slice(0, partKinds.length - 1)));
      }
    }
    const n = nandLocal;
    inst.n = n;
    inst.nandVals = new Uint8Array(n);
    inst.nextVals = new Uint8Array(n);
    inst.inVals = new Uint8Array(d.nIn);
    inst.outVals = new Uint8Array(d.nOut);
    inst.kA = Int32Array.from(nA, (x) => x[0]);
    inst.iA = Int32Array.from(nA, (x) => x[1]);
    inst.cA = Int32Array.from(nA, (x) => x[2]);
    inst.kB = Int32Array.from(nB, (x) => x[0]);
    inst.iB = Int32Array.from(nB, (x) => x[1]);
    inst.cB = Int32Array.from(nB, (x) => x[2]);
    inst.kidSrcs = kidSrcs;
    const oe = d.outs.map((s) => enc(s, partKinds));
    inst.oK = Int32Array.from(oe, (x) => x[0]);
    inst.oI = Int32Array.from(oe, (x) => x[1]);
    inst.oC = Int32Array.from(oe, (x) => x[2]);
    return inst;
  };
  const top = build(def);
  return { top, locOf, count: gid, rnd };
}
const rd = (inst, k, i, c) =>
  k === 0 ? inst.inVals[i] : k === 1 ? inst.nandVals[i] : inst.children[c].outVals[i];
function hRefreshOut(inst) {
  for (const ch of inst.children) hRefreshOut(ch);
  for (let k = 0; k < inst.oK.length; k += 1)
    inst.outVals[k] = rd(inst, inst.oK[k], inst.oI[k], inst.oC[k]);
}
function hSetIn(inst) {
  for (let c = 0; c < inst.children.length; c += 1) {
    const ch = inst.children[c],
      ss = inst.kidSrcs[c];
    for (let i = 0; i < ss.length; i += 1) ch.inVals[i] = rd(inst, ss[i][0], ss[i][1], ss[i][2]);
    hSetIn(ch);
  }
}
function hEval(inst) {
  const { n, kA, iA, cA, kB, iB, cB, nextVals } = inst;
  for (let g = 0; g < n; g += 1)
    nextVals[g] = 1 - (rd(inst, kA[g], iA[g], cA[g]) & rd(inst, kB[g], iB[g], cB[g]));
  for (const ch of inst.children) hEval(ch);
}
function hCommit(h, inst, hold) {
  const { n, nandVals, nextVals } = inst;
  for (let g = 0; g < n; g += 1) {
    const v = nextVals[g];
    if (v !== nandVals[g]) {
      h.changed += 1;
      if (h.rnd() >= hold) nandVals[g] = v;
      else h.held += 1;
    }
  }
  for (const ch of inst.children) hCommit(h, ch, hold);
}
function createHier(h, hold) {
  h.changed = 0;
  h.held = 0;
  h.rnd = createPrng(1);
  const tick = () => {
    h.changed = 0;
    h.held = 0;
    hRefreshOut(h.top);
    hSetIn(h.top);
    hEval(h.top);
    hCommit(h, h.top, hold);
  };
  return {
    setInput: (i, v) => {
      h.top.inVals[i] = v;
    },
    tick,
    gate: (g) => {
      const [inst, l] = h.locOf[g];
      return inst.nandVals[l];
    },
    stats: h,
  };
}

// ---------- engine C: flat + event-driven (only gates whose inputs changed, plus held gates) ----------
function createEventEngine(nl, seed, hold) {
  const { inputCount: ic, nandCount: n, nandA, nandB } = nl;
  const sigN = ic + 1 + n;
  const sig = new Uint8Array(sigN),
    next = new Uint8Array(n);
  // fanout CSR indexed by signal index -> gates reading it
  const cnt = new Int32Array(sigN + 1);
  for (let g = 0; g < n; g += 1) {
    cnt[nandA[g] + 1] += 1;
    if (nandB[g] !== nandA[g]) cnt[nandB[g] + 1] += 1;
  }
  for (let s = 0; s < sigN; s += 1) cnt[s + 1] += cnt[s];
  const fan = new Int32Array(cnt[sigN]);
  const fill = cnt.slice(0, sigN);
  for (let g = 0; g < n; g += 1) {
    fan[fill[nandA[g]]++] = g;
    if (nandB[g] !== nandA[g]) fan[fill[nandB[g]]++] = g;
  }
  const mark = new Uint8Array(n); // candidate for next tick
  let list = new Int32Array(n),
    listN = 0;
  const random = createPrng(seed);
  const addFan = (s) => {
    for (let e = cnt[s]; e < cnt[s + 1]; e += 1) {
      const g = fan[e];
      if (!mark[g]) {
        mark[g] = 1;
        list[listN++] = g;
      }
    }
  };
  for (let g = 0; g < n; g += 1) {
    mark[g] = 1;
    list[listN++] = g;
  } // first tick: everything
  const cur = new Int32Array(n);
  const stat = { changed: 0, evals: 0, total: 0, n: 0 };
  let ticks = 0;
  const tick = () => {
    ticks += 1;
    // snapshot candidates in ascending order (keeps the PRNG draw order of the real engine)
    let m = listN;
    if (m * 4 > n) {
      m = 0;
      for (let g = 0; g < n; g += 1) if (mark[g]) cur[m++] = g;
    } else {
      for (let i = 0; i < m; i += 1) cur[i] = list[i];
      cur.subarray(0, m).sort();
    }
    for (let i = 0; i < m; i += 1) mark[cur[i]] = 0;
    listN = 0;
    for (let i = 0; i < m; i += 1) {
      const g = cur[i];
      next[g] = 1 - (sig[nandA[g]] & sig[nandB[g]]);
    }
    let changed = 0;
    for (let i = 0; i < m; i += 1) {
      const g = cur[i];
      const v = next[g];
      const s = ic + 1 + g;
      if (v !== sig[s]) {
        changed += 1;
        if (random() >= hold) {
          sig[s] = v;
          addFan(s);
        } else if (!mark[g]) {
          mark[g] = 1;
          list[listN++] = g;
        }
      }
    }
    stat.changed = changed;
    stat.evals = m;
    stat.total += m;
    stat.n += 1;
    return changed === 0;
  };
  return {
    setInput: (i, v) => {
      if (sig[i] !== v) {
        sig[i] = v;
        addFan(i);
      }
    },
    tick,
    readOutput: (i) => sig[nl.outputs[i]],
    gate: (g) => sig[ic + 1 + g],
    stat,
  };
}

// ---------- engine D: A without the at() wrapper (plain typed-array reads; compileNetlist guarantees range) ----------
function createLean(nl, seed, hold) {
  const { inputCount: ic, nandCount: n, nandA, nandB } = nl;
  const sig = new Uint8Array(ic + 1 + n),
    next = new Uint8Array(n);
  const random = createPrng(seed);
  const base = ic + 1;
  return {
    setInput: (i, v) => {
      sig[i] = v;
    },
    readOutput: (i) => sig[nl.outputs[i]],
    tick: () => {
      for (let g = 0; g < n; g += 1) next[g] = 1 - (sig[nandA[g]] & sig[nandB[g]]);
      for (let g = 0; g < n; g += 1) {
        const v = next[g];
        if (v !== sig[base + g] && random() >= hold) sig[base + g] = v;
      }
    },
  };
}

// ---------- drivers ----------
const now = () => performance.now();
function median(a) {
  const s = [...a].sort((x, y) => x - y);
  return s[s.length >> 1];
}

// An input sequence function: at tick t, set inputs. Workload objects own it.
function makeWorkload(kind, src, nl, frac) {
  if (kind === "tree") {
    const rnd = createPrng(99);
    return {
      name: "tree",
      set: (e, t) => {
        if (t % 100 === 0) for (let i = 0; i < 4; i += 1) e.setInput(i, rnd() < 0.5 ? 1 : 0);
      },
    };
  }
  // rings: enable the first frac of rings at tick 0
  const on = Math.floor(nl.inputCount * frac);
  return {
    name: `rings${Math.round(frac * 100)}`,
    set: (e, t) => {
      if (t === 0) for (let i = 0; i < on; i += 1) e.setInput(i, 1);
    },
  };
}

// Runs ticks for at least TRIAL_MS wall time; returns ticks/s, and a checksum so work cannot be skipped.
function timeRun(engine, wl, outCount, readOut, tickFn, warmTicks) {
  let t = 0;
  for (; t < warmTicks; t += 1) {
    wl.set(engine, t);
    tickFn();
  }
  let sum = 0;
  const t0 = now();
  let ticks = 0;
  while (now() - t0 < TRIAL_MS) {
    for (let k = 0; k < 50; k += 1) {
      wl.set(engine, t);
      tickFn();
      t += 1;
      ticks += 1;
    }
    for (let o = 0; o < outCount; o += 8) sum += readOut(o);
  }
  const dt = now() - t0;
  return { tps: (ticks / dt) * 1000, sum };
}

function main() {
  checkCopies();
  console.log(
    `# machine: ${os.cpus()[0].model}, ${os.cpus().length} cores, node ${process.version}, load ${os
      .loadavg()
      .map((x) => x.toFixed(1))
      .join("/")}`,
  );
  console.log(`# repeats=${REPEATS} trial_ms=${TRIAL_MS} hold=${HOLD} (in worker thread)`);
  const rows = [];
  for (const target of SIZES) {
    const def = genTree(target, 7);
    const srcTree = buildFlat(def, createPrng(5));
    const nlTree = toNetlist(srcTree);
    const n = nlTree.nandCount;

    // correctness: A vs C (default hold) and A vs B (hold 0) on outputs, all ticks
    {
      const wl = makeWorkload("tree", srcTree, nlTree, 0);
      for (const [label, hold] of [
        ["A=C hold.125", HOLD],
        ["A=B=C hold0", 0],
      ]) {
        const a = createEngine(nlTree, 3, { raceHoldProbability: hold });
        const c = createEventEngine(nlTree, 3, hold);
        const hh = createHier(buildHier(def, 0), hold);
        let bad = 0,
          activeSum = 0,
          T = 3000;
        for (let t = 0; t < T; t += 1) {
          wl.set(a, t);
          a.tick();
        }
        // replay with fresh workload state so the three see the same inputs
        const a2 = createEngine(nlTree, 3, { raceHoldProbability: hold });
        const dd = createLean(nlTree, 3, hold);
        const w5 = makeWorkload("tree", srcTree, nlTree, 0);
        const w2 = makeWorkload("tree", srcTree, nlTree, 0),
          w3 = makeWorkload("tree", srcTree, nlTree, 0),
          w4 = makeWorkload("tree", srcTree, nlTree, 0);
        for (let t = 0; t < T; t += 1) {
          w2.set(a2, t);
          a2.tick();
          w3.set(c, t);
          c.tick();
          w5.set(dd, t);
          dd.tick();
          activeSum += c.stat.changed;
          if (hold === 0) {
            w4.set(hh, t);
            hh.tick();
          }
          for (let o = 0; o < nlTree.outputs.length; o += 1) {
            if (a2.readOutput(o) !== c.readOutput(o) || a2.readOutput(o) !== dd.readOutput(o))
              bad += 1;
            if (hold === 0 && o >= 4) {
              const g = srcTree.outputs[o].index;
              if (hh.gate(g) !== c.gate(g)) bad += 1;
            }
          }
        }
        console.log(
          `# check n=${n} ${label}: output mismatches=${bad} mean changed/tick=${(activeSum / T).toFixed(1)} (${((activeSum / T / n) * 100).toFixed(2)}%)`,
        );
        if (bad) throw new Error("engines disagree");
      }
    }

    const cases = [
      { kind: "tree", src: srcTree, nl: nlTree, frac: 0, hier: def },
      ...[0, 0.01, 0.1, 1].map((frac) => {
        const s = buildRings(n);
        return { kind: "rings", src: s, nl: toNetlist(s), frac };
      }),
    ];
    for (const cs of cases) {
      const wlName = makeWorkload(cs.kind, cs.src, cs.nl, cs.frac).name;
      const engines = ["A", "D", "C", ...(cs.hier ? ["B"] : [])];
      const res = Object.fromEntries(engines.map((e) => [e, []]));
      let activity = 0;
      for (let r = 0; r < REPEATS; r += 1) {
        for (const e of engines) {
          // alternate A, C, B each repeat
          const wl = makeWorkload(cs.kind, cs.src, cs.nl, cs.frac);
          let out;
          if (e === "A") {
            const eng = createEngine(cs.nl, 3);
            out = timeRun(eng, wl, cs.nl.outputs.length, eng.readOutput, eng.tick, 2000);
          } else if (e === "D") {
            const eng = createLean(cs.nl, 3, HOLD);
            out = timeRun(eng, wl, cs.nl.outputs.length, eng.readOutput, eng.tick, 2000);
          } else if (e === "C") {
            const eng = createEventEngine(cs.nl, 3, HOLD);
            out = timeRun(eng, wl, cs.nl.outputs.length, eng.readOutput, eng.tick, 2000);
            activity = Math.round(eng.stat.total / eng.stat.n); // mean evaluated gates per tick (incl. warmup)
          } else {
            const hh = createHier(buildHier(cs.hier, 0), HOLD);
            const rd2 = (o) => hh.gate(cs.src.outputs[o].index ?? 0);
            out = timeRun(hh, wl, cs.nl.outputs.length, rd2, hh.tick, 200);
          }
          res[e].push(out.tps);
        }
      }
      const row = { n, workload: wlName, evalsLastTickC: activity };
      for (const e of engines)
        row[e] = { med: median(res[e]), min: Math.min(...res[e]), max: Math.max(...res[e]) };
      rows.push(row);
      const f = (x) =>
        x ? `${Math.round(x.med)} [${Math.round(x.min)}-${Math.round(x.max)}]` : "-";
      console.log(
        `n=${n} ${wlName.padEnd(9)} A=${f(row.A)}  D=${f(row.D)}  B=${f(row.B)}  C=${f(row.C)}  (ticks/s, median [min-max], C mean evals/tick=${activity} (${((activity / n) * 100).toFixed(1)}%))`,
      );
    }
  }
  // work-budget check: time of 50M gate evaluations (MAX_SETTLE_WORK) on the real engine
  {
    const s = buildRings(49152),
      nl = toNetlist(s);
    for (let i = 0; i < 49152 / 3; i += 1) void i;
    const eng = createEngine(nl, 3);
    const ticks = Math.floor(50_000_000 / nl.nandCount);
    const t0 = now();
    for (let t = 0; t < ticks; t += 1) eng.tick();
    const dt = now() - t0;
    console.log(
      `# budget: ${ticks} ticks x ${nl.nandCount} NANDs = 50M evals took ${dt.toFixed(0)} ms (idle ring circuit, real engine)`,
    );
  }
  console.log("JSON " + JSON.stringify(rows));
}
