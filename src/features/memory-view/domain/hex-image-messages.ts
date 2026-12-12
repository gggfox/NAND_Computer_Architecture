import { m } from "~/i18n/paraglide/messages";
import { assertNever } from "~/shared/assert-never";

import type { HexImageError } from "./hex-image";

type Messages = {
  readonly [Type in HexImageError["type"]]: (
    failure: Extract<HexImageError, { type: Type }>,
  ) => string;
};

const KILOBYTE = 1024;

const MESSAGES: Messages = {
  FileTooLarge: (failure) =>
    m.memory_load_error_too_large({ limit: failure.limit / KILOBYTE / KILOBYTE }),
  BadToken: (failure) =>
    m.memory_load_error_bad_token({ line: failure.line, token: failure.token }),
  WordTooWide: (failure) =>
    m.memory_load_error_too_wide({
      line: failure.line,
      token: failure.token,
      width: failure.wordWidth,
    }),
  AddressBeyondRom: (failure) =>
    m.memory_load_error_address({ line: failure.line, size: failure.size }),
};

const isKnownError = (failure: HexImageError): failure is HexImageError =>
  Object.hasOwn(MESSAGES, failure.type);

const sentenceOf = <Type extends HexImageError["type"]>(
  failure: Extract<HexImageError, { type: Type }>,
): string => MESSAGES[failure.type](failure);

export const messageOfHexImageError = (failure: HexImageError): string =>
  isKnownError(failure) ? sentenceOf(failure) : assertNever(failure);
