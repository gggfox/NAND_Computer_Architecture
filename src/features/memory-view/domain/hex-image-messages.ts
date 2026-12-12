import { m } from "~/i18n/paraglide/messages";

import type { HexImageError } from "./hex-image";

const KILOBYTE = 1024;

export const messageOfHexImageError = (failure: HexImageError): string => {
  if (failure.type === "FileTooLarge") {
    return m.memory_load_error_too_large({ limit: failure.limit / KILOBYTE / KILOBYTE });
  }
  if (failure.type === "BadToken") {
    return m.memory_load_error_bad_token({ line: failure.line, token: failure.token });
  }
  if (failure.type === "WordTooWide") {
    return m.memory_load_error_too_wide({
      line: failure.line,
      token: failure.token,
      width: failure.wordWidth,
    });
  }
  return m.memory_load_error_address({ line: failure.line, size: failure.size });
};
