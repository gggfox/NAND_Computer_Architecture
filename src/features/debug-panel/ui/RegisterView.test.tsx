import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";

import { RegisterView } from "./RegisterView";

const isa = {
  name: "Hack",
  registers: [
    { name: "A", width: 16 },
    { name: "D", width: 16 },
  ],
  probeNames: ["A", "D", "PC"],
};

const html = (probes: ReadonlyMap<string, number>): string =>
  renderToStaticMarkup(<RegisterView isa={isa} probes={probes} />);

describe("RegisterView", () => {
  test("shows the value of a chip tagged A in hex and decimal", () => {
    const markup = html(new Map([["A", 0x2a]]));
    expect(markup).toContain("<td>002A</td>");
    expect(markup).toContain("<td>42</td>");
  });

  test("names each required probe that is not tagged", () => {
    const markup = html(new Map([["A", 1]]));
    expect(markup).toContain("D, PC");
    expect(markup).toContain("not tagged");
  });

  test("shows no missing message when every probe is tagged", () => {
    const markup = html(
      new Map([
        ["A", 1],
        ["D", 2],
        ["PC", 3],
      ]),
    );
    expect(markup).not.toContain("Tag a chip");
  });
});
