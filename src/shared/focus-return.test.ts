import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { afterOverlayCloses, setFocusReturn, takeFocusReturn, isFocusLost } from "./focus-return";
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

describe("afterOverlayCloses", () => {
  const frames: (() => void)[] = [];
  const runFrames = (): void => {
    for (let frame = frames.shift(); frame !== undefined; frame = frames.shift()) {
      frame();
    }
  };

  beforeEach(() => {
    frames.length = 0;
    vi.stubGlobal("requestAnimationFrame", (frame: () => void) => {
      frames.push(frame);
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("runs the task two frames later", () => {
    const task = vi.fn<() => void>();
    afterOverlayCloses(task, new EventTarget());
    frames.shift()?.();
    expect(task).not.toHaveBeenCalled();
    runFrames();
    expect(task).toHaveBeenCalledOnce();
  });

  it.each(["keydown", "pointerdown"])(
    "drops the task after a %s, because a slow frame must not take focus later",
    (type) => {
      const page = new EventTarget();
      const task = vi.fn<() => void>();
      afterOverlayCloses(task, page);
      frames.shift()?.();
      page.dispatchEvent(new Event(type));
      runFrames();
      expect(task).not.toHaveBeenCalled();
    },
  );
});
