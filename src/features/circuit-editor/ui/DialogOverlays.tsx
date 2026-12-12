import type { ReactNode, RefObject } from "react";
import { useStore } from "zustand";

import type { EditorSession } from "../application/editor-session";
import type { InteractionCommand } from "../domain/interaction";
import { ArrayDialog } from "./ArrayDialog";
import { KeyboardHelp } from "./KeyboardHelp";
import { MemoryPartDialog } from "./MemoryPartDialog";
import { useFocusHostOnClose } from "./use-focus-host";

const sendCommand = (session: EditorSession, command: InteractionCommand): void => {
  session.interaction.store.getState().send({ type: "command", command });
};

/** The dialogs the interaction state opens over the canvas: Array, memory view and keyboard help. */
export function DialogOverlays({
  session,
  hostRef,
}: {
  readonly session: EditorSession;
  readonly hostRef: RefObject<HTMLElement | null>;
}): ReactNode {
  const help = useStore(session.interaction.store, (state) => state.help);
  const arraying = useStore(session.interaction.store, (state) => state.arraying);
  const memory = useStore(session.interaction.store, (state) => state.memory);
  useFocusHostOnClose(arraying === true, hostRef);
  useFocusHostOnClose(memory !== undefined, hostRef);
  return (
    <>
      {arraying === true ? (
        <ArrayDialog
          onArray={(request) => {
            sendCommand(session, { type: "array", request });
          }}
          onClose={() => {
            sendCommand(session, { type: "hideArray" });
          }}
        />
      ) : undefined}
      <MemoryPartDialog session={session} />
      {help === true ? (
        <KeyboardHelp
          onClose={() => {
            sendCommand(session, { type: "hideHelp" });
          }}
        />
      ) : undefined}
    </>
  );
}
