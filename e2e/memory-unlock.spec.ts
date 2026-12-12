import path from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";

import { libraryRow, openLibrary } from "./library-support";
import { createProject, expect, test } from "./support";
import { pressEditorTool } from "./toolbar-support";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const RAM8 = path.join(import.meta.dirname, "fixtures", "ram8-nand.json");
const RAM_ROW = "RAM 16384x16";
const LOCKED_HINT =
  "Locked. Build a RAM8 or a RAM64 from NAND and pass the memory test to unlock this part.";

test.beforeEach(({ browserName, isMobile }) => {
  test.skip(
    browserName !== "chromium" || isMobile,
    "The memory unlock specs run on desktop Chrome",
  );
});

const violations = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations;
};

const importRam8 = async (page: Page): Promise<void> => {
  await createProject(page);
  const chooserEvent = page.waitForEvent("filechooser");
  await pressEditorTool(page, "Import");
  const chooser = await chooserEvent;
  await chooser.setFiles(RAM8);
  await expect(page.getByRole("heading", { level: 1, name: "RAM8 from NAND" })).toBeAttached();
};

const memoryTestDialog = (page: Page): Locator => page.getByRole("dialog", { name: "Memory test" });

const ramRow = (tree: Locator): Locator => libraryRow(tree, RAM_ROW);

test("the built-in RAM row is locked in the library until the memory test passes", async ({
  page,
}) => {
  await importRam8(page);
  const tree = await openLibrary(page);
  await libraryRow(tree, "Built-in").click();
  const row = ramRow(tree);
  await expect(row).toContainText(LOCKED_HINT);
  await expect(row).toHaveAttribute("data-unavailable", "true");
  await row.click();
  await expect(page.getByText(/^Tap the canvas to place/u)).toHaveCount(0);
  expect(await violations(page)).toEqual([]);
});

test("a RAM8 built from NAND passes the memory test from the keyboard and unlocks the RAM row", async ({
  page,
}) => {
  await importRam8(page);
  const toolbar = page.getByRole("toolbar", { name: "Editor tools" });
  const open = toolbar.getByRole("button", { name: "Memory test", exact: true });
  await open.focus();
  await page.keyboard.press("Enter");
  const dialog = memoryTestDialog(page);
  await expect(dialog).toBeVisible();
  expect(await violations(page)).toEqual([]);

  const run = dialog.getByRole("button", { name: "Run memory test" });
  await run.focus();
  await page.keyboard.press("Enter");
  await expect(dialog.getByText("The chip passed the test for 8 words.")).toBeVisible();
  await expect(dialog.getByText("Built-in memory parts are unlocked.")).toBeVisible();
  expect(await violations(page)).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();

  const tree = await openLibrary(page);
  await libraryRow(tree, "Built-in").click();
  const row = ramRow(tree);
  await expect(row).toBeVisible();
  await expect(row).not.toContainText(LOCKED_HINT);
  await expect(row).not.toHaveAttribute("data-unavailable", "true");
});

test("a chip that is not a RAM shows the first failing step and keeps the rows locked", async ({
  page,
}) => {
  await createProject(page);
  await pressEditorTool(page, "Memory test");
  const dialog = memoryTestDialog(page);
  await dialog.getByRole("button", { name: "Run memory test" }).click();
  await expect(dialog.getByRole("alert")).toContainText("The chip has no pin named");
  expect(await violations(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toHaveCount(0);
});
