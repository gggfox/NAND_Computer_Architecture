import { useCallback } from "react";
import { useStore } from "zustand";

import { findChip } from "~/features/projects";

import type { EditorSession } from "../application/editor-session";
import { openCircuit } from "../application/editor-store";
import { liveTags, tagValues } from "../domain/probe-tags";
import { useProbeValues } from "./use-probes";

const PC_PROBE = "PC";

export interface DebugSource {
  /** The value of the chip tagged `PC`; undefined when no chip carries it. */
  readonly pc: number | undefined;
  readonly readPc: () => number | undefined;
  /** The words of the first ROM part in the open chip; undefined without a ROM. */
  readonly words: readonly { readonly address: number; readonly value: number }[] | undefined;
  readonly subscribe: (listener: () => void) => () => void;
  readonly step: () => void;
  readonly pauseClock: () => void;
}

/** What the debug controls read from a live session: the counter, the ROM and the clock. */
export const useDebugSource = (session: EditorSession): DebugSource => {
  const probes = useProbeValues(session);
  const words = useStore(session.editor, (state) => {
    const kind = openCircuit(state).instances.find((item) => item.kind.type === "rom")?.kind;
    return kind?.type === "rom" ? kind.words : undefined;
  });
  const readPc = useCallback((): number | undefined => {
    const { history, chipId } = session.editor.getState();
    const chip = findChip(history.present, chipId);
    const tags = chip === undefined ? [] : liveTags(chip);
    return tagValues(tags, session.simulation.getState().levels).get(PC_PROBE);
  }, [session]);
  const subscribe = useCallback(
    (listener: () => void) => session.simulation.subscribe(listener),
    [session],
  );
  return {
    pc: probes.get(PC_PROBE),
    readPc,
    words,
    subscribe,
    step: session.clock.step,
    pauseClock: session.clock.pause,
  };
};
