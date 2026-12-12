import type { InstanceId } from "~/shared/ids";

import type { Gesture } from "./gesture-types";
import { done, withoutOverlays } from "./interaction";
import type {
  InteractionCommand,
  InteractionContext,
  InteractionState,
  Interpreted,
} from "./interaction";
import { chipOf, hitAt } from "./interaction-hits";
import { targetChip } from "./selection";

const isMemoryPart = (context: InteractionContext, instanceId: InstanceId): boolean => {
  const kind = context.scene.circuit.instances.find((item) => item.id === instanceId)?.kind.type;
  return kind === "ram" || kind === "rom";
};

const openFor = (
  state: InteractionState,
  context: InteractionContext,
  instanceId: InstanceId | undefined,
): Interpreted =>
  instanceId !== undefined && isMemoryPart(context, instanceId)
    ? done({ ...withoutOverlays(state), memory: instanceId })
    : done(state);

/** A double-click on a RAM or ROM part opens its memory view; anywhere else it does nothing. */
export const onDoubleTap = (
  state: InteractionState,
  gesture: Extract<Gesture, { type: "doubleTap" }>,
  context: InteractionContext,
): Interpreted => openFor(state, context, chipOf(hitAt(state, context, gesture.point)));

type MemoryHandlers = {
  readonly [Type in "openMemory" | "closeMemory"]: (
    state: InteractionState,
    command: Extract<InteractionCommand, { type: Type }>,
    context: InteractionContext,
  ) => Interpreted;
};

/** The memory view commands, for the command table. */
export const MEMORY_COMMANDS: MemoryHandlers = {
  openMemory: (state, command, context) =>
    openFor(state, context, command.instanceId ?? targetChip(state)),
  closeMemory: (state) => {
    const { memory: _memory, ...rest } = state;
    return done(rest);
  },
};
