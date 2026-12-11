import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

type Counts = Readonly<Record<string, number>>;

const ROOT = path.resolve(import.meta.dirname, "..");
const BASELINE_FILE = path.join(ROOT, "tooling", "oxlint-disable-baseline.json");
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?|css)$/u;
const EXCLUDED =
  /^(?:tooling\/lint-canaries\/|tooling\/promo\/|docs\/|scripts\/check-disable-ratchet\.ts$)/u;
const DIRECTIVE = /oxlint-disable(?:-next-line|-line)?(?<rules>[^\n]*)/gu;
const JSON_INDENT = 2;
const ALL_RULES = "(all rules)";
const BaselineSchema = z.record(z.string(), z.number().int().nonnegative());

function listSourceFiles(): readonly string[] {
  return execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf-8" })
    .split("\0")
    .filter((file) => SOURCE_FILE.test(file) && !EXCLUDED.test(file))
    .toSorted();
}

function parseRules(text: string): readonly string[] {
  const [rulePart = ""] = text.split(" -- ");
  const rules = rulePart
    .replace("*/", "")
    .split(",")
    .map((rule) => rule.trim())
    .filter((rule) => rule !== "");
  return rules.length === 0 ? [ALL_RULES] : rules;
}

function countDirectives(source: string): Counts {
  const counts: Record<string, number> = {};
  for (const match of source.matchAll(DIRECTIVE)) {
    for (const rule of parseRules(match.groups?.["rules"] ?? "")) {
      counts[rule] = (counts[rule] ?? 0) + 1;
    }
  }
  return counts;
}

function countAll(): Counts {
  const total: Record<string, number> = {};
  for (const file of listSourceFiles()) {
    const counts = countDirectives(readFileSync(path.join(ROOT, file), "utf-8"));
    for (const [rule, count] of Object.entries(counts)) {
      total[rule] = (total[rule] ?? 0) + count;
    }
  }
  return total;
}

function sortCounts(counts: Readonly<Counts>): Counts {
  return Object.fromEntries(
    Object.keys(counts)
      .toSorted()
      .map((rule) => [rule, counts[rule] ?? 0]),
  );
}

function readBaseline(): Counts {
  return BaselineSchema.parse(JSON.parse(readFileSync(BASELINE_FILE, "utf-8")));
}

function sum(counts: Counts): number {
  return Object.values(counts).reduce((total, count) => total + count, 0);
}

function rulesWhere(
  current: Counts,
  baseline: Counts,
  differs: (now: number, allowed: number) => boolean,
): readonly string[] {
  return [...new Set([...Object.keys(current), ...Object.keys(baseline)])]
    .filter((rule) => differs(current[rule] ?? 0, baseline[rule] ?? 0))
    .toSorted();
}

function describeRules(rules: readonly string[], current: Counts, baseline: Counts): string {
  return rules
    .map((rule) => `  ${rule}: ${String(baseline[rule] ?? 0)} -> ${String(current[rule] ?? 0)}`)
    .join("\n");
}

function update(current: Counts, baseline: Counts): number {
  const raised = rulesWhere(current, baseline, (now, allowed) => now > allowed);
  if (raised.length > 0) {
    console.error(
      `Refusing to raise the baseline. Remove the new oxlint-disable comments:\n${describeRules(raised, current, baseline)}`,
    );
    return 1;
  }
  writeFileSync(BASELINE_FILE, `${JSON.stringify(sortCounts(current), undefined, JSON_INDENT)}\n`);
  console.log(`Baseline written: ${String(sum(current))} oxlint-disable comments.`);
  return 0;
}

function check(current: Counts, baseline: Counts): number {
  const raised = rulesWhere(current, baseline, (now, allowed) => now > allowed);
  if (raised.length > 0) {
    console.error(
      `oxlint-disable ratchet failed. The count of disable comments rose (baseline -> now):\n${describeRules(raised, current, baseline)}\nFix the code instead of adding a disable comment.`,
    );
    return 1;
  }
  const lowered = rulesWhere(current, baseline, (now, allowed) => now < allowed);
  if (lowered.length > 0) {
    console.log(
      `The count of oxlint-disable comments fell (baseline -> now):\n${describeRules(lowered, current, baseline)}\nLower the baseline: pnpm lint:disables:update`,
    );
  }
  console.log(
    `oxlint-disable ratchet ok: ${String(sum(current))} comments (baseline ${String(sum(baseline))}).`,
  );
  return 0;
}

function main(): number {
  const current = countAll();
  if (!process.argv.includes("--update")) {
    return check(current, readBaseline());
  }
  return update(current, readBaseline());
}

process.exitCode = main();
