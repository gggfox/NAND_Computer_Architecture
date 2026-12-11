import { readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import type { ServerResponse } from "node:http";
import path from "node:path";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const CLIENT_DIR = path.join(DIST_DIR, "client");
const SHELL = "_shell.html";
const NOT_FOUND = 404;
const OK = 200;

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
};

const HEADER_DIRECTIVE =
  /^\s*add_header\s+(?<name>[\w-]+)\s+"(?<value>[^"]*)"(?:\s+always)?\s*;/gmu;
const NGINX_VARIABLE = /\$\w+/gu;
const HASHES_VARIABLE = "$csp_script_hashes";
const HASHES_MAP = /default\s+"(?<hashes>[^"]*)"/u;

const hashListOf = (cspConf: string): string => {
  const hashes = HASHES_MAP.exec(cspConf)?.groups?.["hashes"];
  if (hashes === undefined) {
    throw new Error("dist/nginx-csp.conf has no default hash list. Run `pnpm build`.");
  }
  return hashes;
};

const fillVariables = (name: string, value: string, hashes: string): string => {
  const filled = value.replaceAll(HASHES_VARIABLE, hashes);
  const unknown = filled.match(NGINX_VARIABLE);
  if (unknown !== null) {
    throw new Error(`Header ${name} uses unknown variable ${unknown.join(", ")}.`);
  }
  return filled;
};

/** Reads every quoted `add_header` of the nginx config and fills in the build's script hashes. */
export const readNginxHeaders = (nginxConf: string, cspConf: string): Record<string, string> => {
  const hashes = hashListOf(cspConf);
  const headers: Record<string, string> = {};
  for (const { groups } of nginxConf.matchAll(HEADER_DIRECTIVE)) {
    const name = groups?.["name"] ?? "";
    headers[name] = fillVariables(name, groups?.["value"] ?? "", hashes);
  }
  if (headers["Content-Security-Policy"] === undefined) {
    throw new Error("deploy/nginx.conf sends no Content-Security-Policy.");
  }
  return headers;
};

const resolveFile = (urlPath: string): string => {
  const requested = path.join(CLIENT_DIR, path.normalize(decodeURIComponent(urlPath)));
  const inside = requested.startsWith(CLIENT_DIR + path.sep);
  if (inside && statSync(requested, { throwIfNoEntry: false })?.isFile() === true) {
    return requested;
  }
  return path.join(CLIENT_DIR, SHELL);
};

const send = (
  headers: Readonly<Record<string, string>>,
  pathname: string,
  response: ServerResponse,
): void => {
  const file = resolveFile(pathname);
  try {
    const body = readFileSync(file);
    response.writeHead(OK, {
      ...headers,
      "Content-Type": CONTENT_TYPES[path.extname(file)] ?? "application/octet-stream",
      ...(pathname === "/sw.js" ? { "Cache-Control": "no-cache" } : {}),
    });
    response.end(body);
  } catch {
    response.writeHead(NOT_FOUND);
    response.end();
  }
};

const start = (): void => {
  const headers = readNginxHeaders(
    readFileSync(path.join(ROOT_DIR, "deploy", "nginx.conf"), "utf-8"),
    readFileSync(path.join(DIST_DIR, "nginx-csp.conf"), "utf-8"),
  );
  const host = process.env["HOST"] ?? "";
  const port = Number(process.env["PORT"]);
  const server = createServer((request, response) => {
    send(headers, new URL(request.url ?? "/", "http://localhost").pathname, response);
  });
  server.listen(port, host, () => {
    console.log(`[e2e-server] http://${host}:${String(port)} with the headers of nginx.conf`);
  });
};

if (process.argv[1] === import.meta.filename) {
  start();
}
