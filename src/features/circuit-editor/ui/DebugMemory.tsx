import type { ReactNode } from "react";
import { useStore } from "zustand";

import { MemoryContent } from "~/features/memory-view";
import { m } from "~/i18n/paraglide/messages";

import type { EditorSession } from "../application/editor-session";
import { firstMemoryOf, memoryPropsOf } from "./memory-props";

export function DebugMemory({ session }: { readonly session: EditorSession }): ReactNode {
  const editor = useStore(session.editor);
  const instanceId = firstMemoryOf(editor);
  const props = instanceId === undefined ? undefined : memoryPropsOf(editor, instanceId);
  return props === undefined ? (
    <p>{m.debug_no_memory()}</p>
  ) : (
    <MemoryContent
      title={props.title}
      spec={props.spec}
      words={props.words}
      lastRead={props.lastRead}
      lastWrite={props.lastWrite}
      onEdit={props.onEdit}
      onLoadWords={props.onLoadWords}
    />
  );
}
