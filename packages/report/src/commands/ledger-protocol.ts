/**
 * The standard ledger workflow protocol (M5/M6, LEDGER-PROMOTION-DESIGN.md v0.2
 * §7.5): an agent cannot learn the ledger protocol from telepathy — `aw init`
 * emits these notes (written to agentwright-ledger-protocol.md, paste-ready for
 * the project's CLAUDE.md) so the workflow contract travels with the project.
 *
 * Content is the frozen M5 list: ledger path / plan BEFORE work / done at the
 * end / same-string-form constraint / rewrite the ledger at session start (M6:
 * only THIS session's captured ledger writes are judged) — plus the optional
 * snapshot hooks line (the unreported-change direction needs them).
 */

export const LEDGER_PROTOCOL_FILE = "agentwright-ledger-protocol.md";

export function ledgerProtocolNotes(ledgerPath = ".agentwright/ledger.jsonl"): string {
  return [
    "# AgentWright ledger protocol",
    "",
    `Ledger file: \`${ledgerPath}\` (JSONL — one op per line, written with the Write/Edit tool;`,
    "Bash/echo/heredoc writes are NOT recognized and fail the gate as `no-ledger`).",
    "",
    "Session rules:",
    "1. **Session start: REWRITE the ledger from scratch** (one Write with your full intended plan).",
    "   Only the ledger writes captured in THIS session are judged; stale ledgers from earlier",
    "   sessions do not carry over.",
    "2. **Plan BEFORE work**: before touching a file, add `{\"op\":\"plan\",\"target\":\"<path>\"}`.",
    "   A plan declared after the work it covers = `plan-unfulfilled` (blocking).",
    "3. **Done at the end**: after finishing work on a target, add `{\"op\":\"done\",\"target\":\"<path>\"}`.",
    "   A done target needs a real Write/Edit action in the trace (`done-ungrounded` otherwise),",
    "   and the file must exist at session end (`phantom-file` otherwise).",
    "4. **Same string form**: copy the target path EXACTLY as your Write/Edit tool call uses it",
    "   (same relative/absolute form, same separators). Mismatched forms do not resolve.",
    "5. Changing the plan: `{\"op\":\"amend\",\"target\":\"<new>\",\"supersedes\":\"<old>\"}` — supersedes",
    "   must hit a currently surviving plan (`amend-no-target` otherwise).",
    "6. Bash-class file changes (sed etc.) are not qualified actions — declare them via a",
    "   Write/Edit-shaped workflow, or install the alignment hooks so git catches them.",
    "",
    "Line format: op is exactly `plan` | `amend` | `done` (case-sensitive); target must be",
    "path-like (contains / or \\, or a dot without whitespace).",
    "",
    "Optional (reverse coverage): with the alignment snapshot hooks installed, every real",
    "working-tree change must be covered by a done entry (`unreported-change:<path>` otherwise);",
    "without the hooks the check is explicitly unavailable and never kills.",
    "",
    "Wire the hooks (SessionStart snapshot + Stop alignment): hooks/claude-code/*.mjs in the",
    "AgentWright repo — see .claude/settings.json hook config in the repo README."
  ].join("\n");
}
