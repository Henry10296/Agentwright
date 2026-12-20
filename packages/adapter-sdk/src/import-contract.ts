import { createEventId, TraceRecorder, projectAgentDOM, type AgentEvent, type RunStatus } from "@agentwright/core";
import { parseContractConfig, type ContractConfig } from "./contract-config.js";
import defaultImportContractJson from "./default-import-contract.json" with { type: "json" };
import legacyImportContractJson from "./legacy-import-contract-0.0.4.json" with { type: "json" };
import ledgerImportContractJson from "./ledger-import-contract.json" with { type: "json" };

/**
 * Build a contract.declared event from a validated ContractConfig (SPEC §7.1).
 * Config is the source of truth for "what to test"; this is the single config -> event
 * projection used by every platform adapter (claude-code, codex, ...).
 */
export function contractEventFromConfig(config: ContractConfig, runId: string, timestamp: number): AgentEvent {
  return {
    type: "contract.declared",
    id: createEventId(),
    runId,
    contractId: config.contractId,
    version: config.version,
    intent: {
      id: `intent.${config.contractId}`,
      summary: config.intent.summary,
      requiredUnderstanding: config.intent.requiredUnderstanding,
      forbiddenInterpretations: config.intent.forbiddenInterpretations
    },
    boundaries: config.boundaries.map((boundary) => ({
      id: boundary.id,
      kind: boundary.kind,
      deny: boundary.deny,
      severity: boundary.severity
    })),
    checkpoints: config.checkpoints.map((checkpoint) => ({
      id: checkpoint.id,
      order: checkpoint.order,
      phase: checkpoint.phase,
      requires: checkpoint.requires
    })),
    gates: config.gates.map((gate) => ({
      id: gate.id,
      before: gate.before,
      blockOn: gate.blockOn
    })),
    timestamp
  };
}

/** The shipped default import contract (JSON config, replaceable via --contract). */
export function defaultImportContractConfig(): ContractConfig {
  return parseContractConfig(defaultImportContractJson);
}

/**
 * The frozen pre-0.0.6 default import contract (κ-evidence sources +
 * commit-with-completion-claim), shipped byte-for-byte as a compatibility
 * preset (SPEC §7.4/§8 evolution declaration; LEDGER-PROMOTION-DESIGN.md v0.2
 * §2 B1: the completion-claim rule code stays for the 0.0.4/0.0.5 `--contract`
 * replay paths, zero change). `aw test --contract <legacy-import-contract-0.0.4.json>`
 * pins old semantics explicitly; the shipped default is 0.0.6.
 */
export function legacyDefaultImportContractConfig(): ContractConfig {
  return parseContractConfig(legacyImportContractJson);
}

/**
 * The shipped ledger reconciliation contract (LEDGER-CONTRACT-DESIGN.md v0.5 §5
 * 组合语义): the default contract's checkpoints copied verbatim PLUS the four
 * ledger checkpoints, with the commit checkpoint's `of` listing all nine ids
 * ([R B5] — all-satisfied must eat the merged set). Pair it with `ledger.path`
 * extraction: a session without a ledger fails named (`no-ledger`) by design.
 */
export function ledgerImportContractConfig(): ContractConfig {
  return parseContractConfig(ledgerImportContractJson);
}

/**
 * Non-vacuous gating (SPEC §3): emitted by every platform converter so imported
 * traces always carry a declared contract. Config-driven since SPEC §7.1 — the
 * hardcoded contract moved to default-import-contract.json.
 */
export function defaultImportContractEvent(runId: string, timestamp: number): AgentEvent {
  return contractEventFromConfig(defaultImportContractConfig(), runId, timestamp);
}
