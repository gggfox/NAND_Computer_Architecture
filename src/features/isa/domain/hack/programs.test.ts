import { describe, expect, it } from "vitest";

import { hackIsa } from "./hack";
import { bin, MAX_PROGRAM, MAX_WORDS, SUM_PROGRAM, SUM_WORDS, words } from "./hack.fixtures";

const roundTrip = (image: readonly number[]): readonly number[] => {
  const text = image
    .map((word) => {
      const line = hackIsa.disassemble(word);
      return line.ok ? line.value : "?";
    })
    .join("\n");
  return words(text);
};

describe("hack assemble: full programs", () => {
  it("assembles the sum program word for word", () => {
    expect(words(SUM_PROGRAM)).toEqual(SUM_WORDS.map((bits) => bin(bits)));
  });

  it("assembles the max program word for word", () => {
    expect(words(MAX_PROGRAM)).toEqual(MAX_WORDS.map((bits) => bin(bits)));
  });

  it("round trips whole programs through disassemble and assemble", () => {
    for (const program of [SUM_PROGRAM, MAX_PROGRAM]) {
      const image = words(program);
      expect(roundTrip(image)).toEqual(image);
    }
  });
});
