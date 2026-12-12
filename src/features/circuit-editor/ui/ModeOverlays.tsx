import type { ReactNode, RefObject } from "react";

import type { EditorSession } from "../application/editor-session";
import { DialogOverlays } from "./DialogOverlays";
import { RefusalNotice } from "./RefusalNotice";
import { SelectionBar } from "./SelectionBar";
import { SuggestionsBar } from "./SuggestionsBar";

/**
 * What the interaction state opens over the canvas: the refusal notice, the selection and suggestions bars, and the
 * keyboard help, Array and memory view dialogs.
 */
export function ModeOverlays({
  session,
  hostRef,
}: {
  readonly session: EditorSession;
  readonly hostRef: RefObject<HTMLElement | null>;
}): ReactNode {
  return (
    <>
      <RefusalNotice session={session} />
      <SelectionBar session={session} hostRef={hostRef} />
      <SuggestionsBar session={session} hostRef={hostRef} />
      <DialogOverlays session={session} hostRef={hostRef} />
    </>
  );
}
