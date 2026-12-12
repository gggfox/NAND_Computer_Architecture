import type { Project } from "~/features/projects";
import { assertNever } from "~/shared/assert-never";
import type { Result } from "~/shared/result";

import type { EditorAction, EditorError } from "./actions";
import { moveChips, pasteItems, removeItems } from "./batch-edits";
import { CHIP_HANDLERS } from "./chip-edits";
import {
  moveChip,
  moveWaypoint,
  placeChip,
  removeChip,
  removeWire,
  setMemoryWord,
  loadMemoryWords,
  setProbe,
} from "./circuit-edits";
import { addPins } from "./pin-batch-edits";
import { addPin, removePin, renamePin, reorderPin, setPinWidth } from "./pin-edits";
import { connectWire, connectWires, recolorWires, rerouteWires } from "./wire-edits";

type Outcome = Result<Project, EditorError>;

type Handlers = {
  readonly [Type in EditorAction["type"]]: (
    project: Project,
    action: Extract<EditorAction, { type: Type }>,
  ) => Outcome;
};

// Compiler-linked: adding an action without a handler here fails typecheck.
const HANDLERS: Handlers = {
  placeChip,
  moveChip,
  removeChip,
  setMemoryWord,
  loadMemoryWords,
  setProbe,
  moveChips,
  removeItems,
  pasteItems,
  connectWire,
  connectWires,
  recolorWires,
  rerouteWires,
  removeWire,
  moveWaypoint,
  addPin,
  addPins,
  removePin,
  renamePin,
  setPinWidth,
  reorderPin,
  ...CHIP_HANDLERS,
};

// The false branch narrows to `never`, so an unknown action at runtime reaches `assertNever`.
const isKnownAction = (action: EditorAction): action is EditorAction =>
  Object.hasOwn(HANDLERS, action.type);

const run = <Type extends EditorAction["type"]>(
  project: Project,
  action: Extract<EditorAction, { type: Type }>,
): Outcome => HANDLERS[action.type](project, action);

export const applyAction = (project: Project, action: EditorAction): Outcome =>
  isKnownAction(action) ? run(project, action) : assertNever(action);
