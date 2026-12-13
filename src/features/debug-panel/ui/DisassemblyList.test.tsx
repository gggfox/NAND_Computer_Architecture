import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";

import { hackIsa } from "~/features/isa";

import { disassembleRom } from "../domain/disassembly";
import { reply, start } from "../domain/run-control";
import type { RunState } from "../domain/run-control";
import { DisassemblyList } from "./DisassemblyList";

const PROGRAM = [
  { address: 0, value: 2 },
  { address: 1, value: 0xec_10 },
  { address: 2, value: 3 },
];

const noToggle = (): void => {
  vi.fn()();
};

const { lines } = disassembleRom(hackIsa, PROGRAM);

const html = (pc?: number, breakpoints: readonly number[] = []): string =>
  renderToStaticMarkup(
    <DisassemblyList
      lines={lines}
      addressWidth={16}
      pc={pc}
      breakpoints={breakpoints}
      onToggle={noToggle}
    />,
  );

/** A fake CPU: the counter moves up by one at each second half cycle, as an instruction does. */
const fakeCpu = (): { readonly half: () => number } => {
  let halves = 0;
  return {
    half: () => {
      halves += 1;
      return Math.floor(halves / 2);
    },
  };
};

describe("DisassemblyList", () => {
  test("marks the line at the counter with text and aria-current", () => {
    const markup = html(1);
    expect(markup.match(/aria-current="step"/gu)).toHaveLength(1);
    expect(markup).toMatch(/aria-current="step"[^>]*>.*?PC.*?0001/su);
  });

  test("shows a breakpoint mark and a pressed state on its line", () => {
    const markup = html(undefined, [2]);
    expect(markup).toContain("BP");
    expect(markup.match(/aria-pressed="true"/gu)).toHaveLength(1);
  });

  test("stepping one instruction moves the highlighted line by one", () => {
    const cpu = fakeCpu();
    let { state } = start("step", 0);
    let pc = 0;
    for (let guard = 0; state.mode !== "paused" && guard < 8; guard += 1) {
      pc = cpu.half();
      ({ state } = reply(state, pc, []));
    }
    expect(pc).toBe(1);
    expect(html(pc)).toMatch(/aria-current="step"[^>]*>.*?0001/su);
  });

  test("a run stops at the breakpoint address", () => {
    const cpu = fakeCpu();
    let state: RunState = start("run", 0).state;
    for (let guard = 0; state.mode !== "paused" && guard < 50; guard += 1) {
      ({ state } = reply(state, cpu.half(), [2]));
    }
    expect(state).toEqual({ mode: "paused", stop: { reason: "breakpoint", pc: 2 } });
  });
});
