import { useState } from "react";
import type { ReactNode } from "react";

import type { MemorySpec } from "~/features/simulation";
import { m } from "~/i18n/paraglide/messages";
import { Button, ModalDialog, StatusMessages, TextInput } from "~/shared/ui";

import { parseHex } from "../domain/hex";
import { pageAt, pageOf } from "../domain/pages";
import { LoadHex } from "./LoadHex";
import { MemoryTable } from "./MemoryTable";
import type { MemoryViewProps } from "./props";

import styles from "./MemoryView.module.css";

const kindOf = (spec: MemorySpec): string =>
  spec.kind === "ram" ? m.memory_kind_ram() : m.memory_kind_rom();

function GoTo({ size, onGo }: Readonly<{ size: number; onGo: (page: number) => void }>): ReactNode {
  const [text, setText] = useState("");
  const [invalid, setInvalid] = useState(false);
  const go = (): void => {
    const parsed = parseHex(text);
    setInvalid(!parsed.ok);
    if (parsed.ok) {
      onGo(pageOf(parsed.value, size));
    }
  };
  return (
    <div className={styles.goto}>
      <TextInput
        label={m.memory_goto_label()}
        value={text}
        onChange={setText}
        onEnter={go}
        errorMessage={invalid ? m.memory_error_not_hex() : undefined}
      />
      <Button variant="quiet" onPress={go}>
        {m.memory_goto_button()}
      </Button>
    </div>
  );
}

export type MemoryContentProps = Omit<MemoryViewProps, "onClose">;

/** The summary, table, pager and go-to field of a memory. The dialog and the debug panel share it. */
export function MemoryContent(props: Readonly<MemoryContentProps>): ReactNode {
  const { title, spec, lastWrite, lastRead } = props;
  const [page, setPage] = useState(pageOf(lastWrite ?? lastRead ?? 0, spec.size));
  const { index, count } = pageAt(page, spec.size);
  return (
    <>
      <p className={styles.summary}>
        {m.memory_summary({ kind: kindOf(spec), size: spec.size, width: spec.wordWidth })}
      </p>
      <MemoryTable
        title={title}
        spec={spec}
        words={props.words}
        lastRead={lastRead}
        lastWrite={lastWrite}
        onEdit={props.onEdit}
        page={index}
      />
      <nav className={styles.pager} aria-label={m.memory_pager_label()}>
        <Button
          variant="quiet"
          isDisabled={index === 0}
          onPress={() => {
            setPage(index - 1);
          }}
        >
          {m.memory_previous()}
        </Button>
        <span aria-hidden="true">{m.memory_page({ page: index + 1, count })}</span>
        <Button
          variant="quiet"
          isDisabled={index === count - 1}
          onPress={() => {
            setPage(index + 1);
          }}
        >
          {m.memory_next()}
        </Button>
      </nav>
      {props.onLoadWords === undefined ? undefined : (
        <LoadHex wordWidth={spec.wordWidth} size={spec.size} onLoad={props.onLoadWords} />
      )}
      <GoTo size={spec.size} onGo={setPage} />
      <StatusMessages messages={[m.memory_page({ page: index + 1, count })]} />
    </>
  );
}

export function MemoryView(props: Readonly<MemoryViewProps>): ReactNode {
  const { title, onClose } = props;
  return (
    <ModalDialog title={m.memory_title({ name: title })} onClose={onClose}>
      <MemoryContent
        title={title}
        spec={props.spec}
        words={props.words}
        lastRead={props.lastRead}
        lastWrite={props.lastWrite}
        onEdit={props.onEdit}
        onLoadWords={props.onLoadWords}
      />
      <Button onPress={onClose}>{m.dialog_close()}</Button>
    </ModalDialog>
  );
}
