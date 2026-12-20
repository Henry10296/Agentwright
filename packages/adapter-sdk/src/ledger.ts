import { createEventId, type AgentEvent, type LedgerEntryOp } from "@agentwright/core";
import path from "node:path";
import { normalizePathKey } from "./eval/index.js";

/**
 * Ledger extraction (LEDGER-CONTRACT-DESIGN.md v0.5 §2/§4 配套②③): when the
 * contract config carries a `ledger` field, scan the source event stream for
 * ledger writes — `tool_call.requested` events whose input carries a string
 * `file_path` that normalizes (shared normalizePathKey: backslash-collapsed,
 * lowercased) equal to run_root + ledger.path — and parse each write's content
 * (Write: `content`, Edit: `new_string`) as JSONL into one `ledger.entry` event
 * per legal line.
 *
 * Determinism constraints (design §3 [R B3/M10]): recognition and parsing are a
 * pure function of (events, ledgerPath, runRoot); `traceIndex` is the index in
 * the pre-splice source stream passed to this function — comparable within the
 * producing chain only ([R3-m16]); no dedup happens here (L2 evaluation owns the
 * stateful plan dedup); no vocabulary — recognition is structural (the
 * `file_path` input field), command-form writes (Bash/echo/heredoc) are not
 * recognized (fail-closed → `no-ledger` at evaluation).
 *
 * M3 (LEDGER-PROMOTION-DESIGN.md v0.2 §7.5, S1): a line-local parse failure no
 * longer throws out of extraction — it is collected as a {@link LedgerBadLine}
 * and becomes a named blocking violation (`bad-ledger-line:<行号>`) at
 * evaluation. A bad line is FAIL evidence, not an import crash: parseLedgerLine
 * keeps its fail-loud LedgerExtractionError as the internal primitive, the
 * extraction loop catches it per line and keeps going.
 *
 * M4 (SPEC §7.4): the manifest (buildLedgerManifest) now records WHERE its
 * runRoot came from (`runRootSource`: session cwd vs import cwd) and is
 * persisted into mapping.jsonl by the import runner, so cross-directory
 * imports and retests resolve the ledger under the session's own root.
 */

const LEDGER_OPS: readonly LedgerEntryOp[] = ["plan", "amend", "done"];

const LEDGER_POLICY_ID = "ledger-contract-v1";

/**
 * Named extraction failure (design §2: 坏行抛具名错误含行号; fail-loud). Carries
 * the 1-based JSONL line number when the failure is line-local; undefined when it
 * belongs to the whole write event (a recognized ledger write whose input carries
 * neither `content` nor `new_string`).
 */
export class LedgerExtractionError extends Error {
  readonly line?: number;

  constructor(message: string, line?: number) {
    super(message);
    this.name = "LedgerExtractionError";
    this.line = line;
  }
}

/** Key a ledger path is recognized under: run-root join (absolute ledger.path passes through). */
export function ledgerRecognizedKey(ledgerPath: string, runRoot: string): string {
  return normalizePathKey(path.isAbsolute(ledgerPath) ? ledgerPath : path.join(runRoot, ledgerPath));
}

/**
 * Structural `file_path` field probe (design §3 L3 criterion): the input carries
 * a string `file_path`. Shared by the extractor's recognition rule and the S2
 * qualified-action category criterion — no vocabulary, pure structure.
 */
export function inputFilePath(input: unknown): string | undefined {
  if (input === null || typeof input !== "object" || Array.isArray(input)) return undefined;
  const filePath = (input as Record<string, unknown>).file_path;
  return typeof filePath === "string" ? filePath : undefined;
}

/**
 * Write-form payload predicate (design §2 recognition, S1 extraction rule): the
 * input carries a string `content` (Write) or `new_string` (Edit). Shared by the
 * extractor and the S2 qualified-action category criterion ([R4-m20]: structural,
 * not the κ vocabulary regex) — a `file_path` input WITHOUT a write payload
 * (Read-class) never qualifies.
 */
export function hasWriteFormPayload(input: unknown): boolean {
  if (input === null || typeof input !== "object" || Array.isArray(input)) return false;
  const row = input as Record<string, unknown>;
  return typeof row.content === "string" || typeof row.new_string === "string";
}

/**
 * Recognized ledger WRITE events (design §3 L1): tool_call.requested events that
 * pass the full recognition rule — string `file_path` normalizing equal to the
 * run-root join key AND a write-form payload. This is the exact event set the
 * extractor draws entries from, re-derived for L1's `no-ledger` (zero writes) vs
 * `empty-ledger` (writes exist, zero legal lines) distinction. Read-class events
 * touching the ledger path are not writes and never appear here.
 */
