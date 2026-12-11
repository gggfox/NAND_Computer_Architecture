import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

const PLACEHOLDER = /\{[A-Za-z_]\w*\}/gu;

type Messages = Readonly<Record<string, string>>;

const load = (locale: string): Messages => {
  const parsed: unknown = JSON.parse(readFileSync(`messages/${locale}.json`, "utf-8"));
  if (typeof parsed !== "object" || parsed === null) {
    throw new TypeError(`messages/${locale}.json is not an object`);
  }
  const messages: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value !== "string") {
      throw new TypeError(`messages/${locale}.json: ${key} is not a string`);
    }
    messages[key] = value;
  }
  return messages;
};

const compareText = (first: string, second: string): number => first.localeCompare(second);

const placeholders = (text: string): string =>
  (text.match(PLACEHOLDER) ?? []).toSorted(compareText).join(",");

const isKey = (key: string): boolean => !key.startsWith("$");

const missingKeys = (base: Messages, other: Messages): readonly string[] =>
  Object.keys(base).filter((key) => isKey(key) && !(key in other));

const placeholderMismatches = (base: Messages, other: Messages): readonly string[] =>
  Object.keys(base).filter(
    (key) => isKey(key) && placeholders(base[key] ?? "") !== placeholders(other[key] ?? ""),
  );

const enMessages = load("en");
const esMessages = load("es");

describe("message key parity", () => {
  test("missingKeys reports a key that a locale lacks", () => {
    expect(missingKeys({ first: "A", second: "B" }, { first: "A" })).toEqual(["second"]);
  });

  test("es has every key of en", () => {
    expect(missingKeys(enMessages, esMessages)).toEqual([]);
  });

  test("en has every key of es", () => {
    expect(missingKeys(esMessages, enMessages)).toEqual([]);
  });

  test("each key uses the same placeholders in en and es", () => {
    expect(placeholderMismatches(enMessages, esMessages)).toEqual([]);
  });
});
