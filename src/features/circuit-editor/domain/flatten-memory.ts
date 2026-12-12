import { MEMORY_PIN, memoryPins } from "~/features/projects";
import type { MemoryPartKind, PinKey } from "~/features/projects";
import type { MemorySource, SignalRef } from "~/features/simulation";
import type { InstanceId } from "~/shared/ids";
import { ok } from "~/shared/result";
import type { Result } from "~/shared/result";

import type { Frame, NetlistSourceError, PinBit } from "./flatten-walk";

type Outcome<T> = Result<T, NetlistSourceError>;

/** The signal that drives one sink bit of the frame. */
export type SinkOf = (frame: Frame, at: PinBit) => Outcome<SignalRef>;

export interface MemoryEntry {
  readonly frame: Frame;
  readonly instanceId: InstanceId;
  readonly kind: MemoryPartKind;
}

const sinkBits = (
  sinkOf: SinkOf,
  { frame, instanceId }: MemoryEntry,
  pin: { readonly number: PinKey; readonly width: number },
): Outcome<readonly SignalRef[]> => {
  const bits: SignalRef[] = [];
  for (let bit = 0; bit < pin.width; bit += 1) {
    const driver = sinkOf(frame, { instanceId, pin: pin.number, bit });
    if (!driver.ok) {
      return driver;
    }
    bits.push(driver.value);
  }
  return ok(bits);
};

/** Resolves the signals that drive each input pin of one ROM or RAM part. */
export const resolveMemory = (sinkOf: SinkOf, entry: MemoryEntry): Outcome<MemorySource> => {
  const { kind } = entry;
  const wires = new Map<PinKey, readonly SignalRef[]>();
  for (const pin of memoryPins(kind).filter((item) => item.role === "sink")) {
    const bits = sinkBits(sinkOf, entry, pin);
    if (!bits.ok) {
      return bits;
    }
    wires.set(pin.number, bits.value);
  }
  const bitsOf = (pin: number): readonly SignalRef[] => wires.get(pin) ?? [];
  return ok({
    spec: { kind: kind.type, wordWidth: kind.wordWidth, size: kind.size },
    words: kind.words,
    address: bitsOf(MEMORY_PIN.address),
    dataIn: bitsOf(MEMORY_PIN.dataIn),
    write: bitsOf(MEMORY_PIN.write)[0],
    clock: bitsOf(MEMORY_PIN.clock)[0],
  });
};
