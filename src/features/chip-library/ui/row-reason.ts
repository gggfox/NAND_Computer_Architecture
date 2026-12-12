import { editorErrorMessage } from "~/features/circuit-editor";
import { m } from "~/i18n/paraglide/messages";

import type { LibraryNode } from "../domain/library-tree";
import { canPlaceRow } from "../domain/placement";

export const reasonOf = (node: LibraryNode): string | undefined => {
  if (node.type === "part" && node.locked) {
    return m.memory_locked_hint();
  }
  const placeable = canPlaceRow(node);
  return placeable.ok ? undefined : editorErrorMessage(placeable.error);
};
