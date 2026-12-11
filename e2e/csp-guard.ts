import type { Page } from "@playwright/test";

const BINDING = "reportCspViolation";
const SAMPLE_LENGTH = 80;
const CONSOLE_CSP = /Content[- ]Security[- ]Policy|violates the following|Refused to /iu;

/**
 * Collects every CSP violation of the page. Chromium does not log every block to the console,
 * so this listens for `securitypolicyviolation` too.
 */
export const collectCspViolations = async (page: Page): Promise<string[]> => {
  const violations: string[] = [];
  await page.exposeFunction(BINDING, (detail: string) => {
    violations.push(detail);
  });
  await page.addInitScript(
    ({ binding, sampleLength }) => {
      document.addEventListener("securitypolicyviolation", (event) => {
        const report: unknown = Reflect.get(globalThis, binding);
        if (typeof report === "function") {
          const sample = event.sample.slice(0, sampleLength);
          Reflect.apply(report, undefined, [
            `${event.violatedDirective} blocked ${event.blockedURI} (${sample})`,
          ]);
        }
      });
    },
    { binding: BINDING, sampleLength: SAMPLE_LENGTH },
  );
  page.on("console", (message) => {
    if (message.type() === "error" && CONSOLE_CSP.test(message.text())) {
      violations.push(message.text());
    }
  });
  return violations;
};
