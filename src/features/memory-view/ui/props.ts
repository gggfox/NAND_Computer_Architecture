import type { MemorySpec, MemoryWord } from "~/features/simulation";

export interface MemoryViewProps {
  readonly title: string;
  readonly spec: MemorySpec;
  /** Every word that is not 0. Pass a new array when a word changes. */
  readonly words: readonly MemoryWord[];
  readonly lastRead: number | undefined;
  readonly lastWrite: number | undefined;
  readonly onEdit: (address: number, value: number) => void;
  /** Replaces every word. Only a ROM offers the hex file loader, so a RAM leaves this unset. */
  readonly onLoadWords?: ((words: readonly MemoryWord[]) => void) | undefined;
  readonly onClose: () => void;
}
