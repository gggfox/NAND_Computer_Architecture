import { m } from "~/i18n/paraglide/messages";

import type { MemoryTestFailure, MemoryTestPhase } from "./memory-test";

const PHASES = {
  write: () => m.memory_test_phase_write(),
  read: () => m.memory_test_phase_read(),
  "no-load": () => m.memory_test_phase_no_load(),
  neighbour: () => m.memory_test_phase_neighbour(),
} satisfies Record<MemoryTestPhase, () => string>;

export const memoryTestFailureMessage = (failure: MemoryTestFailure): string => {
  if (failure.type === "MissingPins") {
    return m.memory_test_missing_pins({ pins: failure.missing.join(", ") });
  }
  if (failure.type === "WrongWidth") {
    return m.memory_test_wrong_width({ pin: failure.pin, bits: failure.expected });
  }
  if (failure.type === "NotRunnable") {
    return m.memory_test_not_runnable();
  }
  const phase = PHASES[failure.phase]();
  return failure.type === "Unstable"
    ? m.memory_test_unstable({ phase, address: failure.address })
    : m.memory_test_mismatch({
        phase,
        address: failure.address,
        expected: failure.expected,
        actual: failure.actual,
      });
};
