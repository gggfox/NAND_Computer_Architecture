import type { ReactNode } from "react";
import { Label, Text, TextArea as AriaTextArea, TextField } from "react-aria-components";

import styles from "./TextInput.module.css";

interface TextAreaProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** A hint under the field, read out with it. */
  readonly description?: string | undefined;
  readonly rows?: number;
}

const DEFAULT_ROWS = 6;

export function TextArea({
  label,
  value,
  onChange,
  description,
  rows = DEFAULT_ROWS,
}: Readonly<TextAreaProps>): ReactNode {
  return (
    <TextField className={styles.field} value={value} onChange={onChange}>
      <Label className={styles.label}>{label}</Label>
      <AriaTextArea className={styles.area} rows={rows} spellCheck={false} />
      {description === undefined ? undefined : (
        <Text slot="description" className={styles.description}>
          {description}
        </Text>
      )}
    </TextField>
  );
}
