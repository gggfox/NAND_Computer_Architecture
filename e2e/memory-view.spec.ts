import { AxeBuilder } from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";

import { LIBRARY_UNLOCKED, importLibrary, libraryRow, openLibrary } from "./library-support";
import { canvasHost, expect, exportedProject, test, worldToPage } from "./support";
import type { Point } from "./support";

/*
 * The built-in RAM and ROM parts: the library places them, a double-click or the Actions menu opens
 * the memory view, and an edit in the view is saved with the project (ADR 58).
 */

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const SPOT: Point = { x: 120, y: 80 };
/** Inside the box of a memory part, away from its pins. */
const INSIDE: Point = { x: 60, y: 40 };
const RAM_WORDS = 16_384;
const WORD_BITS = 16;
const HEX = 16;
const HEX_DIGITS = 4;
const RAM = `RAM ${String(RAM_WORDS)}x${String(WORD_BITS)}`;
const WORD = 0xbe_ef;

test.beforeEach(({ browserName, isMobile }) => {
  test.skip(browserName !== "chromium" || isMobile, "The memory view specs run on desktop Chrome");
});

/** Places one RAM at `SPOT` from the library and stops placing. */
const placeRam = async (page: Page): Promise<void> => {
  await importLibrary(page, LIBRARY_UNLOCKED);
  const tree = await openLibrary(page);
  await libraryRow(tree, "Built-in").click();
  await libraryRow(tree, RAM).click();
  const at = await worldToPage(page, SPOT);
  await page.mouse.click(at.x, at.y);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Library", exact: true }).click();
};

const memoryDialog = (page: Page): Locator =>
  page.getByRole("dialog", { name: `Memory of ${RAM}` });

const violations = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations;
};

const ramWords = async (page: Page) => {
  const file = await exportedProject(page);
  const main = file.project.chips.find((chip) => chip.name === "Main");
  return main?.draft.instances.find((item) => item.kind.type === "ram")?.kind.words;
};

test("the library places a RAM and a double-click opens its memory view", async ({ page }) => {
  await placeRam(page);
  const at = await worldToPage(page, { x: SPOT.x + INSIDE.x, y: SPOT.y + INSIDE.y });
  await page.mouse.dblclick(at.x, at.y);
  const dialog = memoryDialog(page);
  await expect(dialog).toBeVisible();
  expect(await violations(page)).toEqual([]);

  const cell = dialog.getByRole("textbox", { name: /^Value at address 0+$/u });
  await cell.fill(WORD.toString(HEX));
  await cell.press("Enter");
  await expect(cell).toHaveValue(WORD.toString(HEX).toUpperCase().padStart(HEX_DIGITS, "0"));
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(canvasHost(page)).toBeFocused();
  expect(await ramWords(page)).toEqual([{ address: 0, value: WORD }]);
});

test("the Actions menu opens the memory view from the keyboard", async ({ page }) => {
  await placeRam(page);
  const structure = page.getByRole("region", { name: "Circuit structure" });
  const actions = structure.getByRole("button", { name: /^Actions for RAM/u });
  await actions.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "View memory…" }).click();
  const dialog = memoryDialog(page);
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(actions).toBeFocused();
});
