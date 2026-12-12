import { findChip } from "~/features/projects";
import type { Project } from "~/features/projects";
import type { NetlistSource } from "~/features/simulation";
import type { ChipId } from "~/shared/ids";
import { err, ok } from "~/shared/result";
import type { Result } from "~/shared/result";

import type { IoLayout } from "./io-layout";
import { liveTags, tagValues } from "./probe-tags";
import { probeLevels, withProbes } from "./probes";
import type { Level } from "./signals";
import { toNetlistSource } from "./to-netlist-source";
import type { NetlistSourceError } from "./to-netlist-source";

export interface ProbeRun {
  readonly source: NetlistSource;
  readonly layout: IoLayout;
  /** The names of the tags whose pin is connected, so the engine can report them. */
  readonly names: readonly string[];
  /** The tagged probes' values, from the engine's output bits (`source.outputs`). */
  readonly read: (bits: readonly Level[]) => ReadonlyMap<string, number>;
}

/** The netlist of chip `chipId` with every tagged pin among its outputs. */
export const probeRunOf = (
  project: Project,
  chipId: ChipId,
): Result<ProbeRun, NetlistSourceError> => {
  const chip = findChip(project, chipId);
  if (chip === undefined) {
    return err({ type: "ChipNotFound", chipId });
  }
  const flattened = toNetlistSource(project, chipId);
  if (!flattened.ok) {
    return flattened;
  }
  const { source, slots } = withProbes(flattened.value);
  const tags = liveTags(chip);
  const read = (bits: readonly Level[]): ReadonlyMap<string, number> =>
    tagValues(tags, probeLevels(slots, bits));
  return ok({
    source,
    layout: flattened.value.layout,
    names: [...read([]).keys()],
    read,
  });
};
