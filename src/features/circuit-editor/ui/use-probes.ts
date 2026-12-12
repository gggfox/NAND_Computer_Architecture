import { useMemo } from "react";
import { useStore } from "zustand";

import { findChip } from "~/features/projects";
import type { ProbeTag } from "~/features/projects";

import type { EditorSession } from "../application/editor-session";
import { liveTags, tagValues } from "../domain/probe-tags";

const NO_TAGS: readonly ProbeTag[] = [];

export const useProbeTags = (session: EditorSession): readonly ProbeTag[] => {
  const chip = useStore(session.editor, (state) => findChip(state.history.present, state.chipId));
  return useMemo(() => (chip === undefined ? NO_TAGS : liveTags(chip)), [chip]);
};

export const useProbeValues = (session: EditorSession): ReadonlyMap<string, number> => {
  const tags = useProbeTags(session);
  const levels = useStore(session.simulation, (state) => state.levels);
  return useMemo(() => tagValues(tags, levels), [tags, levels]);
};
