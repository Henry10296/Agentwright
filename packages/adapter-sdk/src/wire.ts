import { createEventId, type AgentEvent } from "@agentwright/core";
import type { ContractConfig } from "./contract-config.js";
import { evaluateContractCheckpoints, type LedgerEvalContext } from "./eval/index.js";
import { checkpointEvaluator, registerDesugarRule, listDesugarRules, type DesugarRuleShape } from "./eval/desugar.js";
// Re-export (zero-vocab verify wiring): the retest chain (packages/report) needs
// the evaluator-branch router to detect verify-rule contracts.
export { checkpointEvaluator } from "./eval/desugar.js";
import type { LedgerCheckpointResult, LedgerViolationDetail } from "./eval/ledger-eval.js";
import type { VerifyCheckpointResult } from "./eval/verify-eval.js";

/**
 * Wire engine (SPEC §7.1): contract config -> checkpoint satisfaction events.
 *
 * P3 thin shell (EVALUATOR-DESIGN.md §5/§6): rule adjudication lives in the
 * eval kernel (src/eval/) — desugar expands each checkpoint's {rule, args} to
 * its §5 equivalence-table tree, the evaluator iterates κ candidates
 * first-hit-wins, and entry assembly follows the §3.3 table. This module only
 * splices the kernel outcomes into contract.checkpoint.started/satisfied
 * events and evaluates the gates (engine side, not rule layer — same as the
 * research wiring precedent). Behavior parity with the pre-P3 registry is
 * pinned by the golden-master harness (scripts/research/golden-master-p3.mjs,
 * diff=0 across the calibration corpus) and the wire-kernel-parity tests.
 *
 * Error strategy (SPEC §7.1 binding, 2026-12-02): an unknown checkpoint rule
 * or malformed rule args now throw with a pointer to the registry — the old
 * silent-pending fallback ("never guessed", wire.ts@8183bfe:243) and the
 * defensive arg defaults (:66-67/:95-97) are retired. Absent args still take
 * the documented per-rule defaults (golden-master parity for every shipped
 * contract); present-but-malformed args throw (eval/desugar.ts).
 */

/**
 * 扩展位（CONTRACTS.md:54）：注册自定义确定性判据规则，JSON 合同按名引用。
 * 树形态下同时登记求值语义与反解形态（per-rule desugar 注册表，
 * EVALUATOR-DESIGN.md §4）：tree 把 args 组装成白名单谓词树，entry 声明
 * §3.3 证据取法。新判据 = 新 tree 形状 + registerCheckpointRule。
 */
export function registerCheckpointRule(name: string, shape: DesugarRuleShape): void {
  registerDesugarRule(name, shape);
}

export function listCheckpointRules(): string[] {
  return listDesugarRules();
}

/**
 * Evaluate the config's checkpoints against the trace events (plus any annotation
 * events handed in through the data layer — none are PRODUCED anymore since the
 * 0.4.0 κ removal) and emit started/satisfied events (config order). Returns []
 * when no contract config or nothing is satisfiable. Pure — caller splices the
 * result before run.finished.
 */
