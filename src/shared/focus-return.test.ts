import { describe, expect, it, vi } from "vitest";

import { setFocusReturn, takeFocusReturn, isFocusLost } from "./focus-return";
import { z } from "./zod";

const element = (isConnected: boolean) => ({ isConnected, focus: vi.fn() });

describe("focus return", () => {
  it("gives the named element once", () => {
    const named = element(true);
    setFocusReturn({ find: () => named });
    expect(takeFocusReturn()).toBe(named);
    expect(takeFocusReturn()).toBeUndefined();
  });

  it("gives nothing when the element left the page", () => {
    setFocusReturn({ find: () => element(false) });
    expect(takeFocusReturn()).toBeUndefined();
  });
});

describe("isFocusLost", () => {
  const body = {};
  const nothing: unknown = JSON.parse("null");
  const noElement = z.null().parse(nothing);
  const control = { closest: () => ({}) };
  const container = { closest: () => nothing };

  it("is true when no element has focus", () => {
    expect(isFocusLost({ activeElement: undefined, body })).toBe(true);
    expect(isFocusLost({ activeElement: noElement, body })).toBe(true);
  });

  it("is true when the page body has focus", () => {
    expect(isFocusLost({ activeElement: control, body: control })).toBe(true);
  });

  it("is true when a container that is no control has focus", () => {
    expect(isFocusLost({ activeElement: container, body })).toBe(true);
  });

  it("is false when a control has focus", () => {
    expect(isFocusLost({ activeElement: control, body })).toBe(false);
  });
});
