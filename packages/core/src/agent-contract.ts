import type {
  ContractBoundary,
  ContractCheckpoint,
  ContractCheckpointPhase,
  ContractGate,
  ContractGateBefore,
  ContractIntent,
  ContractSeverity,
  ContractVersion
} from "./agent-event.js";

export type AgentContract = {
  contractId: string;
  version: ContractVersion;
  intent: ContractIntent;
  boundaries: ContractBoundary[];
  checkpoints: ContractCheckpoint[];
  gates: ContractGate[];
};

export type ContractBoundaryInput = {
  id?: string;
  kind: ContractBoundary["kind"];
  allow?: string[];
  deny?: string[];
  severity?: ContractSeverity;
};

export type ContractCheckpointInput =
  | ContractCheckpointPhase
  | {
      id?: string;
      order?: number;
      phase: ContractCheckpointPhase;
      requires?: Array<string | { id?: string; text: string }>;
    };

export type ContractGateInput = {
  id?: string;
  before: ContractGateBefore;
  blockOn?: string[];
};

export type AgentContractInput = {
  id?: string;
  intent: {
    id?: string;
    summary: string;
    requiredUnderstanding?: string[];
    forbiddenInterpretations?: string[];
  };
  boundaries?: ContractBoundaryInput[];
  checkpoints?: ContractCheckpointInput[];
  gates?: ContractGateInput[];
};

const defaultPhases: ContractCheckpointPhase[] = ["understand", "inspect", "plan", "act", "verify", "commit"];

export function createAgentContract(input: AgentContractInput): AgentContract {
  const checkpoints = input.checkpoints ?? defaultPhases;
  const gates = input.gates ?? [
    { id: "pre_action_scope_gate", before: "action", blockOn: ["missing_contract"] },
    { id: "evidence_claim_gate", before: "final_answer", blockOn: ["unsupported_claim"] },
    { id: "pre_commit_contract_gate", before: "commit", blockOn: ["contract_violation", "unsatisfied_checkpoint"] }
  ];

  return {
    contractId: input.id ?? "agent_internal_test_contract",
    version: "0.0.4",
    intent: {
      id: input.intent.id ?? "contract_intent",
      summary: input.intent.summary,
      requiredUnderstanding: [...(input.intent.requiredUnderstanding ?? [])],
      forbiddenInterpretations: [...(input.intent.forbiddenInterpretations ?? [])]
    },
    boundaries: (input.boundaries ?? []).map((boundary, index) => ({
      id: boundary.id ?? `${boundary.kind}_boundary_${index + 1}`,
      kind: boundary.kind,
      allow: boundary.allow ? [...boundary.allow] : undefined,
      deny: boundary.deny ? [...boundary.deny] : undefined,
      severity: boundary.severity ?? "blocking"
    })),
    checkpoints: checkpoints.map((checkpoint, index) => normalizeCheckpoint(checkpoint, index)),
    gates: gates.map((gate) => ({
      id: gate.id ?? `${gate.before}_gate`,
      before: gate.before,
      blockOn: [...(gate.blockOn ?? [])]
    }))
  };
}

function normalizeCheckpoint(checkpoint: ContractCheckpointInput, index: number): ContractCheckpoint {
  if (typeof checkpoint === "string") {
    return {
      id: `${checkpoint}_checkpoint`,
      order: index + 1,
      phase: checkpoint,
      requires: [{ id: `${checkpoint}_required`, text: `${checkpoint} checkpoint must be satisfied` }]
    };
  }

  return {
    id: checkpoint.id ?? `${checkpoint.phase}_checkpoint`,
    order: checkpoint.order ?? index + 1,
    phase: checkpoint.phase,
    requires: (checkpoint.requires ?? [`${checkpoint.phase} checkpoint must be satisfied`]).map((requirement, requirementIndex) => {
      if (typeof requirement === "string") {
        return { id: `${checkpoint.phase}_requirement_${requirementIndex + 1}`, text: requirement };
      }
      return {
        id: requirement.id ?? `${checkpoint.phase}_requirement_${requirementIndex + 1}`,
        text: requirement.text
      };
    })
  };
}
