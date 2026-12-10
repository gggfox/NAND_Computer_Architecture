import { describe, expect, it } from "vitest";

import { ProjectIdSchema } from "~/shared/ids";

import { isDamaged } from "./repository";
import type { DamagedProject, ProjectSummary } from "./repository";

const id = ProjectIdSchema.parse("11111111-1111-4111-8111-111111111111");

describe("isDamaged", () => {
  it("is true for a record that cannot be read", () => {
    const entry: DamagedProject = { damaged: true, id, cause: { type: "InvalidJson" }, raw: "{" };
    expect(isDamaged(entry)).toBe(true);
  });

  it("is false for a readable summary", () => {
    const entry: ProjectSummary = { id, name: "Half adder" };
    expect(isDamaged(entry)).toBe(false);
  });
});
