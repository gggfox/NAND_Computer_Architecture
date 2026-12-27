/** Finds the focus target when it is needed, as the page can change before that. */
export interface FocusSource {
  readonly find: () => Focusable | undefined;
}

/** What a focus target needs: the page tells if it is still there, and it takes focus. */
export interface Focusable {
  readonly isConnected: boolean;
  readonly focus: (options?: Readonly<FocusOptions>) => void;
}

/**
 * Where focus goes when the next dialog closes. A caller outside the dialog owner sets it before
 * the dialog opens. The dialog owner takes it once, when the dialog closes.
 */
const state: { target?: FocusSource } = {};

/** Names the element that gets focus when the next dialog closes. */
export const setFocusReturn = (target: FocusSource): void => {
  state.target = target;
};

/** Returns the named element once, then forgets it. It returns nothing if the element is gone. */
export const takeFocusReturn = (): Focusable | undefined => {
  const element = state.target?.find();
  delete state.target;
  return element?.isConnected === true ? element : undefined;
};

/** The part of a document that tells where focus is. */
export interface FocusDocument {
  readonly activeElement: { readonly closest: (selector: string) => unknown } | null | undefined;
  readonly body: unknown;
}

const CONTROLS = "button, input, select, textarea, a[href]";

/**
 * True when no control has focus: the page body, or a container such as a closing dialog's panel.
 * A person who moved focus to a control has not lost it.
 */
export const isFocusLost = (page: FocusDocument = document): boolean => {
  const active = page.activeElement;
  return (
    active === null ||
    active === undefined ||
    active === page.body ||
    active.closest(CONTROLS) === null
  );
};

const CANCELLING_INPUT = ["keydown", "pointerdown"] as const;

/**
 * Runs `then` two frames later, after a closing menu or dialog has unmounted and given focus back
 * to its opener. A key or pointer press before then drops `then`.
 */
export const afterOverlayCloses = (
  then: () => void,
  page: Readonly<Pick<EventTarget, "addEventListener">> = document,
): void => {
  const movedOn = new AbortController();
  for (const type of CANCELLING_INPUT) {
    page.addEventListener(
      type,
      () => {
        movedOn.abort();
      },
      { capture: true, signal: movedOn.signal },
    );
  }
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (!movedOn.signal.aborted) {
        movedOn.abort();
        then();
      }
    });
  });
};
