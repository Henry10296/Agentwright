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
  version: z.enum(["0.0.4"]),
  kappaTier: z.enum(["loose", "mid", "strict"]).default("mid"),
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
