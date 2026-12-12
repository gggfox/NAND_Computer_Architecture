import type { ReactNode } from "react";

import { m } from "~/i18n/paraglide/messages";

import { hexDigits } from "../domain/hex";
import { pageAt } from "../domain/pages";
import type { MemoryViewProps } from "./props";
import { ValueCell } from "./ValueCell";

import styles from "./MemoryView.module.css";

export type MemoryTableProps = Omit<MemoryViewProps, "onClose" | "onLoadWords"> & {
  readonly page: number;
};

const markOf = (
  address: number,
  { lastRead, lastWrite }: Pick<MemoryViewProps, "lastRead" | "lastWrite">,
): string => {
  const marks = [
    address === lastRead ? m.memory_mark_read() : undefined,
    address === lastWrite ? m.memory_mark_write() : undefined,
  ];
  return marks.filter((mark) => mark !== undefined).join(", ");
};

function Row({
  address,
  addressBits,
  props,
}: Readonly<{ address: number; addressBits: number; props: MemoryTableProps }>): ReactNode {
  const { spec, words, onEdit } = props;
  const mark = markOf(address, props);
  const name = hexDigits(address, addressBits);
  return (
    <tr data-marked={mark === "" ? undefined : ""}>
      <th scope="row" className={styles.address}>
        {name}
      </th>
      <td>
        <ValueCell
          label={m.memory_value_label({ address: name })}
          value={words.find((word) => word.address === address)?.value ?? 0}
          wordWidth={spec.wordWidth}
          onCommit={(value) => {
            onEdit(address, value);
          }}
        />
      </td>
      <td className={styles.mark}>{mark}</td>
    </tr>
  );
}

function Rows({ props }: Readonly<{ props: MemoryTableProps }>): ReactNode {
  const { first, rows } = pageAt(props.page, props.spec.size);
  const addressBits = Math.max(1, Math.ceil(Math.log2(props.spec.size)));
  return (
    <tbody>
      {Array.from({ length: rows }, (_unused, offset) => (
        <Row
          key={first + offset}
          address={first + offset}
          addressBits={addressBits}
          props={props}
        />
      ))}
    </tbody>
  );
}

function HeaderRow(): ReactNode {
  return (
    <tr>
      <th scope="col">{m.memory_column_address()}</th>
      <th scope="col">{m.memory_column_value()}</th>
      <th scope="col">{m.memory_column_access()}</th>
    </tr>
  );
}

function Header({ name }: Readonly<{ name: string }>): ReactNode {
  return (
    <>
      <caption className="visually-hidden">{m.memory_table_caption({ name })}</caption>
      <thead>
        <HeaderRow />
      </thead>
    </>
  );
}

export function MemoryTable(props: Readonly<MemoryTableProps>): ReactNode {
  return (
    <table className={styles.table}>
      <Header name={props.title} />
      <Rows props={props} />
    </table>
  );
}