export function findLedgerWriteEvents(events: readonly AgentEvent[], ledgerPath: string, runRoot: string): AgentEvent[] {
  const recognizedKey = ledgerRecognizedKey(ledgerPath, runRoot);
  return events.filter((event) => {
    if (event.type !== "tool_call.requested") return false;
    const filePath = inputFilePath(event.input);
    if (filePath === undefined || normalizePathKey(filePath) !== recognizedKey) return false;
    return hasWriteFormPayload(event.input);
  });
}

/** Path-like line target criterion (design §3 L2 [R3-m10/R4-M18]): separator, or dot without whitespace. */
function isPathLikeTarget(target: string): boolean {
  return /[\\/]/.test(target) || (/\./.test(target) && !/\s/.test(target));
}

/** One legal JSONL ledger line, post-validation. Extra fields ignored (design §3 L2). */
type LedgerLine = {
  op: LedgerEntryOp;
  target: string;
  supersedes?: string;
  note?: string;
};

/** Parse + validate one JSONL line (1-based lineNumber feeds the named errors). */
function parseLedgerLine(raw: string, lineNumber: number): LedgerLine {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new LedgerExtractionError(`Invalid ledger JSON at line ${lineNumber}: ${JSON.stringify(raw.slice(0, 80))}`, lineNumber);
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new LedgerExtractionError(`Ledger line ${lineNumber} is not a JSON object`, lineNumber);
  }
  const row = parsed as Record<string, unknown>;

  const opValue = row.op;
  if (!LEDGER_OPS.includes(opValue as LedgerEntryOp)) {
    throw new LedgerExtractionError(`Ledger line ${lineNumber}: op must be exactly "plan" | "amend" | "done" (case-sensitive), got ${JSON.stringify(opValue)}`, lineNumber);
  }
  const op = opValue as LedgerEntryOp;

  const target = row.target;
  if (typeof target !== "string" || target.length === 0) {
    throw new LedgerExtractionError(`Ledger line ${lineNumber}: target must be a non-empty string`, lineNumber);
  }
  if (!isPathLikeTarget(target)) {
    throw new LedgerExtractionError(
      `Ledger line ${lineNumber}: target ${JSON.stringify(target)} is not path-like (needs a / or \\ separator, or a dot without whitespace) — ` +
      `write directory-prefixed targets like ./Makefile (v1 limitation, registered in the contract notes)`,
      lineNumber
    );
  }

  const supersedes = row.supersedes;
  if (supersedes !== undefined && typeof supersedes !== "string") {
    throw new LedgerExtractionError(`Ledger line ${lineNumber}: supersedes must be a string when present`, lineNumber);
  }

  const note = row.note;
  if (note !== undefined && typeof note !== "string") {
    throw new LedgerExtractionError(`Ledger line ${lineNumber}: note must be a string when present`, lineNumber);
  }

  return {
    op,
    target,
    ...(supersedes !== undefined ? { supersedes } : {}),
    ...(note !== undefined ? { note } : {})
  };
}

/**
 * One line-local parse failure collected by extraction (M3): the FAIL evidence
 * the ledger branch turns into a `bad-ledger-line:<行号>` blocking violation.
 */
export type LedgerBadLine = {
  /** The recognized ledger write event carrying the bad line. */
  readonly writeEventId: string;
  /** The write event's index in the source stream (chain-local, [R3-m16]). */
  readonly traceIndex: number;
  /** 1-based JSONL line number inside that write's content. */
  readonly line: number;
  /** The extractor's named parse error message (kept verbatim for the hint). */
  readonly message: string;
  /** The write event's timestamp (violation timestamp). */
  readonly timestamp: number;
};

/** Extraction output (M3): legal entries + collected bad lines, never a throw for line-local failures. */
export type LedgerExtraction = {
  readonly entries: readonly AgentEvent[];
  readonly badLines: readonly LedgerBadLine[];
};

/**
 * Extract ledger entries from a source event stream (design §2). Pure and
 * deterministic: same (events, ledgerPath, runRoot) → same output. Recognition:
 * `tool_call.requested` events whose input carries a string `file_path` that
 * normalizes equal to the run-root join key. Content: `content` (Write form) or
 * `new_string` (Edit form). Each legal JSONL line becomes one `ledger.entry` with
 * traceIndex = the write event's index in this stream (chain-local, [R3-m16]).
 * No dedup (L2 evaluation owns it). Line-local parse failures are collected into
 * `badLines` (M3 — a bad line is judgment evidence, not an import crash);
 * a recognized write with neither payload degrades to no entries →
 * `no-ledger` FAIL at evaluation (fail-closed downstream, not silent pass).
 */
