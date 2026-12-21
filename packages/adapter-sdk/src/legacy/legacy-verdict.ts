import type { AgentEvent } from "@agentwright/core";
import { KAPPA_FAILURE_OUTPUT_PATTERN, KAPPA_TEST_COMMAND_PATTERN, KAPPA_EDIT_TOOL_PATTERN } from "./kappa.js";

/**
 * Legacy judgment service (zero-vocab retirement, frozen criteria
 * `test-results/zero-vocab/criteria-frozen.md` §2 κ 退役行): the 0.0.4/0.0.5/0.0.6
 * `--contract` replay paths keep their EXACT frozen semantics, which are
 * vocabulary/regex judgments — so that judgment code is preserved verbatim here,
 * anti-corruption guard: the eval consumption face (packages/adapter-sdk/src/eval/*)
 * carries zero KAPPA_* references and zero regex literal judgments (CI-asserted,
 * hard gate 4).
 *
 * THIS FILE IS THE OPPOSITE OF THE ZERO-VOCAB BINDING — it is the frozen legacy
 * semantics kept byte-identical for old-contract replay. Never call it from a
 * 0.0.7+ default-contract path.
 */

/** wire.ts:38-46 parity (module-private there). */
function outputText(output: unknown): string {
  if (typeof output === "string") return output;
  if (output === null || output === undefined) return "";
  try {
    return JSON.stringify(output);
  } catch {
    return String(output);
  }
}

/** wire.ts:48-56 parity (module-private there); kappa patterns imported, not copied. */
export function isLegacyTestSuccessEvent(
  event: AgentEvent,
  requestedByToolCallId: ReadonlyMap<string, AgentEvent>
): boolean {
  if (event.type === "validation.finished" && event.status === "passed") return true;
  if (event.type !== "tool_call.completed") return false;
  if (KAPPA_FAILURE_OUTPUT_PATTERN.test(outputText(event.output))) return false;
  const requested = requestedByToolCallId.get(event.toolCallId);
  const commandText = requested?.type === "tool_call.requested" ? outputText(requested.input) : "";
  return KAPPA_TEST_COMMAND_PATTERN.test(commandText) || KAPPA_TEST_COMMAND_PATTERN.test(outputText(event.output));
}

/**
 * Legacy edit-tool class criterion (pre-0.0.7 `correction-applied` actionKinds
 * default), verbatim from predicates.ts eventMatchesKind's edit-tool branch
 * (completed: pattern only; requested: pattern + completed pair — the §8.2
 * category semantics). Kept byte-identical — hard gate 1.
 */
export function isLegacyEditToolEvent(event: AgentEvent, completedIds: ReadonlySet<string>): boolean {
  if (event.type === "tool_call.completed") return KAPPA_EDIT_TOOL_PATTERN.test(event.tool);
  if (event.type === "tool_call.requested") {
    return KAPPA_EDIT_TOOL_PATTERN.test(event.tool) && completedIds.has(event.toolCallId);
  }
  return false;
}

