import { useState } from "react";
import type { ReactNode } from "react";

import { m } from "~/i18n/paraglide/messages";
import { Button, Sheet, useMediaQuery } from "~/shared/ui";

import type { DebugIsa } from "../domain/registers";
import { RegisterView } from "./RegisterView";

import styles from "./DebugPanel.module.css";

export interface DebugPanelProps {
  readonly isa: DebugIsa;
  readonly probes: ReadonlyMap<string, number>;
  /** The memory table: a `MemoryContent` of `memory-view`. None shows a note instead. */
  readonly memory?: ReactNode;
  /** Where the program counter and the step controls go. */
  readonly controls?: ReactNode;
}

const PHONE = "(width < 640px)";

function MemorySection({ memory }: Readonly<Pick<DebugPanelProps, "memory">>): ReactNode {
  return (
    <section aria-labelledby="debug-memory" className={styles.section}>
      <h3 id="debug-memory" className={styles.heading}>
        {m.debug_memory_title()}
      </h3>
      {memory ?? <p>{m.debug_no_memory()}</p>}
    </section>
  );
}

function Body({ isa, probes, memory, controls }: Readonly<DebugPanelProps>): ReactNode {
  return (
    <div className={styles.body}>
      <RegisterView isa={isa} probes={probes} />
      <MemorySection memory={memory} />
      <div data-debug-slot="controls">{controls}</div>
    </div>
  );
}

/**
 * The debug panel (ADR 60): a button that opens registers and memory. On a phone it is a bottom
 * sheet; on a wide screen it is a section in the side panel.
 */
export function DebugPanel({
  isa,
  probes,
  memory,
  controls,
}: Readonly<DebugPanelProps>): ReactNode {
  const [open, setOpen] = useState(false);
  const phone = useMediaQuery(PHONE);
  const title = m.debug_title();
  return (
    <section aria-label={title} className={styles.panel}>
      <Button
        variant="quiet"
        aria-expanded={open}
        onPress={() => {
          setOpen(!open);
        }}
      >
        {open ? m.debug_hide() : m.debug_show()}
      </Button>
      {open && phone ? (
        <Sheet
          title={title}
          isOpen
          onClose={() => {
            setOpen(false);
          }}
        >
          <Body isa={isa} probes={probes} memory={memory} controls={controls} />
        </Sheet>
      ) : undefined}
      {open && !phone ? (
        <Body isa={isa} probes={probes} memory={memory} controls={controls} />
      ) : undefined}
    </section>
  );
}
