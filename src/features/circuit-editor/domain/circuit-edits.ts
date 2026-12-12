import { canPlace, findChip, replaceChip } from "~/features/projects";
import type { Chip, Circuit, ProbeTag, Project } from "~/features/projects";
import { createMemory } from "~/features/simulation";
import type { MemoryWord } from "~/features/simulation";
import type { ChipId, InstanceId } from "~/shared/ids";
import { err, ok } from "~/shared/result";
import type { Result } from "~/shared/result";

import type { EditorAction, EditorError } from "./actions";
import { withTagsKept } from "./probe-tags";
import { blockedRerouted } from "./route-edits";

export type Edit<Type extends EditorAction["type"]> = (
  project: Project,
  action: Extract<EditorAction, { type: Type }>,
) => Result<Project, EditorError>;

/** Applies `edit` to one chip's draft; its saved version and every other chip stay as they are. */
export const editDraft = (
  project: Project,
  chipId: ChipId,
  edit: (circuit: Circuit) => Result<Circuit, EditorError>,
): Result<Project, EditorError> => {
  const chip = findChip(project, chipId);
  if (chip === undefined) {
    return err({ type: "ChipNotFound", chipId });
  }
  const edited = edit(chip.draft);
  if (!edited.ok) {
    return edited;
  }
  // An edit that changes nothing keeps the project, so it makes no undo step.
  return ok(
    edited.value === chip.draft
      ? project
      : replaceChip(project, withTagsKept({ ...chip, draft: edited.value })),
  );
};

/** Places a chip, then re-routes the automatic wires it now covers. */
export const placeChip: Edit<"placeChip"> = (project, action) => {
  const { instance } = action;
  if (instance.kind.type === "custom") {
    const allowed = canPlace(project, action.chipId, instance.kind.chipId);
    if (!allowed.ok) {
      return allowed;
    }
  }
  return editDraft(project, action.chipId, (circuit) =>
    circuit.instances.some((item) => item.id === instance.id)
      ? err({ type: "DuplicateInstance", instanceId: instance.id })
      : ok(
          blockedRerouted(
            {
              after: {
                project,
                circuit: { ...circuit, instances: [...circuit.instances, instance] },
              },
            },
            new Set([instance.id]),
          ),
        ),
  );
};

export const moveChip: Edit<"moveChip"> = (project, action) =>
  editDraft(project, action.chipId, (circuit) =>
    circuit.instances.some((item) => item.id === action.instanceId)
      ? ok({
          ...circuit,
          instances: circuit.instances.map((item) =>
            item.id === action.instanceId ? { ...item, position: action.position } : item,
          ),
        })
      : err({ type: "InstanceNotFound", instanceId: action.instanceId }),
  );

/** Drops an instance and its wires; a pin piece takes its pin definition with it. */
export const withoutInstance = (circuit: Circuit, instanceId: InstanceId): Circuit => {
  const target = circuit.instances.find((item) => item.id === instanceId);
  const removedPin = target?.kind.type === "pin" ? target.kind.pinId : undefined;
  return {
    pins: circuit.pins.filter((pin) => pin.id !== removedPin),
    instances: circuit.instances.filter((item) => item.id !== instanceId),
    wires: circuit.wires.filter(
      (item) => item.from.instanceId !== instanceId && item.to.instanceId !== instanceId,
    ),
  };
};

export const removeChip: Edit<"removeChip"> = (project, action) =>
  editDraft(project, action.chipId, (circuit) =>
    circuit.instances.some((item) => item.id === action.instanceId)
      ? ok(withoutInstance(circuit, action.instanceId))
      : err({ type: "InstanceNotFound", instanceId: action.instanceId }),
  );

export const removeWire: Edit<"removeWire"> = (project, action) =>
  editDraft(project, action.chipId, (circuit) =>
    circuit.wires.some((item) => item.id === action.wireId)
      ? ok({ ...circuit, wires: circuit.wires.filter((item) => item.id !== action.wireId) })
      : err({ type: "WireNotFound", wireId: action.wireId }),
  );

