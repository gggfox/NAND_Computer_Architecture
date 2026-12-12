# 58. Built-in ROM and RAM unlock after the user builds a small RAM (amends ADR 1)

ADR 1 says every logic chip, memory included, is built from NAND. It allows faster built-in parts "if large circuits become too slow". A CPU that runs a real program needs thousands of memory words. A RAM of that size built from NAND is too slow to simulate (ADR 2). This ADR allows built-in memory parts, and keeps the lesson of building memory from NAND.

## Decisions

- **Hybrid with an unlock.** The user first builds a small RAM from NAND, for example RAM8 or RAM64. When the user's chip passes the app's test for that memory chip, the larger built-in ROM and RAM parts unlock. The engine runs them with a fast built-in model, not with NAND gates.
- **No automatic detection.** The app does not look for memory inside arbitrary NAND circuits. User wiring varies, and a wrong guess gives wrong results. The unlock depends only on the test result.
- **Sizes.** The default word is 16 bits (Nand2Tetris style). Built-in RAM holds up to 16K words. Built-in ROM holds up to 32K words.
- **Word width is a setting on the part.** ADR 4 already stores bit width in the file format, so no format change is needed. A later RV32I design can set 32-bit words.
- **One box in the editor.** The part is one box with labeled pins: address, data in, data out, write and clock. A ROM has no data in, write or clock pin.
- **Memory view.** A double-click on the part opens a memory view. It shows an editable hex table of address and value. It highlights the last read and the last write. The ROM view has a "Load hex file" button (#39).

## Consequences

- ADR 1 stays true for logic. Memory is the one exception, and the user earns it.
- The engine needs a memory part kind with state that is not NAND gates. The part belongs to the simulation feature and must not know any ISA (ADR 23).
- The unlock test needs a reference model of the small memory chips. The app keeps the unlock state per project.
- A user who does not want the lesson cannot skip it. A later ADR can add a skip if users ask.
- The hex file format and its parser are decided in #39.
- The work is split into agent-scoped issues under #35: #129 (parts and memory view) and #130 (memory test and unlock).
