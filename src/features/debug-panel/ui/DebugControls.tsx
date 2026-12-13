import type { ReactNode } from "react";

import type { Isa } from "~/features/isa";
import { m } from "~/i18n/paraglide/messages";
import { Button, StatusMessages } from "~/shared/ui";

import { disassembleRom } from "../domain/disassembly";
import type { RomWord } from "../domain/disassembly";
import { hexOf } from "../domain/registers";
import type { DebugIsa } from "../domain/registers";
import type { RunState, Stop, StopReason } from "../domain/run-control";
import { DisassemblyList } from "./DisassemblyList";
import { useRunControl } from "./use-run-control";
import type { RunControlInput } from "./use-run-control";

import styles from "./DebugPanel.module.css";

export interface DebugControlsProps extends RunControlInput {
  readonly isa: DebugIsa & Pick<Isa<unknown>, "disassemble">;
  /** The ROM words of the open chip; undefined when the chip has no ROM. */
  readonly words: readonly RomWord[] | undefined;
  /** The program counter at the last render. */
  readonly pc: number | undefined;
}

const ADDRESS_BITS = 16;

const STOP_MESSAGES: Readonly<Record<StopReason, (address: string, isa: string) => string>> = {
  breakpoint: (address) => m.debug_stopped_breakpoint({ address }),
  pause: (address) => m.debug_stopped_pause({ address }),
  step: (address) => m.debug_stopped_step({ address }),
  limit: (address) => m.debug_stopped_limit({ address }),
  stalled: (_address, isa) => m.debug_stopped_stalled({ isa }),
};

const stopMessage = ({ reason, pc }: Stop, isa: DebugIsa): string =>
  STOP_MESSAGES[reason](pc === undefined ? "-" : hexOf(pc, ADDRESS_BITS), isa.name);

const announcement = (state: RunState, isa: DebugIsa): readonly string[] => {
  if (state.mode === "running") {
    return [m.debug_running()];
  }
  return state.mode === "paused" && state.stop !== undefined ? [stopMessage(state.stop, isa)] : [];
};

/** The program counter, the disassembly list, the breakpoints and the step controls (ADR 60). */
export function DebugControls({
  isa,
  words,
  pc,
  ...input
}: Readonly<DebugControlsProps>): ReactNode {
  const control = useRunControl(input);
  const busy = control.state.mode !== "paused";
  const ready = pc !== undefined && words !== undefined;
  const disassembly = words === undefined ? undefined : disassembleRom(isa, words);
  return (
    <section aria-labelledby="debug-program" className={styles.section}>
      <h3 id="debug-program" className={styles.heading}>
        {m.debug_program_title()}
      </h3>
      <p className={styles.counter}>
        {pc === undefined
          ? m.debug_pc_unknown()
          : m.debug_pc_value({ address: hexOf(pc, ADDRESS_BITS) })}
      </p>
      <div className={styles.buttons}>
        <Button isDisabled={!ready || busy} onPress={control.handleStep}>
          {m.debug_step()}
        </Button>
        <Button isDisabled={!ready || busy} onPress={control.handleRun}>
          {m.debug_run()}
        </Button>
        <Button isDisabled={!busy} onPress={control.handlePause}>
          {m.debug_pause()}
        </Button>
      </div>
      <StatusMessages messages={announcement(control.state, isa)} />
      {disassembly === undefined || disassembly.lines.length === 0 ? (
        <p>{m.debug_no_program()}</p>
      ) : (
        <>
          <DisassemblyList
            lines={disassembly.lines}
            addressWidth={ADDRESS_BITS}
            pc={pc}
            breakpoints={control.breakpoints}
            onToggle={control.handleToggle}
          />
          {disassembly.truncated ? <p>{m.debug_truncated()}</p> : undefined}
        </>
      )}
    </section>
  );
}
