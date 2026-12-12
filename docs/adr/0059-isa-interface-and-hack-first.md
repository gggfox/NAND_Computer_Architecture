# 59. One `Isa` interface, with the Nand2Tetris Hack ISA first

The project needs a first ISA for users to build a CPU for. It needs an assembler and a reference emulator. A later RV32I CPU is the stretch goal (#35). The simulation engine must not know any ISA (ADR 23). The built-in memory parts are in ADR 58.

## Decisions

- **First teaching ISA: Hack.** The first ISA is the Nand2Tetris Hack ISA. It has 16-bit words and two registers, A and D, plus a program counter (PC). The project follows Nand2Tetris (ADR 1), so users can use the course material.
- **One `Isa` interface (strategy).** Each ISA is one module behind one `Isa` interface. The modules live in an ISA feature folder. The folder exports only `index.ts` (ADR 23). The simulation engine imports no ISA.
- **What the interface covers.**
  1. The word width in bits.
  2. The register list. Each entry has a name and a width.
  3. The probe names the ISA needs (see "Compare with the reference emulator").
  4. `assemble(text)`: returns `Result` with a program image. It never throws (ADR 28).
  5. `step(state)`: the reference emulator. It takes a machine state and returns the next state.
  6. `disassemble(word)`: returns the text of one instruction.
- **Made to fit RV32I.** The interface does not assume 16 bits or two registers. It allows 32-bit words and a register file of 32 registers. A later RV32I module adds no change to the interface (#42).
- **Hack assembly syntax is the course syntax.** The assembler accepts the syntax of the Nand2Tetris course exactly: `@value`, `@symbol`, `(LABEL)`, `dest=comp;jump`, predefined symbols (`R0` to `R15`, `SP`, `LCL`, `ARG`, `THIS`, `THAT`, `SCREEN`, `KBD`), variables from address 16, and `//` comments. Course programs run unchanged.
- **Compare with the reference emulator by named probes.** The user tags chips in the CPU with probe names, for example A, D and PC. The `Isa` module lists the probe names it needs. After each instruction the app compares the probe values with the emulator state. It shows the first difference, for example: "Your CPU differs at instruction 17 ...".

## Consequences

- A new ISA is one new module. No other feature changes.
- The `Isa` interface is the one place that knows words, registers and instructions. The engine, the editor and the memory parts stay ISA-agnostic.
- Tagging probes is a user step. The app cannot find A, D and PC in an arbitrary circuit (compare ADR 58: no automatic detection).
- The compare view compares registers and PC only. It does not compare memory in the first version.
- The memory parts come from ADR 58 (RAM 16K, ROM 32K, 16-bit words). Loading a program into ROM needs the hex loader (#39).
- The work is split into agent-scoped issues under #35: the `Isa` interface with the Hack assembler, the Hack reference emulator, and named probes with the compare view.