export const moveWaypoint: Edit<"moveWaypoint"> = (project, action) =>
  editDraft(project, action.chipId, (circuit) =>
    circuit.wires.some((item) => item.id === action.wireId)
      ? ok({
          ...circuit,
          wires: circuit.wires.map((item) =>
            item.id === action.wireId
              ? {
                  ...item,
                  waypoints: action.waypoints,
                  manualWaypoints: action.waypoints.length > 0,
                }
              : item,
          ),
        })
      : err({ type: "WireNotFound", wireId: action.wireId }),
  );

const memoryKindOf = (circuit: Circuit, instanceId: InstanceId) => {
  const kind = circuit.instances.find((item) => item.id === instanceId)?.kind;
  return kind?.type === "ram" || kind?.type === "rom" ? kind : undefined;
};

interface MemoryChange {
  readonly instanceId: InstanceId;
  readonly changes: readonly MemoryWord[];
  readonly start: "saved" | "empty";
}

const changeMemory = (circuit: Circuit, change: MemoryChange): Result<Circuit, EditorError> => {
  const kind = memoryKindOf(circuit, change.instanceId);
  if (kind === undefined) {
    return err({ type: "InstanceNotFound", instanceId: change.instanceId });
  }
  const spec = { kind: kind.type, wordWidth: kind.wordWidth, size: kind.size };
  const memory = createMemory(spec, change.start === "saved" ? kind.words : []);
  const refused = change.changes.find(
    (word) => !memory.ok || !memory.value.poke(word.address, word.value).ok,
  );
  if (!memory.ok || refused !== undefined) {
    return err({
      type: "InvalidMemoryWord",
      address: refused?.address ?? 0,
      value: refused?.value ?? 0,
    });
  }
  const words = memory.value.changedWords();
  return ok({
    ...circuit,
    instances: circuit.instances.map((item) =>
      item.id === change.instanceId ? { ...item, kind: { ...kind, words } } : item,
    ),
  });
};

/** Sets one word of a RAM or ROM part. The part keeps only the words that are not 0. */
export const setMemoryWord: Edit<"setMemoryWord"> = (project, action) =>
  editDraft(project, action.chipId, (circuit) =>
    changeMemory(circuit, {
      instanceId: action.instanceId,
      changes: [{ address: action.address, value: action.value }],
      start: "saved",
    }),
  );

export const loadMemoryWords: Edit<"loadMemoryWords"> = (project, action) =>
  editDraft(project, action.chipId, (circuit) =>
    changeMemory(circuit, {
      instanceId: action.instanceId,
      changes: action.words,
      start: "empty",
    }),
  );

const sameTarget = (tag: ProbeTag | undefined, target: Pick<ProbeTag, "instanceId" | "pin">) =>
  tag?.instanceId === target.instanceId && tag.pin === target.pin;

type ProbeAction = Extract<EditorAction, { type: "setProbe" }>;

const tagsAfter = (chip: Chip, { name, target }: ProbeAction): readonly ProbeTag[] => {
  const others = (chip.probes ?? []).filter((tag) => tag.name !== name);
  return target === undefined ? others : [...others, { name, ...target }];
};

export const setProbe: Edit<"setProbe"> = (project, action) => {
  const chip = findChip(project, action.chipId);
  const { target } = action;
  if (chip === undefined) {
    return err({ type: "ChipNotFound", chipId: action.chipId });
  }
  if (target !== undefined && !chip.draft.instances.some((item) => item.id === target.instanceId)) {
    return err({ type: "InstanceNotFound", instanceId: target.instanceId });
  }
  const current = (chip.probes ?? []).find((tag) => tag.name === action.name);
  const unchanged = target === undefined ? current === undefined : sameTarget(current, target);
  return ok(
    unchanged ? project : replaceChip(project, { ...chip, probes: tagsAfter(chip, action) }),
  );
};
