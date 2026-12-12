import type { MemoryContentProps } from "~/features/memory-view";
import type { InstanceId } from "~/shared/ids";

import { openCircuit } from "../application/editor-store";
import type { EditorState } from "../application/editor-store";
import { partName } from "../domain/messages";

export const memoryPropsOf = (
  editor: EditorState,
  instanceId: InstanceId,
): MemoryContentProps | undefined => {
  const circuit = openCircuit(editor);
  const kind = circuit.instances.find((item) => item.id === instanceId)?.kind;
  if (kind?.type !== "ram" && kind?.type !== "rom") {
    return undefined;
  }
  return {
    title: partName(editor.history.present, circuit, kind),
    spec: { kind: kind.type, wordWidth: kind.wordWidth, size: kind.size },
    words: kind.words,
    lastRead: undefined,
    lastWrite: undefined,
    onEdit: (address, value) => {
      editor.dispatch({
        type: "setMemoryWord",
        chipId: editor.chipId,
        instanceId,
        address,
        value,
      });
    },
    onLoadWords:
      kind.type === "rom"
        ? (words) => {
            editor.dispatch({ type: "loadMemoryWords", chipId: editor.chipId, instanceId, words });
          }
        : undefined,
  };
};

export const firstMemoryOf = (editor: EditorState): InstanceId | undefined =>
  openCircuit(editor).instances.find((item) => item.kind.type === "ram" || item.kind.type === "rom")
    ?.id;
