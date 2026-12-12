import type { Chip, ProbeTag } from "~/features/projects";

import { pinLevelKey } from "./signals";

export const liveTags = (chip: Chip): readonly ProbeTag[] =>
  (chip.probes ?? []).filter((tag) =>
    chip.draft.instances.some((instance) => instance.id === tag.instanceId),
  );

export const withTagsKept = (chip: Chip): Chip => {
  const { probes } = chip;
  if (probes === undefined) {
    return chip;
  }
  const kept = liveTags(chip);
  return kept.length === probes.length ? chip : { ...chip, probes: kept };
};

export const tagValues = (
  tags: readonly ProbeTag[],
  levels: ReadonlyMap<string, number>,
): ReadonlyMap<string, number> =>
  new Map(
    tags.flatMap((tag) => {
      const value = levels.get(pinLevelKey(tag.instanceId, tag.pin));
      return value === undefined ? [] : [[tag.name, value] as const];
    }),
  );
