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
const ROM_WORDS = 32_768;
const ROM = `ROM ${String(ROM_WORDS)}x${String(WORD_BITS)}`;
const WORD = 0xbe_ef;

test.beforeEach(({ browserName, isMobile }) => {
  test.skip(browserName !== "chromium" || isMobile, "The memory view specs run on desktop Chrome");
});

const placePart = async (page: Page, row: string): Promise<void> => {
  await importLibrary(page, LIBRARY_UNLOCKED);
  const tree = await openLibrary(page);
  await libraryRow(tree, "Built-in").click();
  await libraryRow(tree, row).click();
  const at = await worldToPage(page, SPOT);
  await page.mouse.click(at.x, at.y);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Library", exact: true }).click();
};

const placeRam = async (page: Page): Promise<void> => {
  await placePart(page, RAM);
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

test("a ROM loads a hex file as one edit, shows the words and refuses a bad file", async ({
  page,
}) => {
  await placePart(page, ROM);
  const at = await worldToPage(page, { x: SPOT.x + INSIDE.x, y: SPOT.y + INSIDE.y });
  await page.mouse.dblclick(at.x, at.y);
  const dialog = page.getByRole("dialog", { name: `Memory of ${ROM}` });
  await expect(dialog).toBeVisible();

  const choose = async (text: string): Promise<void> => {
    const chooserEvent = page.waitForEvent("filechooser");
    await dialog.getByRole("button", { name: "Load hex file", exact: true }).click();
    const chooser = await chooserEvent;
    await chooser.setFiles({
      name: "program.hex",
      mimeType: "text/plain",
      buffer: Buffer.from(text),
    });
  };

  await choose("// small program\nBEEF 0001\n@5 00FF\n");
  await expect(dialog.getByRole("status").first()).toContainText(
    "Loaded 3 words from program.hex.",
  );
  await expect(dialog.getByRole("textbox", { name: /^Value at address 0+$/u })).toHaveValue("BEEF");
  await expect(dialog.getByRole("textbox", { name: /^Value at address 0*5$/u })).toHaveValue(
    "00FF",
  );
  expect(await violations(page)).toEqual([]);

  await choose("1\nXYZ\n");
  await expect(dialog.getByRole("status").first()).toContainText("Line 2: XYZ is not a hex word.");
  await expect(dialog.getByRole("textbox", { name: /^Value at address 0+$/u })).toHaveValue("BEEF");

  await choose("10000\n");
  await expect(dialog.getByRole("status").first()).toContainText(
    "Line 1: 10000 does not fit in 16 bits.",
  );

  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  const file = await exportedProject(page);
  const main = file.project.chips.find((chip) => chip.name === "Main");
  expect(main?.draft.instances.find((item) => item.kind.type === "rom")?.kind.words).toEqual([
    { address: 0, value: 0xbe_ef },
    { address: 1, value: 1 },
    { address: 5, value: 0xff },
  ]);
});
