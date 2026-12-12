import { useState } from "react";
import type { ReactNode } from "react";
import { useStore } from "zustand";

import { isMemoryUnlocked } from "~/features/projects";
import { m } from "~/i18n/paraglide/messages";
import { Button, ModalDialog } from "~/shared/ui";

import type { EditorSession } from "../application/editor-session";
import { runMemoryTest } from "../domain/memory-test";
import { memoryTestFailureMessage } from "../domain/memory-test-messages";

import styles from "./ChipDialogs.module.css";

type Outcome =
  | { readonly kind: "idle" }
  | { readonly kind: "passed"; readonly words: number }
  | { readonly kind: "failed"; readonly message: string };

const IDLE: Outcome = { kind: "idle" };

function OutcomeText({ outcome }: { readonly outcome: Outcome }): ReactNode {
  if (outcome.kind === "passed") {
    return <output>{m.memory_test_passed({ words: outcome.words })}</output>;
  }
  return outcome.kind === "failed" ? <p role="alert">{outcome.message}</p> : undefined;
}

interface Props {
  readonly session: EditorSession;
  readonly onClose: () => void;
}

function Body({ session, onClose }: Props): ReactNode {
  const [outcome, setOutcome] = useState<Outcome>(IDLE);
  const unlocked = useStore(session.editor, (state) => isMemoryUnlocked(state.history.present));
  const run = (): void => {
    const { history, chipId, unlockMemory } = session.editor.getState();
    const result = runMemoryTest(history.present, chipId);
    if (result.ok) {
      unlockMemory();
      setOutcome({ kind: "passed", words: result.value.words });
    } else {
      setOutcome({ kind: "failed", message: memoryTestFailureMessage(result.error) });
    }
  };
  return (
    <div className={styles.form}>
      <p>{m.memory_test_intro()}</p>
      {unlocked ? <p>{m.memory_test_unlocked()}</p> : undefined}
      <OutcomeText outcome={outcome} />
      <div className={styles.actions}>
        <Button variant="quiet" onPress={onClose}>
          {m.memory_test_close()}
        </Button>
        <Button onPress={run}>{m.memory_test_run()}</Button>
      </div>
    </div>
  );
}

/** Runs the fixed memory test on the open chip; a pass unlocks the built-in memory parts (ADR 58). */
export function MemoryTestDialog({ session, onClose }: Props): ReactNode {
  return (
    <ModalDialog title={m.memory_test_title()} onClose={onClose}>
      <Body session={session} onClose={onClose} />
    </ModalDialog>
  );
}

/** The toolbar button, with the dialog it opens. */
export function MemoryTestButton({ session }: { readonly session: EditorSession }): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="quiet"
        onPress={() => {
          setOpen(true);
        }}
      >
        {m.memory_test_open()}
      </Button>
      {open ? (
        <MemoryTestDialog
          session={session}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : undefined}
    </>
  );
}