export function wireCheckpointsFromConfig(
  events: AgentEvent[],
  annotations: AgentEvent[],
  config: ContractConfig,
  ledger?: LedgerEvalContext
): AgentEvent[] {
  // Ledger configs must declare the ledger path the extraction/evaluation pair
  // keys on (fail-loud, SPEC §7.1 error strategy): ledger-tagged checkpoints
  // without config.ledger.path is a contract authoring error.
  if (config.checkpoints.some((checkpoint) => checkpointEvaluator(checkpoint.when.rule) === "ledger") && !config.ledger) {
    throw new Error(
      `contract "${config.contractId}" declares ledger-evaluator checkpoints but does not declare config.ledger.path — ` +
        `add a "ledger": { "path": ... } field to the contract config`
    );
  }
  const results = evaluateContractCheckpoints(events, annotations, config, ledger);

  const wired: AgentEvent[] = [];
  for (const result of results) {
    // Zero-vocab verify UNVERIFIED emission (0.4.1 review round 2 suggestion 3):
    // the verify branch resolved NO declared test command (verifyStatus
    // "unavailable") — the checkpoint feeds the commit aggregation as vacuous
    // (缺证据不构罪) but is NOT emitted as a silent satisfied. Instead the wire
    // emits the explicit marker status so every projection/verdict surface
    // renders UNVERIFIED (gate-blockers pass-shaped; report + inspection carry
    // the marker text). unverified ≠ satisfied ≠ pending.
    if ("verifyStatus" in result && (result as VerifyCheckpointResult).verifyStatus === "unavailable") {
      wired.push({
        type: "contract.checkpoint.started",
        id: createEventId(),
        runId: events[0]?.runId ?? "",
        contractId: config.contractId,
        checkpointId: result.checkpointId,
        status: "unverified",
        targetEventIds: [],
        timestamp: Date.now()
      });
      continue;
    }
    const entry = result.outcome.satisfied ? result.outcome.entry : null;
    if (!entry) continue;
    wired.push({
      type: "contract.checkpoint.started",
      id: createEventId(),
      runId: config.contractId ? events[0]?.runId ?? "" : "",
      contractId: config.contractId,
      checkpointId: result.checkpointId,
      targetEventIds: [...entry.targetEventIds],
      timestamp: entry.timestamp
    });
    wired.push({
      type: "contract.checkpoint.satisfied",
      id: createEventId(),
      runId: events[0]?.runId ?? "",
      contractId: config.contractId,
      checkpointId: result.checkpointId,
      evidenceIds: [...entry.evidenceIds],
      targetEventIds: [...entry.targetEventIds],
      timestamp: entry.timestamp
    });
  }

  // Ledger violation emission (LEDGER-CONTRACT-DESIGN.md v0.5 §4 ⑤): the wire
  // layer is the named-FAIL emitter — one contract.violation.raised per per-entry
  // detail from the ledger branch, emitted BEFORE gate evaluation so the
  // non-commit gate scan below can see them.
  const ledgerViolations = results.flatMap((result): readonly LedgerViolationDetail[] =>
    "violations" in result ? (result as LedgerCheckpointResult).violations : []
  );
  const ledgerViolationEvents: AgentEvent[] = ledgerViolations.map((detail): AgentEvent => ({
    type: "contract.violation.raised",
    id: createEventId(),
    runId: events[0]?.runId ?? "",
    violationId: createEventId(),
    contractId: config.contractId,
    checkpointId: detail.checkpointId,
    targetEventIds: detail.entryEventId ? [detail.entryEventId] : [],
    severity: "blocking",
    reason: detail.target ? `${detail.code}:${detail.target}` : detail.code,
    suggestedFix: detail.suggestedFix,
    timestamp: detail.timestamp
  }));

  // Gate evaluation (SPEC §7.1): non-commit gates evaluate as passed when the trace
  // raises no matching contract violations — "no violation in scope" is a harness
  // fact, not a guess. The scan scope includes the ledger violations just derived
  // (design §4 ⑤: they are not yet in `events`, which still is the pre-splice
  // stream). The commit gate evaluates only when the commit checkpoint landed
  // (inspectTrace reports non-passed commit gates as blockers: PASS precondition).
  const violationEventTypes = new Set<string>(["contract.violation.raised"]);
  const violationScanScope = [...events, ...ledgerViolationEvents];
  const evaluatedGates: AgentEvent[] = [];
  for (const gate of config.gates) {
    if (gate.before === "commit") continue;
    const anyViolation = violationScanScope.some((candidate) => violationEventTypes.has(candidate.type));
    if (anyViolation) continue; // violations present: leave the gate to the gate engine, not the wire
    evaluatedGates.push({
      type: "contract.gate.evaluated",
      id: createEventId(),
      runId: events[0]?.runId ?? "",
      gateId: gate.id,
      contractId: config.contractId,
      before: gate.before,
      status: "passed",
      violationIds: [],
      targetEventIds: [],
      summary: "wire engine: no contract violations raised in scope",
      timestamp: Date.now()
    });
  }

  const ordered = [...config.checkpoints].sort((left, right) => left.order - right.order);
  const commitGate = config.gates.find((candidate) => candidate.before === "commit");
  const commitCheckpoint = ordered.find((candidate) => candidate.phase === "commit");
  const commitResult = commitCheckpoint
    ? results.find((candidate) => candidate.checkpointId === commitCheckpoint.id)
    : undefined;
  const commitEntry = commitResult && commitResult.outcome.satisfied ? commitResult.outcome.entry : undefined;
  if (commitGate && commitEntry) {
    evaluatedGates.push({
      type: "contract.gate.evaluated",
      id: createEventId(),
      runId: events[0]?.runId ?? "",
      gateId: commitGate.id,
      contractId: config.contractId,
      before: commitGate.before,
      status: "passed",
      violationIds: [],
      targetEventIds: [...commitEntry.targetEventIds],
      summary: `wire engine: commit checkpoint satisfied via deterministic rules`,
      timestamp: commitEntry.timestamp
    });
  }

  return [...wired, ...ledgerViolationEvents, ...evaluatedGates];
}

/** κ annotation event types owned by the wiring layer (stripped/re-derived on retest). */
export const WIRING_ANNOTATION_TYPES: readonly string[] = [
  "reflection.created",
  "reflection.resolved",
  "correction.applied",
  "claim.created"
];

/**
 * Derived ledger event type (LEDGER-CONTRACT-DESIGN.md v0.5 §4 配套②): stripped and
 * re-derived on the retest chain so retried contracts never double-count old
 * entries. Not a κ annotation — own constant, own lifecycle (extraction, not
 * annotation).
 */
export const LEDGER_DERIVED_EVENT_TYPE = "ledger.entry";

/**
 * Strip prior wiring (contract.* + κ annotations + derived ledger entries).
 * Retest path only — fresh imports must keep their declared contract event (it
 * carries mapping provenance).
 */
export function stripWiringEvents(events: AgentEvent[]): AgentEvent[] {
  return events.filter(
    (event) =>
      !event.type.startsWith("contract.") &&
      !WIRING_ANNOTATION_TYPES.includes(event.type) &&
      event.type !== LEDGER_DERIVED_EVENT_TYPE
  );
}

/**
 * Terminal trace assembly — single source for kappa.ts implementation constraint #3
 * (κ proposals splice before run.finished). Both import chains and the retest
 * rebuild route through this, so the two produced array shapes cannot drift.
 */
export function spliceWiringBeforeRunFinished(events: AgentEvent[], wiring: AgentEvent[]): AgentEvent[] {
  let lastIdx = -1;
  for (let i = events.length - 1; i >= 0; i -= 1) {
    if (events[i].type === "run.finished") {
      lastIdx = i;
      break;
    }
  }
  if (lastIdx === -1) return [...events, ...wiring];
  return [...events.slice(0, lastIdx), ...wiring, ...events.slice(lastIdx)];
}
