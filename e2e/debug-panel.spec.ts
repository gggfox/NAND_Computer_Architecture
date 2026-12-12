import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { createProject, expect, setInputs, test } from "./support";

/*
 * The debug panel (ADR 60): the keyboard opens it, the register view names each probe that no chip
 * carries, and the panel passes axe. The second test tags a pin as probe A and reads its live value.
 */

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const PHONES = new Set(["mobile-chrome", "mobile-safari"]);

const violations = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations;
};

test("the keyboard opens the debug panel, which names the missing probes", async ({
  page,
  browserName,
}, testInfo) => {
  test.skip(browserName !== "chromium", "The debug panel spec runs on Chrome");
  await createProject(page);
  const toggle = page.getByRole("button", { name: "Show debug panel" });
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Hide debug panel" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  const panel = PHONES.has(testInfo.project.name)
    ? page.getByRole("dialog", { name: "Debug panel" })
    : page.getByRole("region", { name: "Debug panel" });
  await expect(panel.getByRole("table").first()).toContainText("not tagged");
  await expect(panel.getByRole("status").filter({ hasText: "A, D, PC" })).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test("tagging a pin as probe A shows its live value in the debug panel", async ({
  page,
  browserName,
}, testInfo) => {
  test.skip(browserName !== "chromium", "The debug panel spec runs on Chrome");
  test.skip(PHONES.has(testInfo.project.name), "The probe select sits in the side panel");
  await createProject(page);
  await page.getByRole("button", { name: "Show debug panel" }).click();
  const panel = page.getByRole("region", { name: "Debug panel" });
  await expect(panel.getByRole("status").filter({ hasText: "A, D, PC" })).toBeVisible();

  await page.getByRole("button", { name: "Probes" }).click();
  await page.getByRole("button", { name: /Pin for probe A/u }).click();
  await page.getByRole("option", { name: /Output OUT/u }).click();

  const registerA = panel.getByRole("row", { name: /^A /u });
  await expect(registerA).toContainText("0001");
  await expect(panel.getByRole("status").filter({ hasText: "D, PC" })).toBeVisible();

  await setInputs(page, true, true);
  await expect(registerA).toContainText("0000");
  expect(await violations(page)).toEqual([]);
});
