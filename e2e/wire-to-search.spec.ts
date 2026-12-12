import type { Page } from "@playwright/test";

import {
  activate,
  addPart,
  chooseEntry,
  createProjectByKeyboard,
  skipToStructure,
  structureRegion,
} from "./keyboard-support";
import { expect, test } from "./support";

const SETTLE_FRAMES = 3;

const openWireTo = async (page: Page, part: string) => {
  const region = structureRegion(page);
  const pins = region.getByRole("button", { name: "Pins of Input A", exact: true });
  if ((await pins.getAttribute("aria-expanded")) !== "true") {
    await activate(pins);
  }
  const source = region.getByRole("button", { name: "Actions for A of Input A", exact: true });
  await chooseEntry(page, source, "Wire to…");
  const dialog = page.getByRole("dialog", { name: "Wire A of Input A to…" });
  await expect(dialog.getByRole("searchbox", { name: "Search pins" })).toBeFocused();
  return { dialog, source, part };
};

test("Enter after a search picks the only match", async ({ page }) => {
  await createProjectByKeyboard(page);
  await skipToStructure(page);
  const part = await addPart(page, "NAND");
  const first = await openWireTo(page, part);
  await page.keyboard.type(`a of ${part}`);
  await page.keyboard.press("Enter");
  await activate(first.dialog.getByRole("button", { name: "Wire", exact: true }));
  await expect(first.dialog).toBeHidden();
  await expect(first.source).toBeFocused();

  const second = await openWireTo(page, part);
  await page.keyboard.type(`b of ${part}`);
  await page.keyboard.press("Enter");
  await expect(second.dialog.getByText(`Wire A of Input A to b of ${part}`)).toBeVisible();
});

test("a closed Wire to dialog moves focus once", async ({ page }) => {
  await createProjectByKeyboard(page);
  await skipToStructure(page);
  const part = await addPart(page, "NAND");
  const { dialog, source } = await openWireTo(page, part);
  await page.keyboard.type(`a of ${part}`);
  await page.keyboard.press("Enter");
  await activate(dialog.getByRole("button", { name: "Wire", exact: true }));
  await expect(source).toBeFocused();
  const other = structureRegion(page).getByRole("button", {
    name: `Pins of ${part}`,
    exact: true,
  });
  await other.focus();
  await page.evaluate(async (frames) => {
    for (let frame = 0; frame < frames; frame += 1) {
      const { promise, resolve } = Promise.withResolvers<void>();
      requestAnimationFrame(() => {
        resolve();
      });
      await promise;
    }
  }, SETTLE_FRAMES);
  await expect(other).toBeFocused();
});
