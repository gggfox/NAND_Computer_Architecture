import { assert, describe, expect, it } from "vitest";

import { piece } from "~/features/projects";
import type { Project } from "~/features/projects";
import type { ChipId, InstanceId } from "~/shared/ids";

import { loadMemoryWords, placeChip, setMemoryWord } from "./circuit-edits";
import { draftOf, nandPiece, twoChips } from "./circuit-edits.fixtures";

interface Word {
  readonly address: number;
  readonly value: number;
}

const ramPiece = (words: readonly Word[] = []) =>
  piece({ type: "ram", wordWidth: 8, size: 16, words }, { x: 400, y: 0 });

const withPart = (part: ReturnType<typeof ramPiece>) => {
  const { project, host } = twoChips();
  const placed = placeChip(project, { type: "placeChip", chipId: host.id, instance: part });
  assert(placed.ok);
  return { project: placed.value, chipId: host.id };
};

const ramWords = (project: Project, chipId: ChipId, instanceId: InstanceId) => {
  const kind = draftOf(project, chipId)?.instances.find((item) => item.id === instanceId)?.kind;
  return kind?.type === "ram" ? kind.words : undefined;
};

const set = (project: Project, edit: Parameters<typeof setMemoryWord>[1]) =>
  setMemoryWord(project, edit);

describe("setMemoryWord", () => {
  it("saves only the words that are not 0, in address order", () => {
    const part = ramPiece();
    const { project, chipId } = withPart(part);
    const base = { type: "setMemoryWord", chipId, instanceId: part.id } as const;
    const first = set(project, { ...base, address: 5, value: 0xab });
    assert(first.ok);
    const second = set(first.value, { ...base, address: 2, value: 1 });
    assert(second.ok);
    expect(ramWords(second.value, chipId, part.id)).toEqual([
      { address: 2, value: 1 },
      { address: 5, value: 0xab },
    ]);
  });

  it("clears a word when the value is 0", () => {
    const part = ramPiece([{ address: 3, value: 9 }]);
    const { project, chipId } = withPart(part);
    const result = set(project, {
      type: "setMemoryWord",
      chipId,
      instanceId: part.id,
      address: 3,
      value: 0,
    });
    assert(result.ok);
    expect(ramWords(result.value, chipId, part.id)).toEqual([]);
  });
});

describe("setMemoryWord, refusals", () => {
  it("refuses an address or value that does not fit", () => {
    const part = ramPiece();
    const { project, chipId } = withPart(part);
    const base = { type: "setMemoryWord", chipId, instanceId: part.id } as const;
    expect(set(project, { ...base, address: 16, value: 1 })).toEqual({
      ok: false,
      error: { type: "InvalidMemoryWord", address: 16, value: 1 },
    });
    expect(set(project, { ...base, address: 0, value: 256 }).ok).toBe(false);
  });

  it("refuses a part that is not a memory", () => {
    const nand = nandPiece();
    const { project, chipId } = withPart(ramPiece());
    const placed = placeChip(project, { type: "placeChip", chipId, instance: nand });
    assert(placed.ok);
    const result = set(placed.value, {
      type: "setMemoryWord",
      chipId,
      instanceId: nand.id,
      address: 0,
      value: 1,
    });
    expect(result).toEqual({ ok: false, error: { type: "InstanceNotFound", instanceId: nand.id } });
  });
});

describe("loadMemoryWords", () => {
  it("replaces every saved word and clears the others", () => {
    const part = ramPiece([
      { address: 1, value: 7 },
      { address: 9, value: 9 },
    ]);
    const { project, chipId } = withPart(part);
    const result = loadMemoryWords(project, {
      type: "loadMemoryWords",
      chipId,
      instanceId: part.id,
      words: [
        { address: 4, value: 0xaa },
        { address: 0, value: 1 },
      ],
    });
    assert(result.ok);
    expect(ramWords(result.value, chipId, part.id)).toEqual([
      { address: 0, value: 1 },
      { address: 4, value: 0xaa },
    ]);
  });

  it("refuses a word that does not fit and keeps the project", () => {
    const part = ramPiece();
    const { project, chipId } = withPart(part);
    const result = loadMemoryWords(project, {
      type: "loadMemoryWords",
      chipId,
      instanceId: part.id,
      words: [{ address: 0, value: 0x1_00 }],
    });
    expect(result).toEqual({
      ok: false,
      error: { type: "InvalidMemoryWord", address: 0, value: 0x1_00 },
    });
  });
});
