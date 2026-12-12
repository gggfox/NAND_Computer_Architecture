import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";

import { MemoryTable } from "./MemoryTable";
import type { MemoryTableProps } from "./MemoryTable";

const noEdit = (): void => undefined;

const defaults = (over: Partial<MemoryTableProps> = {}): MemoryTableProps => ({
  title: "RAM 1",
  spec: { kind: "ram", wordWidth: 16, size: 20 },
  words: [{ address: 2, value: 0xbe_ef }],
  lastRead: over.lastRead,
  lastWrite: over.lastWrite,
  onEdit: noEdit,
  page: 0,
  ...over,
});

const tableOf = (props: MemoryTableProps): ReactNode => (
  <MemoryTable
    title={props.title}
    spec={props.spec}
    words={props.words}
    lastRead={props.lastRead}
    lastWrite={props.lastWrite}
    onEdit={props.onEdit}
    page={props.page}
  />
);

const html = (over?: Partial<MemoryTableProps>): string =>
  renderToStaticMarkup(tableOf(defaults(over)));

describe("MemoryTable", () => {
  test("shows one page of rows with hex address and value", () => {
    const markup = html();
    expect(markup.match(/<tr/gu)).toHaveLength(17);
    expect(markup).toContain('value="BEEF"');
    expect(markup).toContain(">02</th>");
  });

  test("the last page has only the words that exist", () => {
    expect(html({ page: 1 }).match(/<tr/gu)).toHaveLength(5);
  });

  test("marks the last read and the last write with text", () => {
    const markup = html({ lastRead: 3, lastWrite: 5 });
    expect(markup).toContain("last read");
    expect(markup).toContain("last write");
    expect(markup.match(/data-marked/gu)).toHaveLength(2);
  });

  test("marks one row that is both", () => {
    expect(html({ lastRead: 4, lastWrite: 4 })).toContain("last read, last write");
  });

  test("names each value field by address, for screen readers", () => {
    expect(html()).toContain("Value at address 02");
  });

  test("uses a header cell for every address", () => {
    expect(html().match(/<th scope="row"/gu)).toHaveLength(16);
  });
});
