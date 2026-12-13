import path from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { createProject, expect, setInputs, test } from "./support";
import { pressEditorTool } from "./toolbar-support";

const PROGRAM_LINES = 3;
const DEBUG_CPU = path.join(import.meta.dirname, "fixtures", "debug-cpu.json");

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

test("the keyboard sets a breakpoint on a disassembly line", async ({
  page,
  browserName,
}, testInfo) => {
  test.skip(browserName !== "chromium", "The debug panel spec runs on Chrome");
  test.skip(PHONES.has(testInfo.project.name), "The import tool sits in the toolbar");
  await createProject(page);
  const chooserEvent = page.waitForEvent("filechooser");
  await pressEditorTool(page, "Import");
  const chooser = await chooserEvent;
  await chooser.setFiles(DEBUG_CPU);
  await expect(page.getByRole("heading", { level: 1, name: "Debug CPU" })).toBeAttached();
  await page.getByRole("button", { name: "Show debug panel" }).click();
  const panel = page.getByRole("region", { name: "Debug panel" });
  const list = panel.getByRole("list", { name: "Disassembly" });
  await expect(list.getByRole("listitem")).toHaveCount(PROGRAM_LINES);
  const line = list.getByRole("button", { name: /0000 @2/u });
  await line.focus();
  await expect(line).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Space");
  await expect(line).toHaveAttribute("aria-pressed", "true");
  await expect(line).toContainText("BP");
  await page.keyboard.press("Enter");
  await expect(line).toHaveAttribute("aria-pressed", "false");
  expect(await violations(page)).toEqual([]);
});
