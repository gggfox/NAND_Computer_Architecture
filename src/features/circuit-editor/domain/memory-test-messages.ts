import { m } from "~/i18n/paraglide/messages";
import { assertNever } from "~/shared/assert-never";

import type { MemoryTestFailure, MemoryTestPhase } from "./memory-test";

const PHASES = {
  write: () => m.memory_test_phase_write(),
  read: () => m.memory_test_phase_read(),
  "no-load": () => m.memory_test_phase_no_load(),
  neighbour: () => m.memory_test_phase_neighbour(),
} satisfies Record<MemoryTestPhase, () => string>;

export const memoryTestFailureMessage = (failure: MemoryTestFailure): string => {
  switch (failure.type) {
    case "MissingPins": {
      return m.memory_test_missing_pins({ pins: failure.missing.join(", ") });
    }
    case "WrongWidth": {
      return m.memory_test_wrong_width({ pin: failure.pin, bits: failure.expected });
    }
    case "NotRunnable": {
      return m.memory_test_not_runnable();
    }
    case "Unstable": {
      return m.memory_test_unstable({
        phase: PHASES[failure.phase](),
        address: failure.address,
      });
    }
    case "Mismatch": {
      return m.memory_test_mismatch({
        phase: PHASES[failure.phase](),
        address: failure.address,
        expected: failure.expected,
        actual: failure.actual,
      });
    }
    default: {
      return assertNever(failure);
    }
  }
};
