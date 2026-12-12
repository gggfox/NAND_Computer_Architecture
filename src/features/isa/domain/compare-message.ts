import { m } from "~/i18n/paraglide/messages";

import type { CompareError, CompareOutcome } from "./compare";

interface Options {
  readonly locale?: "en" | "es";
}

export const compareMessage = (outcome: CompareOutcome, options?: Options): string => {
  if (outcome.type === "Same") {
    return m.compare_same({ count: outcome.instructions }, options);
  }
  return m.compare_differs({ ...outcome.difference }, options);
};

export const compareErrorMessage = (error: CompareError, options?: Options): string => {
  if (error.type === "MissingProbe") {
    return m.compare_missing_probe({ probe: error.probe }, options);
  }
  if (error.type === "RunnerFailed") {
    return m.compare_runner_failed({ instruction: error.instruction }, options);
  }
  return m.compare_emulator_failed({ instruction: error.instruction }, options);
};
