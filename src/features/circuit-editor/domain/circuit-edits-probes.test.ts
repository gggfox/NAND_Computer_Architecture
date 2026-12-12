import { assert, describe, expect, it } from "vitest";

import { findChip } from "~/features/projects";
import type { Project } from "~/features/projects";

import { removeChip, setProbe } from "./circuit-edits";
import { nandPiece, twoChips } from "./circuit-edits.fixtures";
import { liveTags, tagValues, withTagsKept } from "./probe-tags";

const setup = () => {
  const base = twoChips();
  return { ...base, chipId: base.host.id, target: { instanceId: base.nand.id, pin: 2 } };
};

const tagsOf = (project: Project, chipId: ReturnType<typeof setup>["chipId"]) => {
  const chip = findChip(project, chipId);
  assert(chip !== undefined);
  return liveTags(chip);
};

describe("setProbe", () => {
  it("tags a pin and moves the name when it is set again", () => {
    const { project, chipId, target, pieceA } = setup();
    const first = setProbe(project, { type: "setProbe", chipId, name: "A", target });
    assert(first.ok);
    expect(tagsOf(first.value, chipId)).toEqual([{ name: "A", ...target }]);
    const moved = { instanceId: pieceA.id, pin: 0 };
    const second = setProbe(first.value, { type: "setProbe", chipId, name: "A", target: moved });
    assert(second.ok);
    expect(tagsOf(second.value, chipId)).toEqual([{ name: "A", ...moved }]);
  });

  it("clears a name, and keeps the project when there is nothing to clear", () => {
    const { project, chipId, target } = setup();
    const tagged = setProbe(project, { type: "setProbe", chipId, name: "D", target });
    assert(tagged.ok);
    const cleared = setProbe(tagged.value, { type: "setProbe", chipId, name: "D" });
    assert(cleared.ok);
    expect(tagsOf(cleared.value, chipId)).toEqual([]);
    const again = setProbe(cleared.value, { type: "setProbe", chipId, name: "D" });
    assert(again.ok);
    expect(again.value).toBe(cleared.value);
  });

  it("keeps the project when the same pin is tagged again", () => {
    const { project, chipId, target } = setup();
    const tagged = setProbe(project, { type: "setProbe", chipId, name: "PC", target });
    assert(tagged.ok);
    const again = setProbe(tagged.value, { type: "setProbe", chipId, name: "PC", target });
    assert(again.ok);
    expect(again.value).toBe(tagged.value);
  });

  it("refuses a part that is not in the chip", () => {
    const { project, chipId } = setup();
    const outside = { instanceId: nandPiece().id, pin: 0 };
    const result = setProbe(project, { type: "setProbe", chipId, name: "A", target: outside });
    expect(result.ok ? undefined : result.error.type).toBe("InstanceNotFound");
  });

  it("drops the tag when its part is removed", () => {
    const { project, chipId, target, nand } = setup();
    const tagged = setProbe(project, { type: "setProbe", chipId, name: "A", target });
    assert(tagged.ok);
    const removed = removeChip(tagged.value, { type: "removeChip", chipId, instanceId: nand.id });
    assert(removed.ok);
    expect(findChip(removed.value, chipId)?.probes).toEqual([]);
  });
});

describe("tagValues", () => {
  it("reads each tagged pin from the engine levels and skips a pin with no level", () => {
    const { target, pieceA } = setup();
    const tags = [
      { name: "A", ...target },
      { name: "D", instanceId: pieceA.id, pin: 0 },
    ];
    const levels = new Map([[`${target.instanceId}:${String(target.pin)}`, 7]]);
    expect(tagValues(tags, levels)).toEqual(new Map([["A", 7]]));
  });
});

describe("withTagsKept", () => {
  it("returns the same chip when it has no tags or every tag is live", () => {
    const { host, target } = setup();
    expect(withTagsKept(host)).toBe(host);
    const tagged = { ...host, probes: [{ name: "A", ...target }] };
    expect(withTagsKept(tagged)).toBe(tagged);
  });

  it("drops the tags of parts that are gone", () => {
    const { host, target } = setup();
    const stale = { name: "D", instanceId: nandPiece().id, pin: 0 };
    const tagged = { ...host, probes: [{ name: "A", ...target }, stale] };
    expect(withTagsKept(tagged).probes).toEqual([{ name: "A", ...target }]);
  });
});

describe("liveTags", () => {
  it("is empty for a chip with no tags", () => {
    expect(liveTags(setup().host)).toEqual([]);
  });
});
