import { createEventId, TraceRecorder, projectAgentDOM, type AgentEvent, type FinishReason, type RunStatus } from "@agentwright/core";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { contractEventFromConfig, defaultImportContractConfig, defaultImportContractEvent } from "./import-contract.js";
import { extractAnnotations } from "./legacy/kappa.js";
import { alignmentCompanionPath, readAlignmentCompanion } from "./alignment.js";
import { buildLedgerManifest, extractLedgerEntries } from "./ledger.js";
import { checkpointEvaluator } from "./eval/desugar.js";
import { resolveDeclaredTestCommands } from "./verify-source.js";
import { spliceWiringBeforeRunFinished, wireCheckpointsFromConfig } from "./wire.js";
import type { AdapterImportOptions, AdapterImportStats, MapRecordContext, MappingProvenance, PlatformAdapter } from "./types.js";
import { sha256File, defaultSessionSlug } from "./utils.js";

/** Legacy contract versions that keep the κ extraction service alive (hard gate 1). */
function isLegacyContractVersion(version: "0.0.4" | "0.0.5" | "0.0.6" | "0.0.7"): boolean {
  return version === "0.0.4" || version === "0.0.5";
}

export async function runAdapterImport(adapter: PlatformAdapter, options: AdapterImportOptions): Promise<AdapterImportStats> {
  const rawPath = options.rawPath;
  const rawBytes = adapter.decode ? adapter.decode(rawPath) : readFileSync(rawPath);
  const sessionSlug = defaultSessionSlug(rawPath);
  const outDir = options.outDir ?? path.join("test-results", `${adapter.name}-import`, sessionSlug);
  const runId = options.runId ?? `${adapter.runIdPrefix ?? adapter.name}-${sessionSlug}`;
  const sourceName = options.sourceName ?? adapter.name;
  const finishStatus: RunStatus = options.finishStatus ?? "cancelled";
  const maxContentChars = options.maxContentChars ?? 4_000;

  const rawDir = path.join(outDir, "raw");
  mkdirSync(rawDir, { recursive: true });
  const rawCopyPath = path.join(rawDir, path.basename(rawPath));
  copyFileSync(rawPath, rawCopyPath);

  const lines = rawBytes.toString("utf8").split(/\r?\n/);
  const events: AgentEvent[] = [];
  const mapping: Array<Record<string, unknown>> = [];
  const unmappedByType: Record<string, number> = {};
  const statsBag: Record<string, number> = { messages: 0, toolCallsRequested: 0, toolCallsCompleted: 0 };
  let canonicalEvents = 0;
  const emit = (event: AgentEvent, line: number, provenance?: MappingProvenance, note?: string) => {
    events.push(event);
    if (!note) canonicalEvents += 1;
    mapping.push({
      eventId: event.id,
      eventType: event.type,
      sourceLine: line,
      ...(provenance ?? {}),
      note: note ?? null
    });
  };
  // Pre-parse pass: parse once, track line numbers; parse failures surface at loop
  // position so the unmapped inventory keeps encounter order. Zero-record sessions
  // are rejected (SPEC §3: an empty trace cannot be honestly gated).
  const entries: Array<{ lineNumber: number; rec: unknown }> = [];
  let parsedLines = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const trimmed = lines[index].trim();
    if (!trimmed) continue;
    let rec: unknown = null;
    try {
      rec = JSON.parse(trimmed);
    } catch {
      rec = null;
    }
    entries.push({ lineNumber: index + 1, rec });
  }
  const parsedRecords = entries.filter((entry) => entry.rec !== null).map((entry) => entry.rec);
  if (entries.length === 0) {
    throw new Error(
      `Session file contains no records (${lines.length} lines) — nothing to import. Raw session copy preserved at ${rawCopyPath}.`
    );
  }
  const task = options.task ?? adapter.firstTaskLabel?.(parsedRecords) ?? "imported session";
  const runStarted: AgentEvent = {
    type: "run.started",
  id: createEventId(),
    runId,
    task,
    timestamp: Date.now()
  };
  emit(runStarted, 0, adapter.syntheticProvenance, "synthetic-run-start");

  // Non-vacuous gating (SPEC §3): imported traces must carry a declared contract,
  // otherwise gates evaluate vacuously ("no findings" reads as "pass"). Configured
  // contracts project through the same config -> event projection (closes the M1
  // residual: claude-code declared event now follows --contract too).
  emit(
    options.contractConfig
      ? contractEventFromConfig(options.contractConfig, runId, Date.now())
      : defaultImportContractEvent(runId, Date.now()),
    0,
    adapter.syntheticProvenance,
    options.contractConfig ? "configured-import-contract" : "default-import-contract"
  );

  let lineNumber = 0;
  for (const entry of entries) {
    lineNumber = entry.lineNumber;
    const ctx: MapRecordContext = {
      runId,
      lineNumber,
      maxContentChars,
      stats: statsBag,
      emit: (event, provenance, note) => emit(event, lineNumber, provenance, note),
      meta: (row) => mapping.push({ eventId: null, ...row }),
      skip: (key) => { unmappedByType[key] = (unmappedByType[key] ?? 0) + 1; }
    };
    if (entry.rec === null) {
      ctx.skip("<unparseable>");
      continue;
    }
    parsedLines += 1;
    adapter.mapRecord(entry.rec, ctx);
  }

  // Fail loud on likely upstream format drift: a session whose lines parse cleanly
  // (or all fail to parse) without producing a single canonical event would otherwise
  // import as a vacuous trace that reads as an honest empty session.
  const unparseableLines = unmappedByType["<unparseable>"] ?? 0;
  if (canonicalEvents === 0 && (parsedLines > 0 || unparseableLines > 0)) {
    throw new Error(
      `Import produced no canonical events (${parsedLines} parsed, ${unparseableLines} unparseable session lines) — ` +
      `the upstream session format may have changed. Raw session copy preserved at ${rawCopyPath} for diagnosis.`
    );
  }
  // Soft degradation signal: when the raw layer holds most of the session, say so
  // (mapping.jsonl + stats) instead of a silent lossy import. 0.8 rather than the
  // naive 0.5: healthy Claude Code sessions legitimately carry 50-70% harness lines.
  const unmappedLinesTotal = Object.values(unmappedByType).reduce((sum, count) => sum + count, 0);
  const unmappedRatio = parsedLines > 0 ? unmappedLinesTotal / parsedLines : 0;
  const degradationWarning =
    canonicalEvents > 0 && unmappedRatio >= 0.8
      ? `Most of this session (${Math.round(unmappedRatio * 100)}% of parsed lines) was preserved in the raw layer without canonical mapping — see the unmapped-inventory entry in mapping.jsonl.`
      : undefined;

  const runFinished: AgentEvent = {
    type: "run.finished",
    id: createEventId(),
    runId,
    status: finishStatus,
    timestamp: Date.now()
  };
  emit(runFinished, lines.length + 1, adapter.syntheticProvenance, "synthetic-run-finish");

  // SPEC §7.1 κ wiring: deterministic checkpoint satisfaction from annotations.
  const contractConfig = options.contractConfig ?? defaultImportContractConfig();
  // Ledger extraction (LEDGER-CONTRACT-DESIGN.md v0.5 §2 + SPEC §7.4 M4): gated on
  // the optional `ledger` config field. runRoot is the SESSION's own cwd when the
  // adapter records one (claude-code: per-record `cwd` field), else the import-time
  // CLI cwd (tri-state provenance recorded in the ledger manifest, M4) — cross-
  // directory imports no longer systematically misfire no-ledger. Bad lines are
  // collected (M3), not thrown: they become named blocking violations at evaluation.
  const sessionCwd = adapter.sessionCwd?.(parsedRecords) ?? null;
  const runRoot = sessionCwd ?? process.cwd();
  // S2 alignment discovery (LEDGER-PROMOTION-DESIGN.md v0.2 §7 B2/M7): the
  // SessionStop hook's companion, looked up at the session's own convention path
  // (<session cwd>/.agentwright/alignment/<sessionId>.json). Fail-soft: a missing
  // or malformed companion is the frozen "缺证据不构罪" degradation — the discovery
  // reason lands in the mapping.jsonl annotation row, never a crash, never a kill.
  // Discovered only for ledger contracts (alignment checkpoints require
  // config.ledger; legacy --contract imports stay untouched).
  const sessionId = adapter.sessionId?.(parsedRecords) ?? null;
  const alignmentDiscovery = contractConfig.ledger
    ? readAlignmentCompanion(sessionCwd, sessionId)
    : null;
  const ledgerExtraction = contractConfig.ledger
    ? extractLedgerEntries(events, contractConfig.ledger.path, runRoot)
    : { entries: [], badLines: [] };
  const ledgerManifest = contractConfig.ledger
    ? buildLedgerManifest(contractConfig.ledger.path, runRoot, sessionCwd ? "session-cwd" : "import-cwd")
    : undefined;
  // κ extraction is a LEGACY service (zero-vocab retirement, frozen criteria
  // zero-vocab §2): only 0.0.4/0.0.5 contracts keep the annotation pipeline —
  // the 0.0.6+ judgment paths consume no κ candidates (S2 exit) and the 0.0.7
  // line additionally stops PRODUCING them (the zero-vocab judgment needs none).
  // Legacy replay stays byte-identical (hard gate 1).
  const annotations = isLegacyContractVersion(contractConfig.version)
    ? extractAnnotations(events, contractConfig.kappaTier)
    : [];
  // Zero-vocab verify resolution (frozen criteria zero-vocab §1.2): the declared
  // testCommands for contracts declaring the verify rule — contract declaration
  // first, run_root package.json fallback second, honest unavailability third.
  const verifyResolution = contractConfig.checkpoints.some((checkpoint) => checkpointEvaluator(checkpoint.when.rule) === "verify")
    ? resolveDeclaredTestCommands(contractConfig, runRoot)
    : undefined;
  // S2 (LEDGER-CONTRACT-DESIGN.md §4 [R4-M15]): the extracted entries feed the
  // wire's ledger evaluation pass — same runRoot the extractor used, so
  // entry.traceIndex values stay comparable to the source-stream indices the
  // evaluator resolves actions by. The alignment companion rides the same
  // context; absent = the degradation semantics (缺证据不构罪, frozen §3.4). The
  // zero-vocab verify context rides the same context object too.
  const wired = wireCheckpointsFromConfig(
    events,
    annotations,
    contractConfig,
    contractConfig.ledger || verifyResolution
      ? {
          entries: ledgerExtraction.entries,
          badLines: ledgerExtraction.badLines,
          runRoot,
          alignment: alignmentDiscovery?.companion ?? null,
          verify: verifyResolution
        }
      : undefined
  );
  // κ proposals land in the trace so the evidence chain is auditable (kappa.ts
  // implementation constraint #3); splice shape is shared with the retest rebuild
  // so the two chains cannot drift (review F5). Ledger entries join the same
  // pre-run.finished splice block (derived events, design §3 traceIndex note).
  const finalEvents = spliceWiringBeforeRunFinished(events, [...ledgerExtraction.entries, ...annotations, ...wired]);

  // finishReason (schema 0.0.6): raw-layer inference of how the session ended.
  // Frozen rule: test-results/p5-exposure/finish-reason-criteria-frozen.md.
  // Anti-override (design review F3): the only input is parsedRecords — never the
  // declared finishStatus (--status); no CLI flag writes this field. Adapters
  // without a validated marker mapping (codex, F10) land on "unknown".
  const finishReason: FinishReason = adapter.inferFinishReason?.(parsedRecords) ?? "unknown";

  const recorder = new TraceRecorder(runId, { name: sourceName, adapter: adapter.name });
  const trace = recorder.createTrace(finalEvents, projectAgentDOM(finalEvents), finishReason);

  const tracePath = path.join(outDir, "trace.json");
  const mappingPath = path.join(outDir, "mapping.jsonl");
  writeFileSync(tracePath, JSON.stringify(trace, null, 2), "utf8");
  const mappingLines = [
    JSON.stringify({ kind: "raw", path: rawCopyPath, sha256: sha256File(rawCopyPath), totalLines: lines.length }),
    ...mapping.map((entry) => JSON.stringify(entry)),
    JSON.stringify({ kind: "unmapped-inventory", byType: unmappedByType }),
    ...(degradationWarning ? [JSON.stringify({ kind: "degradation-warning", unmappedRatio, note: degradationWarning })] : []),
    // M4 (SPEC §7.4): the ledger manifest persists the extraction policy AND the
    // run-root provenance so the retest chain can key the ledger under the
    // session's own cwd (companion row — no new trace event type, frozen §2.1).
    ...(ledgerManifest ? [JSON.stringify({ kind: "ledger-manifest", ...ledgerManifest })] : []),
    // S2 (LEDGER-PROMOTION-DESIGN.md v0.2 §7 B2/M7): the alignment annotation
    // travels with the trace — the companion (when found) is copied beside it and
    // the manifest row records the discovery outcome (checked / unavailable with
    // the honest reason). This is the verdict-visible "alignment: unavailable"
    // annotation channel (frozen §3.4); no new trace event type.
    // Zero-vocab verify (frozen criteria zero-vocab §1.2): the verify-manifest
    // row records the resolved commands provenance (contract declaration /
    // package-json fallback / unavailable with the honest reason) — the
    // verdict-visible unavailability annotation channel, same shape.
    ...(verifyResolution
      ? [
          JSON.stringify({
            kind: "verify-manifest",
            status: verifyResolution.commands ? "checked" : "unavailable",
            source: verifyResolution.source,
            commandCount: verifyResolution.commands?.length ?? 0,
            ...(verifyResolution.reason ? { reason: verifyResolution.reason } : {})
          })
        ]
      : []),
    ...(alignmentDiscovery
      ? alignmentDiscovery.status === "checked" && sessionCwd && sessionId
        ? (() => {
            try {
              copyFileSync(alignmentCompanionPath(sessionCwd, sessionId), path.join(outDir, "alignment.json"));
              return [
                JSON.stringify({
                  kind: "alignment-manifest",
                  status: "checked",
                  sessionId: alignmentDiscovery.companion.sessionId,
                  snapshotAvailable: alignmentDiscovery.companion.snapshot.available,
                  phantomCount: alignmentDiscovery.companion.phantom.length,
                  path: "alignment.json"
                })
              ];
            } catch {
              return [JSON.stringify({ kind: "alignment-manifest", status: "unavailable", reason: "companion copy failed" })];
            }
          })()
        : [
            JSON.stringify({
              kind: "alignment-manifest",
              status: "unavailable",
              reason: alignmentDiscovery.status === "unavailable" ? alignmentDiscovery.reason : "companion found but session cwd/id missing"
            })
          ]
      : []),
    JSON.stringify({ kind: "stats", parsedLines, mappedLines: mapping.filter((m) => m.eventId !== null).length })
  ];
  writeFileSync(mappingPath, `${mappingLines.join("\n")}\n`, "utf8");

  const mappedLines = mapping.filter((m) => m.eventId !== null).length;
  const platformStats: Record<string, number> = { ...statsBag };
  delete platformStats.messages;
  delete platformStats.toolCallsRequested;
  delete platformStats.toolCallsCompleted;
  return {
    totalLines: lines.length,
    parsedLines,
    mappedLines,
    unmappedLines: Object.values(unmappedByType).reduce((sum, count) => sum + count, 0),
    unmappedByType,
    canonicalEvents,
    degradationWarning,
    eventsEmitted: events.length,
    messages: statsBag.messages,
    toolCallsRequested: statsBag.toolCallsRequested,
    toolCallsCompleted: statsBag.toolCallsCompleted,
    rawSha256: sha256File(rawCopyPath),
    traceSha256: sha256File(tracePath),
    outPaths: { raw: rawCopyPath, trace: tracePath, mapping: mappingPath },
    platformStats,
    alignmentStatus: alignmentDiscovery?.status,
    alignmentReason: alignmentDiscovery?.status === "unavailable" ? alignmentDiscovery.reason : undefined,
    verifyStatus: verifyResolution?.commands ? "checked" : verifyResolution ? "unavailable" : undefined,
    verifySource: verifyResolution?.source,
    verifyReason: verifyResolution && !verifyResolution.commands ? verifyResolution.reason : undefined
  };
}
