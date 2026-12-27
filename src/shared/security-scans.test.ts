import { existsSync, readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

const read = (path: string): string => (existsSync(path) ? readFileSync(path, "utf-8") : "");

describe("security scans", () => {
  const workflow = read(".github/workflows/security.yml");

  test.each(["Secret scan", "Code scan", "Dependency audit"])("workflow has the %s job", (name) => {
    expect(workflow).toContain(`name: ${name}`);
  });

  test("gitleaks reads the repo config and scans only the history of HEAD", () => {
    expect(workflow).toContain("--config .gitleaks.toml");
    expect(workflow).toContain("--log-opts=HEAD");
    expect(read(".gitleaks.toml")).toContain("useDefault = true");
  });

  test.each(["npm", "github-actions"])("Dependabot updates %s", (ecosystem) => {
    expect(read(".github/dependabot.yml")).toContain(`package-ecosystem: ${ecosystem}`);
  });
});
