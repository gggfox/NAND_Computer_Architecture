import { describe, expect, test } from "vitest";

import type { HexImageError } from "./hex-image";
import { messageOfHexImageError } from "./hex-image-messages";

describe("messageOfHexImageError", () => {
  test.each<[HexImageError, string]>([
    [{ type: "FileTooLarge", bytes: 2_000_000, limit: 1_048_576 }, "1 MB"],
    [{ type: "BadToken", line: 7, token: "zz" }, "Line 7"],
    [{ type: "WordTooWide", line: 3, token: "10000", wordWidth: 16 }, "16 bits"],
    [{ type: "AddressBeyondRom", line: 9, size: 32 }, "32 words"],
  ])("names the detail of %j", (failure, part) => {
    expect(messageOfHexImageError(failure)).toContain(part);
  });
});
