import { useState } from "react";
import type { ReactNode } from "react";

import { m } from "~/i18n/paraglide/messages";
import { TextInput } from "~/shared/ui";

import { hexDigits, parseHex } from "../domain/hex";

interface ValueCellProps {
  readonly label: string;
  readonly value: number;
  readonly wordWidth: number;
  readonly onCommit: (value: number) => void;
}

const BINARY = 2;
const BITS_PER_DIGIT = 4;

const fits = (value: number, wordWidth: number): boolean => value < BINARY ** wordWidth;

/** One word as hex text. Enter or leaving the field saves it; Escape puts the old word back. */
export function ValueCell({
  label,
  value,
  wordWidth,
  onCommit,
}: Readonly<ValueCellProps>): ReactNode {
  const [draft, setDraft] = useState<string | undefined>();
  const [invalid, setInvalid] = useState(false);
  const revert = (): void => {
    setDraft(undefined);
    setInvalid(false);
  };
  const commit = (): void => {
    if (draft === undefined) {
      return;
    }
    const parsed = parseHex(draft);
    if (parsed.ok && fits(parsed.value, wordWidth)) {
      onCommit(parsed.value);
      revert();
    } else {
      setInvalid(true);
    }
  };
  return (
    <TextInput
      label={label}
      isLabelHidden
      value={draft ?? hexDigits(value, wordWidth)}
      onChange={setDraft}
      onEnter={commit}
      onBlur={commit}
      onEscape={revert}
      errorMessage={
        invalid
          ? m.memory_error_value({ digits: Math.ceil(wordWidth / BITS_PER_DIGIT) })
          : undefined
      }
    />
  );
}
