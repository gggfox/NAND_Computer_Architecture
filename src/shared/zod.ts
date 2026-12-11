import { config } from "zod";

/*
 * Without jitless, Zod probes `new Function("")` when it builds the first object schema. The CSP
 * in deploy/nginx.conf has no 'unsafe-eval', so the probe logs a CSP violation.
 */
config({ jitless: true });

export { z } from "zod";
