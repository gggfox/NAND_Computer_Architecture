import { compareRun, hackIsa } from "~/features/isa";
import type {
  AssembleError,
  CompareError,
  CompareOutcome,
  CompareRequest,
  Isa,
  ProgramImage,
} from "~/features/isa";
import type { Result } from "~/shared/result";

export interface ComparableIsa {
  readonly name: string;
  readonly assemble: (text: string) => Result<ProgramImage, AssembleError>;
  readonly compare: (request: CompareRequest) => Result<CompareOutcome, CompareError>;
}

const comparable = <State>(isa: Isa<State>): ComparableIsa => ({
  name: isa.name,
  assemble: isa.assemble,
  compare: (request) => compareRun(isa, request),
});

export const COMPARABLE_ISAS: readonly ComparableIsa[] = [comparable(hackIsa)];
