import { useStore } from "zustand";

import type { EditorSession } from "../application/editor-session";
import { openCircuit } from "../application/editor-store";
import { useProbeValues } from "./use-probes";

const PC_PROBE = "PC";

export interface DebugSource {
  /** The value of the chip tagged `PC`; undefined when no chip carries it. */
  readonly pc: number | undefined;
  /** The words of the first ROM part in the open chip; undefined without a ROM. */
  readonly words: readonly { readonly address: number; readonly value: number }[] | undefined;
  /** Changes with each engine reply. */
  readonly stamp: unknown;
  readonly step: () => void;
  readonly pauseClock: () => void;
}

/** What the debug controls read from a live session: the counter, the ROM and the clock. */
export const useDebugSource = (session: EditorSession): DebugSource => {
  const probes = useProbeValues(session);
  const stamp = useStore(session.simulation);
  const words = useStore(session.editor, (state) => {
    const kind = openCircuit(state).instances.find((item) => item.kind.type === "rom")?.kind;
    return kind?.type === "rom" ? kind.words : undefined;
  });
  return {
    pc: probes.get(PC_PROBE),
    words,
    stamp,
    step: session.clock.step,
    pauseClock: session.clock.pause,
  };
};