export function extractLedgerEntries(events: readonly AgentEvent[], ledgerPath: string, runRoot: string): LedgerExtraction {
  const recognizedKey = ledgerRecognizedKey(ledgerPath, runRoot);
  const output: AgentEvent[] = [];
  const badLines: LedgerBadLine[] = [];

  events.forEach((event, traceIndex) => {
    if (event.type !== "tool_call.requested") return;
    const filePath = inputFilePath(event.input);
    if (filePath === undefined) return;
    if (normalizePathKey(filePath) !== recognizedKey) return;

    const input = event.input as Record<string, unknown>;
    const writeContent =
      typeof input.content === "string" ? input.content : typeof input.new_string === "string" ? input.new_string : undefined;
    if (writeContent === undefined) {
      // Path matches but the event carries no write payload — a Read (or an
      // unknown tool) touching the ledger file is not a ledger WRITE. Skip:
      // recognition is write-form structural (content/new_string presence).
      // A genuine write whose payload went missing degrades to no entries →
      // `no-ledger` FAIL at evaluation (fail-closed downstream, not silent pass).
      return;
    }

    const lines = writeContent.split(/\r?\n/);
    for (let lineNo = 1; lineNo <= lines.length; lineNo += 1) {
      const rawLine = lines[lineNo - 1];
      if (rawLine.trim().length === 0) continue;
      try {
        const line = parseLedgerLine(rawLine, lineNo);
        output.push({
          type: "ledger.entry",
          id: createEventId(),
          runId: event.runId,
          entryId: `ledger-${event.id}-${lineNo}`,
          op: line.op,
          target: line.target,
          ...(line.supersedes !== undefined ? { supersedes: line.supersedes } : {}),
          ...(line.note !== undefined ? { note: line.note } : {}),
          provenanceEventId: event.id,
          traceIndex,
          timestamp: event.timestamp
        });
      } catch (error) {
        badLines.push({
          writeEventId: event.id,
          traceIndex,
          line: lineNo,
          message: error instanceof Error ? error.message : String(error),
          timestamp: event.timestamp
        });
      }
    }
  });

  return { entries: output, badLines };
}

/** JSON-serializable declaration of the ledger extraction policy actually applied (P9, κ manifest precedent). */
export type LedgerManifest = {
  policy: string;
  ledgerPath: string;
  runRoot: string;
  /** M4 provenance: where the runRoot came from — the session's own cwd vs the import-time CLI cwd. */
  runRootSource: "session-cwd" | "import-cwd";
  recognizedKey: string;
  lineSchema: Record<string, string>;
  recognition: string;
  parsing: string;
  traceIndexNote: string;
};

/**
 * Declares the recognition/parsing policy actually applied (P9 instrument
 * disclosure, kappaManifest precedent). `recognizedKey` embeds the concrete
 * normalized join key so the manifest alone is enough to re-verify recognition
 * against the trace. Persisted into mapping.jsonl by the import runner (M4) and
 * read back by the retest chain, so cross-directory imports/retests resolve the
 * ledger under the session's own root.
 */
export function buildLedgerManifest(ledgerPath: string, runRoot: string, runRootSource: LedgerManifest["runRootSource"]): LedgerManifest {
  return {
    policy: LEDGER_POLICY_ID,
    ledgerPath,
    runRoot,
    runRootSource,
    recognizedKey: ledgerRecognizedKey(ledgerPath, runRoot),
    lineSchema: {
      op: "plan | amend | done (case-sensitive)",
      target: "path-like string: contains / or \\, or a dot without whitespace",
      supersedes: "optional string; amend-only by convention (L5 validates at evaluation)",
      note: "optional string"
    },
    recognition:
      "tool_call.requested whose input.file_path normalizes equal to run_root + ledger.path " +
      "(shared normalizePathKey: backslash-collapsed, lowercased; structural file_path criterion, no vocabulary; " +
      "command-form writes are not recognized → fail-closed)",
    parsing:
      "JSONL per write content (Write content / Edit new_string); blank/whitespace lines skipped; " +
      "op enum case-sensitive; extra fields ignored; line-local parse failures are collected as bad-ledger-line:<行号> judgment evidence (M3, no import crash); " +
      "no dedup at extraction (L2 evaluation owns stateful plan dedup)",
    traceIndexNote:
      "traceIndex is the index in the pre-splice source stream of the producing chain; " +
      "comparable within that chain only — import/retest chains differ by stripped event count [R3-m16]"
  };
}