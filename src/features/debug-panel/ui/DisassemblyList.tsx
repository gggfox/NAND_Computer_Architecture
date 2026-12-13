import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import { m } from "~/i18n/paraglide/messages";
import { ToggleButton } from "~/shared/ui";

import type { DisassemblyLine } from "../domain/disassembly";
import { hexOf } from "../domain/registers";

import styles from "./DebugPanel.module.css";

interface DisassemblyListProps {
  readonly lines: readonly DisassemblyLine[];
  readonly addressWidth: number;
  readonly pc: number | undefined;
  readonly breakpoints: readonly number[];
  readonly onToggle: (address: number) => void;
}

function Line({
  line,
  addressWidth,
  current,
  breakpoint,
  onToggle,
}: Readonly<{
  line: DisassemblyLine;
  addressWidth: number;
  current: boolean;
  breakpoint: boolean;
  onToggle: (address: number) => void;
}>): ReactNode {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (current) {
      ref.current?.scrollIntoView({ block: "nearest" });
    }
  }, [current]);
  return (
    <li ref={ref} aria-current={current ? "step" : undefined} className={styles.line}>
      <ToggleButton
        isSelected={breakpoint}
        onChange={() => {
          onToggle(line.address);
        }}
      >
        <span className={styles.mark}>{breakpoint ? m.debug_breakpoint_mark() : ""}</span>
        <span className={styles.mark}>{current ? m.debug_pc_mark() : ""}</span>
        <span className={styles.address}>{hexOf(line.address, addressWidth)}</span>
        <span>{line.text ?? m.debug_invalid_word({ word: line.word })}</span>
      </ToggleButton>
    </li>
  );
}

/**
 * One toggle button for each ROM address. Pressing a line, or `Enter` or `Space` on it, sets or
 * clears a breakpoint. The line at the program counter shows the text mark "PC".
 */
export function DisassemblyList({
  lines,
  addressWidth,
  pc,
  breakpoints,
  onToggle,
}: Readonly<DisassemblyListProps>): ReactNode {
  return (
    <ol className={styles.lines} aria-label={m.debug_disassembly_title()}>
      {lines.map((line) => (
        <Line
          key={line.address}
          line={line}
          addressWidth={addressWidth}
          current={line.address === pc}
          breakpoint={breakpoints.includes(line.address)}
          onToggle={onToggle}
        />
      ))}
    </ol>
  );
}
