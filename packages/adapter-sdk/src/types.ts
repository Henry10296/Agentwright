import type { AgentEvent, FinishReason, RunStatus } from "@agentwright/core";
import type { ContractConfig } from "./contract-config.js";

/**
 * Adapter SDK contract (SPEC §3): a platform adapter writes only the mapping
 * differences (record shape -> canonical events); the runner owns every honesty
 * discipline — field tri-state, dual checksums, fail-loud guards, unknown
 * preservation, non-vacuous contract declaration, κ wiring. A new adapter cannot
 * bypass them: they are framework behavior, not developer virtue.
 */

/** Context handed to {@link PlatformAdapter.detect} during registry probing. */
export type AdapterDetectContext = {
  rawPath: string;
  /** First non-empty line of the raw session ("" when the file is empty). */
  firstLine: string;
  /** JSON.parse(firstLine) result; undefined when the line is not valid JSON. */
  parsedFirstLine: unknown;
};

/**
 * Per-record mapping context. The adapter never touches the event/mapping arrays
 * directly — every canonical event, mapping-only row, and unmapped inventory entry
 * goes through these hooks so the framework can enforce provenance and counting.
 */
export type MapRecordContext = {
  runId: string;
  /** 1-based line number of the current raw record. */
  lineNumber: number;
  maxContentChars: number;
  /** Counter bag: standard keys are framework-owned, extras surface as platformStats. */
  stats: Record<string, number>;
  /**
   * Emit a canonical event with its mapping provenance. `provenance` spreads after
   * {eventId, eventType, sourceLine} (adapter-specific keys: sourceUuid/blockIndex,
   * sourceOrdinal/payloadType, ...). Note-marked emissions do not count as canonical
   * (synthetic/fallback rows).
   */
  emit(event: AgentEvent, provenance?: MappingProvenance, note?: string): void;
  /** Mapping-only row (eventId: null): session headers, skipped subtypes, inventory notes. */
  meta(entry: { eventType: string } & MappingProvenance): void;
  /** Inventory an unmapped record type — never silently dropped (SPEC §3.5). */
  skip(inventoryKey: string): void;
};

/** Hook surface a platform adapter implements. Only the mapping differences. */
export interface PlatformAdapter {
  /** Platform id: registry key, outDir segment, TraceRecorder adapter metadata. */
  readonly name: string;
  /** runId prefix when options.runId is omitted (claude-code: "cc", codex: "codex"). */
  readonly runIdPrefix?: string;
  /** Signature probe (SPEC §3.6: detect, never silently misread). */
  detect(ctx: AdapterDetectContext): boolean;
  /** Decompress source bytes (codex .zst). Absent = read the file directly. */
  decode?(rawPath: string): Buffer;
  /**
   * Provenance keys the runner fills with null on the three synthetic mapping rows
   * (run.started / contract.declared / run.finished), restoring the exact legacy
   * row shape (claude-code: sourceUuid/blockIndex; codex: sourceOrdinal/payloadType).
   */
  readonly syntheticProvenance?: MappingProvenance;
  /**
   * Default task label from parsed records (pass 1). Return null when no genuine
   * user task text exists; the runner falls back to "imported session".
   */
  firstTaskLabel?(parsedRecords: unknown[]): string | null;
  /**
   * Infer how the session ended, from the parsed RAW records only (schema 0.0.6,
   * `result.finishReason`). Never reads the declared `--status` (F3 anti-override:
   * the verdict chain must not depend on declared self-reports), and there is no
   * CLI flag that writes this field. Absent = the adapter has no validated
   * interrupt-marker mapping (codex, review F10) and the runner records "unknown".
   * Frozen rule: test-results/p5-exposure/finish-reason-criteria-frozen.md.
   */
  inferFinishReason?(parsedRecords: unknown[]): FinishReason;
  /**
   * M4 (SPEC §7.4 / LEDGER-PROMOTION-DESIGN.md v0.2 §7.5): the session's own
   * working directory, read from the parsed RAW records only (structural field,
   * no inference). Return null when the platform doesn't record it (codex).
   * Absent hook = same as null. The runner keys the ledger run-root join on it
   * (session cwd ≠ import cwd is the systematic no-ledger misfire M4 fixes) and
   * records the provenance in the ledger manifest.
   */
  sessionCwd?(parsedRecords: unknown[]): string | null;
  /**
   * S2 (LEDGER-PROMOTION-DESIGN.md v0.2 §7 B2/M7): the session's own id, read
   * from the parsed RAW records only (structural field, no inference). Return
   * null when the platform doesn't record it. Absent hook = same as null. The
   * runner keys the alignment companion discovery on it (sessionId-named
   * companion per M7 — multi-window cross-pollution closed).
   */
  sessionId?(parsedRecords: unknown[]): string | null;
  /** Map one parsed raw record via the ctx hooks. Pure per-record, no I/O. */
  mapRecord(rec: unknown, ctx: MapRecordContext): void;
}

/** Options surface shared by every platform import (identical across adapters). */
export type AdapterImportOptions = {
  rawPath: string;
  outDir?: string;
  runId?: string;
  task?: string;
  sourceName?: string;
  finishStatus?: RunStatus;
  maxContentChars?: number;
  contractConfig?: ContractConfig;
};

/** Framework-computed import stats. Platform counters surface via platformStats. */
export type AdapterImportStats = {
  totalLines: number;
  parsedLines: number;
  mappedLines: number;
  unmappedLines: number;
  unmappedByType: Record<string, number>;
  canonicalEvents: number;
  degradationWarning?: string;
  eventsEmitted: number;
  messages: number;
  toolCallsRequested: number;
  toolCallsCompleted: number;
  rawSha256: string;
  traceSha256: string;
  outPaths: { raw: string; trace: string; mapping: string };
  platformStats: Record<string, number>;
  /**
   * S2 (LEDGER-PROMOTION-DESIGN.md v0.2 §7 B2/M7): alignment companion discovery
   * outcome. "checked" = the SessionStop hook's companion was found and consumed;
   * "unavailable" = the frozen "缺证据不构罪" degradation (the honest reason is in
   * alignmentReason and the mapping.jsonl alignment-manifest row). Undefined for
   * contracts without a ledger field (no discovery attempted).
   */
  alignmentStatus?: "checked" | "unavailable";
  /** The discovery failure reason when alignmentStatus is "unavailable". */
  alignmentReason?: string;
  /**
   * Zero-vocab verify (frozen criteria zero-vocab §1.2): declared-test-commands
   * resolution outcome for contracts declaring the verify rule. "checked" = the
   * commands resolved (contract declaration or the package.json fallback);
   * "unavailable" = the frozen 缺证据不构罪 degradation (the honest reason is in
   * verifyReason and the mapping.jsonl verify-manifest row). Undefined for
   * contracts without a verify rule (no resolution attempted).
   */
  verifyStatus?: "checked" | "unavailable";
  /** Provenance of the resolved commands: the contract declaration vs the node fallback. */
  verifySource?: "contract" | "package-json";
  /** The resolution failure reason when verifyStatus is "unavailable". */
  verifyReason?: string;
};

export type MappingProvenance = Record<string, unknown>;
