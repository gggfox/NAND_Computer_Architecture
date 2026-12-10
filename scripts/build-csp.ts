/*
 * TanStack Start puts inline scripts in _shell.html, and one of them holds a build timestamp, so
 * the CSP can only allow them by a hash taken from each build.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const DIST_DIR = path.resolve(import.meta.dirname, "..", "dist");
const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)[^>]*>(?<body>[\s\S]*?)<\/script>/gu;

const shell = readFileSync(path.join(DIST_DIR, "client", "_shell.html"), "utf-8");
const hashes: string[] = [];
for (const { groups } of shell.matchAll(INLINE_SCRIPT)) {
  const digest = createHash("sha256")
    .update(groups?.["body"] ?? "")
    .digest("base64");
  hashes.push(`'sha256-${digest}'`);
}

writeFileSync(
  path.join(DIST_DIR, "nginx-csp.conf"),
  `map $host $csp_script_hashes {\n  default "${hashes.join(" ")}";\n}\n`,
);
console.log(`[csp] hashed ${String(hashes.length)} inline scripts into dist/nginx-csp.conf`);
