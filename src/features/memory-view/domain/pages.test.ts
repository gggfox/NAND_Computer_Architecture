import { describe, expect, test } from "vitest";

import { pageAt, pageCount, pageOf, ROWS_PER_PAGE } from "./pages";

describe("pages", () => {
  test("counts pages and keeps one for a tiny memory", () => {
    expect(pageCount(1)).toBe(1);
    expect(pageCount(ROWS_PER_PAGE)).toBe(1);
    expect(pageCount(ROWS_PER_PAGE + 1)).toBe(2);
  });

  test("the last page can be short", () => {
    expect(pageAt(1, 20)).toEqual({ index: 1, count: 2, first: 16, rows: 4 });
  });

  test("clamps a page index", () => {
    expect(pageAt(-3, 20).index).toBe(0);
    expect(pageAt(9, 20).index).toBe(1);
  });

  test("finds the page of an address", () => {
    expect(pageOf(0, 100)).toBe(0);
    expect(pageOf(ROWS_PER_PAGE, 100)).toBe(1);
    expect(pageOf(5000, 100)).toBe(pageCount(100) - 1);
    expect(pageOf(-5, 100)).toBe(0);
  });
});
