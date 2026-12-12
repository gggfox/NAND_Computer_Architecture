import { readdirSync } from "node:fs";

import { describe, expect, test } from "vitest";

const ADR_DIR = "docs/adr";
const ADR_FILE = /^(?<number>\d{4})-.+\.md$/u;

const numbers = readdirSync(ADR_DIR)
  .map((name) => ADR_FILE.exec(name)?.groups?.["number"])
  .filter((value): value is string => value !== undefined);

describe("ADR files", () => {
  test("have at least one numbered file", () => {
    expect(numbers.length).toBeGreaterThan(0);
  });

  test("use each number once", () => {
    const duplicates = numbers.filter((value, index) => numbers.indexOf(value) !== index);
    expect(duplicates).toEqual([]);
  });
});
