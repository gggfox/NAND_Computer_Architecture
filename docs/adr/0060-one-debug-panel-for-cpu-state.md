# 60. One debug panel shows registers, memory, program counter and disassembly

Users cannot debug a CPU by looking at wires (#35). They need to see the CPU state as a programmer sees it. This ADR defines one debug panel for that purpose.

## Decisions

- **One panel, four parts.** The debug panel has these parts: registers, a memory table, the program counter with a disassembly list, and step controls.
- **Registers come from named probes.** The user tags chips in the circuit as `A`, `D` and `PC`. The tags are probe names ([ADR 59](0059-isa-interface-and-hack-first.md)). The `Isa` module lists the probe names that its ISA requires. The panel shows the live value of each probe. If a required probe is not tagged, the panel names the missing probe.
- **Memory table.** The panel shows the same memory view as the built-in RAM part (ADR 58). It is one component. The panel and the part dialog both use it. It shows an editable hex table, and it marks the last read and the last write.
- **Program counter and disassembly.** The panel shows a disassembly list of the program in ROM. `Isa.disassemble` produces each line. The line at the current program counter value is highlighted and scrolled into view.
- **Step controls.** The panel has three controls: step one instruction, run to a breakpoint, and pause.
- **Breakpoints.** The user sets or clears a breakpoint with a click on a line in the disassembly list. A line with a breakpoint shows a mark. The keyboard does the same with `Enter` or `Space` on the focused line. Run stops when the program counter equals the address of a breakpoint line.
- **ISA-agnostic engine.** The `simulation` feature knows no ISA (ADR 23). The panel lives in its own feature folder and reads probes through the public interface of `simulation`. All ISA knowledge comes from the `Isa` module ([ADR 59](0059-isa-interface-and-hack-first.md)).
- **Mobile and accessibility.** The panel follows ADR 3. On a phone it is a bottom sheet. On a wide screen it is a side panel. All controls work with touch, mouse and keyboard. The highlighted line, the breakpoint marks and the run state have text labels, not only colour. A live region announces when a run stops and why (breakpoint or pause).
- **Strings.** Every string goes through Paraglide in `en` and `es` (ADR 17).

## Consequences

- The memory view needs to be a reusable component. Issue #129 builds it. The panel work depends on it.
- The panel depends on the `Isa` interface and probe names from [ADR 59](0059-isa-interface-and-hack-first.md). It cannot show a program until an ISA module exists.
- A circuit without tagged probes still runs. The panel shows only the parts it can fill.
- Step and run controls need the engine to run many ticks and stop on a condition. Issue #38 (fast-forward) is related. The panel issue states how it stops on a program counter value.
- The work is split into two agent-scoped issues under #35.
