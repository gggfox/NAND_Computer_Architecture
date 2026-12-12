import { useState } from "react";
import type { ReactNode } from "react";

import type { EditorSession } from "~/features/circuit-editor";
import { m } from "~/i18n/paraglide/messages";
import { Button, Select, StatusMessages, TextArea } from "~/shared/ui";

import { COMPARABLE_ISAS } from "../domain/compare-isa";
import { runCompare, runMessage } from "../domain/run-compare";
import type { RunResult } from "../domain/run-compare";

import styles from "./ComparePanel.module.css";

export interface ComparePanelProps {
  readonly session: EditorSession;
}

const ISA_OPTIONS = COMPARABLE_ISAS.map((isa) => ({ id: isa.name, label: isa.name }));

function CompareForm({ session }: Readonly<ComparePanelProps>): ReactNode {
  const [isaName, setIsaName] = useState(ISA_OPTIONS[0]?.id ?? "");
  const [text, setText] = useState("");
  const [result, setResult] = useState<RunResult | undefined>();
  const compare = (): void => {
    const isa = COMPARABLE_ISAS.find((item) => item.name === isaName);
    if (isa !== undefined) {
      const { history, chipId, inputs } = session.editor.getState();
      setResult(runCompare({ project: history.present, chipId, inputs, isa, text }));
    }
  };
  return (
    <>
      <Select
        label={m.compare_isa_label()}
        options={ISA_OPTIONS}
        value={isaName}
        onChange={setIsaName}
      />
      <TextArea
        label={m.compare_program_label()}
        description={m.compare_program_hint()}
        value={text}
        onChange={setText}
      />
      <Button onPress={compare}>{m.compare_run()}</Button>
      <StatusMessages messages={result === undefined ? [] : [runMessage(result)]} />
    </>
  );
}

export function ComparePanel({ session }: Readonly<ComparePanelProps>): ReactNode {
  const [expanded, setExpanded] = useState(false);
  return (
    <section aria-labelledby="compare-heading" className={styles.panel}>
      <h2 id="compare-heading" className={styles.heading}>
        <Button
          variant="quiet"
          aria-expanded={expanded}
          onPress={() => {
            setExpanded(!expanded);
          }}
        >
          {m.compare_heading()}
        </Button>
      </h2>
      {expanded ? <CompareForm session={session} /> : undefined}
    </section>
  );
}
