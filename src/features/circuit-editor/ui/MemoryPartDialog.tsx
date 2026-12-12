import type { ReactNode } from "react";
import { useStore } from "zustand";

import { MemoryView } from "~/features/memory-view";
import type { InstanceId } from "~/shared/ids";

import type { EditorSession } from "../application/editor-session";
import { memoryPropsOf } from "./memory-props";

function OpenMemory({
  session,
  instanceId,
}: {
  readonly session: EditorSession;
  readonly instanceId: InstanceId;
}): ReactNode {
  const editor = useStore(session.editor);
  const props = memoryPropsOf(editor, instanceId);
  if (props === undefined) {
    return undefined;
  }
  return (
    <MemoryView
      title={props.title}
      spec={props.spec}
      words={props.words}
      lastRead={props.lastRead}
      lastWrite={props.lastWrite}
      onEdit={props.onEdit}
      onLoadWords={props.onLoadWords}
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
