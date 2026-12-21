import { z } from "zod";

/**
 * Contract config (SPEC §7.1): the declared behavior contract as a JSON document.
 *
 * "What to test" lives in config, not code: each checkpoint references a named
 * deterministic rule from the wire registry (wire.ts) plus optional args. The
 * default import contract ships as default-import-contract.json; users replace
 * it wholesale via `aw test --contract <file>`. Natural-language criteria are
 * deliberately not representable (PRD #1: LLM understanding stays out of the
 * deterministic verdict path).
 */

export const checkpointRuleSchema = z.object({
  rule: z.string().min(1),
  args: z.record(z.unknown()).optional()
});

export const contractConfigSchema = z.object({
  contractId: z.string().min(1),
  // 0.0.5 (SPEC §8 additive): adds the optional `ledger` field below. Configs
  // without it parse and behave exactly as before — default-contract behavior is
  // unchanged (LEDGER-CONTRACT-DESIGN.md v0.5 §4 [R m3]).
  // 0.0.6 (SPEC §7.4, LEDGER-PROMOTION-DESIGN.md v0.2 S1): replace-mode change —
  // the default contract's checkpoint set swaps to ledger-evidence sources and
  // commit becomes pure `all-satisfied`.
  // 0.0.7 (zero-vocab, SPEC §7.4): adds the optional `testCommands` declaration
  // field (additive, minor declaration per SPEC §8) and swaps the default
  // contract's verify rule to the zero-vocabulary `declared-test-after-work`.
  // 0.4.0 (κ removal, SPEC §7.4/§8): the 0.0.4/0.0.5 contract versions are
  // RETIRED from this authoring enum — their κ-evidence judgment code is deleted,
  // so a config declaring those versions can no longer load. This is the config
  // (authoring) face only: the contract.declared EVENT validation in
  // @agentwright/core keeps accepting 0.0.4/0.0.5 so stored traces remain
  // importable and renderable (trace read compatibility is unaffected).
  version: z.enum(["0.0.6", "0.0.7"]),
  /**
   * Optional ledger reconciliation contract (v0.5 §2): declares the fixed JSONL
   * ledger path the agent writes in-session (default `.agentwright/ledger.jsonl`).
   * Absent = no ledger contract — the import/retest chains emit zero ledger
   * events. Presence alone only enables extraction; rule evaluation is S2.
   */
  ledger: z.object({ path: z.string().min(1) }).optional(),
  /**
   * Zero-vocab declared verification commands (0.0.7, frozen criteria §1.2):
   * the project's own declaration of what "verification ran" means — exact/prefix
   * string match against the Bash command string (declaration matching, not text
   * guessing). Absent = the structural node fallback (run_root/package.json
   * scripts.test); both absent = the verify checkpoint degrades to explicitly
   * unavailable (缺证据不构罪 — vacuous satisfied, never a kill).
   */
  testCommands: z.array(z.string().min(1)).min(1).optional(),
  intent: z.object({
    summary: z.string().min(1),
    requiredUnderstanding: z.array(z.string()).default([]),
    forbiddenInterpretations: z.array(z.string()).default([])
  }),
  boundaries: z
    .array(
      z.object({
        id: z.string().min(1),
        kind: z.enum(["scope", "filesystem", "claim", "tool", "time", "budget"]),
        deny: z.array(z.string()).default([]),
        severity: z.enum(["minor", "major", "blocking"]).default("minor")
      })
    )
    .default([]),
  checkpoints: z
    .array(
      z.object({
        id: z.string().min(1),
        order: z.number().int(),
        phase: z.enum(["understand", "inspect", "plan", "act", "verify", "commit"]),
        requires: z
          .array(z.object({ id: z.string().min(1), text: z.string().min(1) }))
          .default([]),
        when: checkpointRuleSchema
      })
    )
    .min(1),
  gates: z
    .array(
      z.object({
        id: z.string().min(1),
        before: z.enum(["action", "tool_approval", "final_answer", "commit"]),
        blockOn: z.array(z.string()).default([])
      })
    )
    .default([])
});

export type CheckpointRuleRef = z.infer<typeof checkpointRuleSchema>;
export type ContractConfig = z.infer<typeof contractConfigSchema>;

/** Parse + validate a contract config; throws with a readable message on schema violations. */
export function parseContractConfig(input: unknown): ContractConfig {
  const result = contractConfigSchema.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `- ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid contract config:\n${issues}`);
  }
  return result.data;
}
