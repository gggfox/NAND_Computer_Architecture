import path from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { createProject, expect, test } from "./support";
import { pressEditorTool } from "./toolbar-support";

const COMPARE_CPU = path.join(import.meta.dirname, "fixtures", "compare-cpu.json");
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

test.beforeEach(({ browserName, isMobile }) => {
  test.skip(browserName !== "chromium" || isMobile, "The compare view specs run on desktop Chrome");
});

const violations = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations;
};

const openCompareCpu = async (page: Page): Promise<void> => {
  await createProject(page);
  const chooserEvent = page.waitForEvent("filechooser");
  await pressEditorTool(page, "Import");
  const chooser = await chooserEvent;
  await chooser.setFiles(COMPARE_CPU);
  await expect(page.getByRole("heading", { level: 1, name: "Compare CPU" })).toBeAttached();
};

const compareWith = async (page: Page, program: string): Promise<void> => {
  const toggle = page.getByRole("button", { name: "Compare with the reference" });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") {
    await toggle.focus();
    await page.keyboard.press("Enter");
  }
  await page.getByRole("textbox", { name: "Assembly program" }).fill(program);
  const run = page.getByRole("button", { name: "Compare", exact: true });
  await run.focus();
  await page.keyboard.press("Enter");
};

const result = (page: Page) => page.getByRole("status").filter({ hasText: "Your CPU" });

test("the keyboard compares a program and the live region reads a match", async ({ page }) => {
  await openCompareCpu(page);
  await compareWith(page, "@1");
  await expect(result(page)).toHaveText("Your CPU matches the reference after 1 instructions.");
  expect(await violations(page)).toEqual([]);
});

test("the live region reads the first difference", async ({ page }) => {
  await openCompareCpu(page);
  await compareWith(page, "@2");
  await expect(result(page)).toHaveText(
    "Your CPU differs at instruction 1 (`@2`): A = 1, expected 2.",
  );
  expect(await violations(page)).toEqual([]);
});

test("a probe without a pin is named in the live region", async ({ page }) => {
  await openCompareCpu(page);
  await page.getByRole("button", { name: "Probes" }).click();
  await page.getByRole("button", { name: /Pin for probe PC/u }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("option", { name: "No pin" }).click();
  await compareWith(page, "@1");
  await expect(page.getByRole("status").filter({ hasText: "probe name PC" })).toHaveText(
    "Tag a chip with the probe name PC before you compare.",
  );
});

test("a circuit with no ROM part says so", async ({ page }) => {
  await createProject(page);
  await compareWith(page, "@1");
  await expect(page.getByRole("status").filter({ hasText: "ROM part" })).toBeVisible();
  expect(await violations(page)).toEqual([]);
});
