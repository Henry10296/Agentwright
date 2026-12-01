import { createEventId, TraceRecorder, projectAgentDOM, type AgentEvent, type RunStatus } from "@agentwright/core";
import { parseContractConfig, type ContractConfig } from "./contract-config.js";
import defaultImportContractJson from "./default-import-contract.json" with { type: "json" };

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
 * Non-vacuous gating (SPEC §3): emitted by every platform converter so imported
 * traces always carry a declared contract. Config-driven since SPEC §7.1 — the
 * hardcoded contract moved to default-import-contract.json.
 */
export function defaultImportContractEvent(runId: string, timestamp: number): AgentEvent {
  return contractEventFromConfig(defaultImportContractConfig(), runId, timestamp);
}
