import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useStore } from "zustand";

import { m } from "~/i18n/paraglide/messages";
import { Button, Select } from "~/shared/ui";

import type { EditorSession } from "../application/editor-session";
import { openCircuit } from "../application/editor-store";
import { pinChoices, pinTargetKey } from "../domain/probe-choices";
import { useProbeTags } from "./use-probes";

import styles from "./ProbesPanel.module.css";

const NONE = "none";

export interface ProbesPanelProps {
  readonly session: EditorSession;
  readonly names: readonly string[];
}

function ProbeSelects({ session, names }: Readonly<ProbesPanelProps>): ReactNode {
  const circuit = useStore(session.editor, openCircuit);
  const tags = useProbeTags(session);
  const project = useStore(session.editor, (state) => state.history.present);
  const choices = useMemo(() => pinChoices(project, circuit), [project, circuit]);
  const options = useMemo(
    () => [
      { id: NONE, label: m.probes_none() },
      ...choices.map(({ key, label }) => ({ id: key, label })),
    ],
    [choices],
  );
  const choose = (name: string, key: string): void => {
    const { chipId, dispatch } = session.editor.getState();
    const target = choices.find((choice) => choice.key === key)?.target;
    dispatch(
      target === undefined
        ? { type: "setProbe", chipId, name }
        : { type: "setProbe", chipId, name, target },
    );
  };
  return names.map((name) => {
    const tag = tags.find((item) => item.name === name);
    return (
      <Select
        key={name}
        label={m.probes_pin_label({ name })}
        options={options}
        value={tag === undefined ? NONE : pinTargetKey(tag)}
        onChange={(key) => {
          choose(name, key);
        }}
      />
    );
  });
}

export function ProbesPanel({ session, names }: Readonly<ProbesPanelProps>): ReactNode {
  const [expanded, setExpanded] = useState(false);
  return (
    <section aria-labelledby="probes-heading" className={styles.panel}>
      <h2 id="probes-heading" className={styles.heading}>
        <Button
          variant="quiet"
          aria-expanded={expanded}
          onPress={() => {
            setExpanded(!expanded);
          }}
        >
          {m.probes_heading()}
        </Button>
      </h2>
      {expanded ? <ProbeSelects session={session} names={names} /> : undefined}
    </section>
  );
}
