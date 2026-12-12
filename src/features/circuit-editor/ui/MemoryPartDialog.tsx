import type { ReactNode } from "react";
import { useStore } from "zustand";

import { MemoryView } from "~/features/memory-view";
import type { InstanceId } from "~/shared/ids";

import type { EditorSession } from "../application/editor-session";
import { openCircuit } from "../application/editor-store";
import { partName } from "../domain/messages";

function OpenMemory({
  session,
  instanceId,
}: {
  readonly session: EditorSession;
  readonly instanceId: InstanceId;
}): ReactNode {
  const editor = useStore(session.editor);
  const circuit = openCircuit(editor);
  const kind = circuit.instances.find((item) => item.id === instanceId)?.kind;
  if (kind?.type !== "ram" && kind?.type !== "rom") {
    return undefined;
  }
  return (
    <MemoryView
      title={partName(editor.history.present, circuit, kind)}
      spec={{ kind: kind.type, wordWidth: kind.wordWidth, size: kind.size }}
      words={kind.words}
      lastRead={undefined}
      lastWrite={undefined}
      onEdit={(address, value) => {
        editor.dispatch({
          type: "setMemoryWord",
          chipId: editor.chipId,
          instanceId,
          address,
          value,
        });
      }}
      onLoadWords={
        kind.type === "rom"
          ? (words) => {
              editor.dispatch({
                type: "loadMemoryWords",
                chipId: editor.chipId,
                instanceId,
                words,
              });
            }
          : undefined
      }
      onClose={() => {
        session.interaction.store
          .getState()
          .send({ type: "command", command: { type: "closeMemory" } });
      }}
    />
  );
}

/** The memory view of the RAM or ROM part that the interaction state names; nothing when none. */
export function MemoryPartDialog({ session }: { readonly session: EditorSession }): ReactNode {
  const open = useStore(session.interaction.store, (state) => state.memory);
  return open === undefined ? undefined : <OpenMemory session={session} instanceId={open} />;
}
