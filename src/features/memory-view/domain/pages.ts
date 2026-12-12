export const ROWS_PER_PAGE = 16;

export interface Page {
  readonly index: number;
  readonly count: number;
  readonly first: number;
  readonly rows: number;
}

const clamp = (value: number, low: number, high: number): number =>
  Math.min(Math.max(value, low), high);

export const pageCount = (size: number): number => Math.max(1, Math.ceil(size / ROWS_PER_PAGE));

/** The page that holds `address`, or the nearest page when it is outside the memory. */
export const pageOf = (address: number, size: number): number =>
  clamp(Math.floor(address / ROWS_PER_PAGE), 0, pageCount(size) - 1);

export const pageAt = (index: number, size: number): Page => {
  const count = pageCount(size);
  const safe = clamp(index, 0, count - 1);
  const first = safe * ROWS_PER_PAGE;
  return { index: safe, count, first, rows: Math.min(ROWS_PER_PAGE, size - first) };
};
