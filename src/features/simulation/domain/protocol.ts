import { z } from "~/shared/zod";

import { MAX_STEPS_PER_SECOND, MIN_STEPS_PER_SECOND } from "./clock";
import { MAX_ROM_WORDS, WORD_WIDTHS } from "./memory";
import type { CompileError, NetlistSource } from "./netlist";

/** Generous upper bounds so a hostile message cannot allocate unbounded typed arrays. */
const MAX_SIGNALS = 1_000_000;
export const MAX_SETTLE_TICKS = 100_000;
const MAX_MEMORIES = 64;
const MAX_ADDRESS_BITS = 16;
const MAX_DATA_BITS = 32;

const IndexSchema = z.number().int().nonnegative();
const BitSchema = z.union([z.literal(0), z.literal(1)]);

const SignalRefSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("input"), index: IndexSchema }).readonly(),
  z.object({ kind: z.literal("clock") }).readonly(),
  z.object({ kind: z.literal("nand"), index: IndexSchema }).readonly(),
  z.object({ kind: z.literal("memory"), block: IndexSchema, bit: IndexSchema }).readonly(),
]);

const MemorySourceSchema = z
  .object({
    spec: z
      .object({
        kind: z.enum(["ram", "rom"]),
        wordWidth: z.literal(WORD_WIDTHS),
        size: IndexSchema.max(MAX_ROM_WORDS),
      })
      .readonly(),
    words: z
      .array(z.object({ address: IndexSchema, value: IndexSchema }).readonly())
      .max(MAX_ROM_WORDS)
      .readonly(),
    address: z.array(SignalRefSchema).max(MAX_ADDRESS_BITS).readonly(),
    dataIn: z.array(SignalRefSchema).max(MAX_DATA_BITS).readonly(),
    write: SignalRefSchema.optional(),
    clock: SignalRefSchema.optional(),
  })
  .readonly();

const NandSchema = z.object({ a: SignalRefSchema, b: SignalRefSchema }).readonly();

const NetlistSourceSchema = z
  .object({
    inputCount: IndexSchema.max(MAX_SIGNALS),
    nands: z.array(NandSchema).max(MAX_SIGNALS).readonly(),
    outputs: z.array(SignalRefSchema).max(MAX_SIGNALS).readonly(),
    memories: z.array(MemorySourceSchema).max(MAX_MEMORIES).readonly().optional(),
  })
  .readonly() satisfies z.ZodType<NetlistSource>;

const MaxTicksSchema = z.number().int().min(1).max(MAX_SETTLE_TICKS);

export const ToEngineSchema = z.discriminatedUnion("type", [
  z
    .object({ type: z.literal("load"), source: NetlistSourceSchema, seed: z.number().int() })
    .readonly(),
  z.object({ type: z.literal("setInput"), index: IndexSchema, value: BitSchema }).readonly(),
  z.object({ type: z.literal("settle"), maxTicks: MaxTicksSchema }).readonly(),
  z.object({ type: z.literal("play") }).readonly(),
  z.object({ type: z.literal("pause") }).readonly(),
  z.object({ type: z.literal("step") }).readonly(),
  z
    .object({
      type: z.literal("setSpeed"),
      stepsPerSecond: z.number().min(MIN_STEPS_PER_SECOND).max(MAX_STEPS_PER_SECOND),
    })
    .readonly(),
]);
export type ToEngine = z.infer<typeof ToEngineSchema>;

const CompileErrorSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("SignalOutOfRange"), ref: SignalRefSchema }).readonly(),
  z.object({ type: z.literal("InvalidInputCount"), inputCount: z.number() }).readonly(),
  z.object({ type: z.literal("InvalidMemory"), block: IndexSchema }).readonly(),
]) satisfies z.ZodType<CompileError>;

const EngineErrorSchema = z.union([
  CompileErrorSchema,
  z.object({ type: z.literal("BadMessage") }).readonly(),
]);

export const FromEngineSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("state"),
      tick: IndexSchema,
      stable: z.boolean(),
      outputs: z.array(BitSchema).readonly(),
      clock: BitSchema,
      running: z.boolean(),
    })
    .readonly(),
  z.object({ type: z.literal("error"), error: EngineErrorSchema }).readonly(),
]);
export type FromEngine = z.infer<typeof FromEngineSchema>;
