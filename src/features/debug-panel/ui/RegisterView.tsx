import type { ReactNode } from "react";

import { m } from "~/i18n/paraglide/messages";

import { hexOf, readRegisters } from "../domain/registers";
import type { DebugIsa, RegisterRow } from "../domain/registers";

import styles from "./DebugPanel.module.css";

interface RegisterViewProps {
  readonly isa: DebugIsa;
  /** The live value of each tagged chip, by probe name. */
  readonly probes: ReadonlyMap<string, number>;
}

function Row({ row }: Readonly<{ row: RegisterRow }>): ReactNode {
  const { value, width } = row;
  return (
    <tr>
      <th scope="row">{row.name}</th>
      <td>{value === undefined ? m.debug_not_tagged() : hexOf(value, width)}</td>
      <td>{value ?? m.debug_not_tagged()}</td>
    </tr>
  );
}

function Header(): ReactNode {
  return (
    <tr>
      <th scope="col">{m.debug_column_register()}</th>
      <th scope="col">{m.debug_column_hex()}</th>
      <th scope="col">{m.debug_column_decimal()}</th>
    </tr>
  );
}

function Table({ rows }: Readonly<{ rows: readonly RegisterRow[] }>): ReactNode {
  return (
    <table className={styles.table}>
      <thead>
        <Header />
      </thead>
      <tbody>
        {rows.map((row) => (
          <Row key={row.name} row={row} />
        ))}
      </tbody>
    </table>
  );
}

/** One row for each register of the ISA, and a message that names each required probe not tagged. */
export function RegisterView({ isa, probes }: Readonly<RegisterViewProps>): ReactNode {
  const { rows, missing } = readRegisters(isa, probes);
  return (
    <section aria-labelledby="debug-registers" className={styles.section}>
      <h3 id="debug-registers" className={styles.heading}>
        {m.debug_registers_title({ isa: isa.name })}
      </h3>
      <Table rows={rows} />
      <output className={styles.missing}>
        {missing.length === 0 ? "" : m.debug_missing_probes({ names: missing.join(", ") })}
      </output>
    </section>
  );
}
