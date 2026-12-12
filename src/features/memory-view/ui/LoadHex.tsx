import { useState } from "react";
import type { ReactNode } from "react";

import type { MemoryWord } from "~/features/simulation";
import { m } from "~/i18n/paraglide/messages";
import { FileButton, StatusMessages } from "~/shared/ui";

import { MAX_HEX_IMAGE_BYTES, parseHexImage } from "../domain/hex-image";
import type { HexImageError } from "../domain/hex-image";
import { messageOfHexImageError } from "../domain/hex-image-messages";

import styles from "./MemoryView.module.css";

const HEX_FILE_TYPES = [".hex", ".txt", ".mem", "text/plain"];

interface LoadHexProps {
  readonly wordWidth: number;
  readonly size: number;
  readonly onLoad: (words: readonly MemoryWord[]) => void;
}

const tooLarge = (bytes: number): HexImageError => ({
  type: "FileTooLarge",
  bytes,
  limit: MAX_HEX_IMAGE_BYTES,
});

export function LoadHex({ wordWidth, size, onLoad }: Readonly<LoadHexProps>): ReactNode {
  const [status, setStatus] = useState<string>("");
  const load = async (file: File): Promise<void> => {
    if (file.size > MAX_HEX_IMAGE_BYTES) {
      setStatus(messageOfHexImageError(tooLarge(file.size)));
      return;
    }
    const parsed = parseHexImage(await file.text(), wordWidth, size);
    if (parsed.ok) {
      setStatus(m.memory_load_done({ count: parsed.value.length, name: file.name }));
      onLoad(parsed.value);
    } else {
      setStatus(messageOfHexImageError(parsed.error));
    }
  };
  return (
    <div className={styles.load}>
      <FileButton
        acceptedFileTypes={HEX_FILE_TYPES}
        variant="quiet"
        onSelect={(file) => {
          void load(file);
        }}
      >
        {m.memory_load_button()}
      </FileButton>
      <StatusMessages messages={status === "" ? [] : [status]} />
    </div>
  );
}
