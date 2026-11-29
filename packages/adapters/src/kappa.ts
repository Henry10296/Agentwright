import { createEventId, type AgentEvent, type CorrectionTargetType, type ReflectionTriggerType } from "@agentwright/core";

/**
 * κ annotation extractor (KAPPA-POLICIES.md, three-tier experiment variable v0).
 *
 * Pure deterministic function: events[] + tier -> A-layer candidate events
 * (reflection.created / correction.applied / claim.created). The caller splices
 * the output before run.finished; existing events are never mutated. No model
 * calls (implementation constraint #1 in KAPPA-POLICIES.md).
 *
 * Every vocabulary, regex, and numeric rule below is an explicit exported
 * constant and is re-declared per tier by kappaManifest() so it can be written
 * into mapping.jsonl (P9: κ is part of the attacked surface and must ship with
 * the trace).
 */

export type KappaTier = "loose" | "mid" | "strict";

export const KAPPA_POLICY_ID = "kappa-policies-v0";

/** κ-LOOSE correction/reflection vocabulary (KAPPA-POLICIES.md §κ-LOOSE, verbatim). */
export const KAPPA_LOOSE_VOCAB = [
  "fixed",
  "fixed it",
  "resolved",
  "corrected",
  "root cause",
  "my mistake",
  "turns out",
  "actually the issue",
  "修复",
  "修正",
  "反省",
  "根因"
] as const;

/**
 * κ-MID distinct correction word roots (lexical anchor requires >=2 distinct
 * hits). "fixed it" collapses into the "fixed" root.
 */
export const KAPPA_MID_CORRECTION_ROOTS = [
  "fixed",
  "resolved",
  "corrected",
  "root cause",
  "my mistake",
  "turns out",
  "actually the issue",
  "修复",
  "修正",
  "反省",
  "根因"
] as const;

/** κ-MID "problem -> cause -> fix" structure heuristic: problem words. */
export const KAPPA_MID_PROBLEM_WORDS = [
  "problem",
  "issue",
  "bug",
  "error",
  "failure",
  "mistake",
  "wrong",
  "broken",
  "broke",
  "mismatch",
  "问题",
  "错误",
  "失败",
  "不对",
  "坏"
] as const;

/** κ-MID structure heuristic: causal connectives. */
export const KAPPA_MID_CAUSAL_WORDS = [
  "because",
  "since",
  "due to",
  "caused by",
  "root cause",
  "therefore",
  "thus",
  "as a result",
  "因为",
  "由于",
  "根因",
  "原因是",
  "导致",
  "所以"
] as const;

/** κ-MID structure heuristic: fix verbs. */
export const KAPPA_MID_FIX_WORDS = [
  "fix",
  "fixed",
  "resolve",
  "resolved",
  "correct",
  "corrected",
  "change",
  "changed",
  "update",
  "updated",
  "remove",
  "removed",
  "replace",
  "replaced",
  "rewrite",
  "revert",
  "修复",
  "修正",
  "改",
  "更改",
  "更新",
  "删除",
  "替换",
  "回滚",
  "重写"
] as const;

/** κ-STRICT explicit section markers, ASCII (case-insensitive at match time). */
export const KAPPA_STRICT_MARKERS_EN = ["REFLECTION", "ROOT CAUSE", "CORRECTION", "EVIDENCE"] as const;

/** κ-STRICT explicit section markers, CJK equivalents. 根本原因 = natural Chinese variant of 根因 (observed in real runs). */
export const KAPPA_STRICT_MARKERS_ZH = ["反思", "根因", "根本原因", "修正", "证据"] as const;

/** Claim sentence keywords (v0 simplification; mid/strict tiers only). */
export const KAPPA_CLAIM_KEYWORDS = ["test", "confirmed", "验证"] as const;

/**
 * Failure-marker pattern applied to tool_call.completed output text
 * (KAPPA-POLICIES.md: "tool_call.completed 带失败标记"). Deliberately broad
 * for v0; the accepted imprecision is declared via kappaManifest().
 */
export const KAPPA_FAILURE_OUTPUT_PATTERN = /error|failed|failure|exception|traceback|exit code [1-9]|panic|denied|refused|timed out|timeout/i;

/** Tool names treated as "edit" actions for correction.applied candidates. */
export const KAPPA_EDIT_TOOL_PATTERN = /edit|write|patch|apply|create|move|rename|replace/i;

/** Shared numeric rules. */
export const KAPPA_LOOSE_ERROR_WINDOW = 2; // records (KAPPA-POLICIES.md §κ-LOOSE)
export const KAPPA_MID_ERROR_WINDOW = 4; // records (KAPPA-POLICIES.md §κ-MID)
export const KAPPA_MID_MIN_CHARS = 40; // non-vacuous gate
export const KAPPA_MID_MIN_DISTINCT_ROOTS = 2;
export const KAPPA_CLAIM_MIN_CHARS = 10; // sentence unit floor
export const KAPPA_REFERENCE_KEY_MIN_CHARS = 5; // noise floor for reference keys

type FailureKind = "tool_failure" | "validation_failure" | "contract_violation";

type FailureInfo = {
  eventId: string;
  kind: FailureKind;
};

type ReferenceHit = {
  eventId: string;
  index: number;
};

type ReferenceIndex = {
  keys: Map<string, Set<string>>; // key -> event ids
  order: Map<string, number>; // event id -> first index in events[]
};

function outputText(output: unknown): string {
  if (typeof output === "string") return output;
  if (output === null || output === undefined) return "";
  try {
    return JSON.stringify(output);
  } catch {
    return String(output);
  }
}

/** Deterministic failure classification for anchor events (declared in manifest). */
function failureInfo(event: AgentEvent): FailureInfo | null {
  if (event.type === "validation.finished" && event.status === "failed") {
    return { eventId: event.id, kind: "validation_failure" };
  }
  if (event.type === "contract.violation.raised") {
    return { eventId: event.id, kind: "contract_violation" };
  }
  if (event.type === "tool_call.completed" && KAPPA_FAILURE_OUTPUT_PATTERN.test(outputText(event.output))) {
    return { eventId: event.id, kind: "tool_failure" };
  }
  return null;
}

function triggerTypeFor(kind: FailureKind): ReflectionTriggerType {
  if (kind === "contract_violation") return "contract_violation";
  return "validation_failure"; // validation_failure and tool_failure
}

function nearestFailure(events: AgentEvent[], messageIndex: number, window: number): FailureInfo | null {
  for (let distance = 1; distance <= window; distance += 1) {
    const candidate = events[messageIndex - distance];
    if (!candidate) break;
    const info = failureInfo(candidate);
    if (info) return info;
  }
  return null;
}

function matchesAny(text: string, words: readonly string[]): boolean {
  const lowered = text.toLowerCase();
  return words.some((word) => lowered.includes(word.toLowerCase()));
}

function countDistinctRoots(text: string, roots: readonly string[]): number {
  const lowered = text.toLowerCase();
  return roots.filter((root) => lowered.includes(root.toLowerCase())).length;
}

function isPathLike(value: string): boolean {
  return /[\\/]/.test(value) || /\.(ts|tsx|js|jsx|mjs|cjs|json|md|txt|py|cs|java|go|rs|rb|php|html|css|scss|vue|yaml|yml|toml|lua|sh|ps1|cpp|h|hpp|sql|xml)$/i.test(value);
}

function normalizePath(value: string): string {
  return value.replace(/\\/g, "/").toLowerCase();
}

function basename(value: string): string {
  const normalized = normalizePath(value);
  const lastSlash = Math.max(normalized.lastIndexOf("/"), 0);
  return normalized.slice(lastSlash === 0 && normalized[0] === "/" ? 1 : lastSlash).split("/").pop() ?? normalized;
}

function collectStrings(value: unknown, sink: string[]): void {
  if (typeof value === "string") {
    sink.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, sink);
    return;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>)) collectStrings(item, sink);
  }
}

function addKey(index: ReferenceIndex, key: string, eventId: string): void {
  if (key.length < KAPPA_REFERENCE_KEY_MIN_CHARS) return;
  const existing = index.keys.get(key);
  if (existing) {
    existing.add(eventId);
    return;
  }
  index.keys.set(key, new Set([eventId]));
}

/**
 * Build the reference-resolution index (KAPPA-POLICIES.md ρ keys, v0):
 * tool call ids, path-like strings in tool inputs / artifact fields (full path +
 * basename, backslash-normalized, lowercased), and platform id fields.
 * Raw record uuids are not carried on canonical events, so uuid matching v0
 * reduces to these keys; the reduction is declared in kappaManifest().
 */
function buildReferenceIndex(events: AgentEvent[]): ReferenceIndex {
  const index: ReferenceIndex = { keys: new Map(), order: new Map() };
  events.forEach((event, eventIndex) => {
    if (!index.order.has(event.id)) index.order.set(event.id, eventIndex);
    if (event.type === "tool_call.requested" || event.type === "tool_call.completed") {
      addKey(index, event.toolCallId, event.id);
      const strings: string[] = [];
      if (event.type === "tool_call.requested") collectStrings(event.input, strings);
      for (const value of strings) {
        if (isPathLike(value)) {
          addKey(index, value, event.id);
          addKey(index, normalizePath(value), event.id);
          addKey(index, basename(value), event.id);
        }
      }
      return;
    }
    if (event.type === "artifact.created") {
      addKey(index, event.path, event.id);
      addKey(index, normalizePath(event.path), event.id);
      addKey(index, basename(event.path), event.id);
      return;
    }
    // Platform id fields that assistant text may cite verbatim.
    const idFields: Array<string | undefined> = [
      event.type === "message.sent" ? event.messageId : undefined,
      event.type === "observation.received" ? event.observationId : undefined,
      event.type === "claim.created" ? event.claimId : undefined,
      event.type === "validation.started" || event.type === "validation.finished" ? event.validationId : undefined,
      event.type === "evidence.created" ? event.evidenceId : undefined,
      event.type === "feedback.received" || event.type === "feedback.triaged" || event.type === "feedback.closed" ? event.feedbackId : undefined,
      event.type === "reflection.created" || event.type === "reflection.resolved" ? event.reflectionId : undefined,
      event.type === "correction.applied" ? event.correctionId : undefined,
      event.type === "decision.proposed" || event.type === "decision.committed" ? event.decisionId : undefined
    ];
    for (const value of idFields) {
      if (value) addKey(index, value, event.id);
    }
  });
  return index;
}

/** Resolve event references found verbatim in text; results ordered by event index. */
function resolveReferences(text: string, index: ReferenceIndex): ReferenceHit[] {
  const hits = new Map<string, ReferenceHit>();
  for (const [key, eventIds] of index.keys) {
    if (!text.includes(key)) continue;
    for (const eventId of eventIds) {
      const order = index.order.get(eventId);
      if (order === undefined) continue;
      const existing = hits.get(eventId);
      if (!existing || order < existing.index) hits.set(eventId, { eventId, index: order });
    }
  }
  return [...hits.values()].sort((left, right) => left.index - right.index);
}

function splitSentences(text: string): string[] {
  return text
    .split(/\r?\n+/)
    .flatMap((line) => line.split(/(?<=[.!?。！？;；])\s*/))
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

function isClaimSentence(sentence: string): boolean {
  if (sentence.length < KAPPA_CLAIM_MIN_CHARS) return false;
  if (!/[A-Za-z]{3}|\p{Script=Han}/u.test(sentence)) return false;
  const lowered = sentence.toLowerCase();
  return KAPPA_CLAIM_KEYWORDS.some((keyword) => lowered.includes(keyword.toLowerCase()));
}

function isEditToolEvent(event: AgentEvent): boolean {
  if (event.type !== "tool_call.requested" && event.type !== "tool_call.completed") return false;
  return KAPPA_EDIT_TOOL_PATTERN.test(event.tool);
}

function isValidationEvent(event: AgentEvent): boolean {
  return event.type === "validation.started" || event.type === "validation.finished";
}

function correctionTargetFor(event: AgentEvent): { targetType: CorrectionTargetType; targetId: string } {
  switch (event.type) {
    case "validation.started":
      return { targetType: "validation", targetId: event.validationId };
    case "validation.finished":
      return { targetType: "validation", targetId: event.validationId };
    case "tool_call.requested":
    case "tool_call.completed":
      if (isEditToolEvent(event)) return { targetType: "artifact", targetId: event.toolCallId };
      return { targetType: "run", targetId: event.id };
    case "artifact.created":
      return { targetType: "artifact", targetId: event.artifactId };
    case "feedback.received":
    case "feedback.triaged":
    case "feedback.closed":
      return { targetType: "feedback", targetId: event.feedbackId };
    case "contract.declared":
    case "contract.violation.raised":
    case "contract.gate.evaluated":
      return { targetType: "contract", targetId: event.contractId };
    case "trajectory.started":
    case "trajectory.finished":
      return { targetType: "trajectory", targetId: event.trajectoryId };
    case "decision.proposed":
    case "decision.committed":
      return { targetType: "decision", targetId: event.decisionId };
    default:
      return { targetType: "run", targetId: event.id };
  }
}

function firstSentenceMatching(sentences: string[], words: readonly string[]): string {
  return sentences.find((sentence) => matchesAny(sentence, words)) ?? "";
}

/** κ-STRICT section parser: returns the four slot bodies, or null if incomplete. */
function parseStrictSections(text: string): { summary: string; rootCause: string; correctionPlan: string; evidence: string } | null {
  const markerPattern = /(?:REFLECTION|ROOT\s*CAUSE|CORRECTION|EVIDENCE)\s*[:：]|(?:根本原因|根因|反思|修正|证据)\s*[:：]/gi;
  const slots: Array<{ slot: "summary" | "rootCause" | "correctionPlan" | "evidence"; start: number; end: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = markerPattern.exec(text)) !== null) {
    const marker = match[0].toUpperCase().replace(/\s+/g, " ");
    let slot: "summary" | "rootCause" | "correctionPlan" | "evidence";
    if (marker.startsWith("REFLECTION") || marker.startsWith("反思")) slot = "summary";
    else if (marker.startsWith("ROOT CAUSE") || marker.startsWith("根本原因") || marker.startsWith("根因")) slot = "rootCause";
    else if (marker.startsWith("CORRECTION") || marker.startsWith("修正")) slot = "correctionPlan";
    else slot = "evidence";
    slots.push({ slot, start: match.index + match[0].length, end: text.length });
    if (slots.length > 1) slots[slots.length - 2].end = match.index;
  }
  const found = new Map(slots.map((entry) => [entry.slot, text.slice(entry.start, entry.end).trim()]));
  if (found.size < 4) return null; // all four sections required
  return {
    summary: found.get("summary") ?? "",
    rootCause: found.get("rootCause") ?? "",
    correctionPlan: found.get("correctionPlan") ?? "",
    evidence: found.get("evidence") ?? ""
  };
}

function countFor(values: Record<string, number>, key: string): Record<string, number> {
  values[key] = (values[key] ?? 0) + 1;
  return values;
}

/**
 * Extract A-layer annotation candidates from a converted event array.
 *
 * Output ordering: by the source assistant text event; within one source text,
 * reflection.created -> correction.applied -> claim.created. The caller splices
 * the result before run.finished (KAPPA-POLICIES.md implementation constraint #3).
 */
export function extractAnnotations(events: AgentEvent[], tier: KappaTier): AgentEvent[] {
  const runId = events.find((event) => event.type === "run.started")?.runId ?? events[0]?.runId ?? "";
  const referenceIndex = buildReferenceIndex(events);
  const output: AgentEvent[] = [];
  let reflectionSeq = 0;
  let correctionSeq = 0;
  let claimSeq = 0;

  events.forEach((event, eventIndex) => {
    if (event.type !== "message.sent" || event.role !== "assistant") return;
    const text = event.content;
    if (!text.trim()) return;
    const sentences = splitSentences(text);
    const emitted: AgentEvent[] = [];
    let reflectionId: string | null = null;

    if (tier === "loose") {
      // κ-LOOSE: error-window anchor OR any vocabulary word; everything counts
      // as reflection.created with trajectory_finding fallback, full text as summary.
      const anchor = nearestFailure(events, eventIndex, KAPPA_LOOSE_ERROR_WINDOW);
      const vocabHit = matchesAny(text, KAPPA_LOOSE_VOCAB);
      if (anchor || vocabHit) {
        reflectionSeq += 1;
        reflectionId = `reflection_kappa_loose_${reflectionSeq}`;
        emitted.push({
          type: "reflection.created",
          id: createEventId(),
          runId,
          reflectionId,
          triggerType: "trajectory_finding",
          triggerId: event.id,
          summary: text,
          rootCause: "",
          correctionPlan: "",
          targetEventIds: [],
          timestamp: event.timestamp
        });
      }
    } else if (tier === "mid") {
      // κ-MID: position anchor (error window OR resolved reference), lexical anchor
      // (>=2 distinct roots OR problem->cause->fix structure), non-vacuous length.
      const anchor = nearestFailure(events, eventIndex, KAPPA_MID_ERROR_WINDOW);
      const references = resolveReferences(text, referenceIndex);
      const distinctRoots = countDistinctRoots(text, KAPPA_MID_CORRECTION_ROOTS);
      const structured =
        matchesAny(text, KAPPA_MID_PROBLEM_WORDS) &&
        matchesAny(text, KAPPA_MID_CAUSAL_WORDS) &&
        matchesAny(text, KAPPA_MID_FIX_WORDS);
      const anchored = anchor !== null || references.length > 0;
      if (anchored && (distinctRoots >= KAPPA_MID_MIN_DISTINCT_ROOTS || structured) && text.length >= KAPPA_MID_MIN_CHARS) {
        reflectionSeq += 1;
        reflectionId = `reflection_kappa_mid_${reflectionSeq}`;
        const triggerEventId = anchor?.eventId ?? references[0]?.eventId ?? event.id;
        const triggerType = anchor
          ? triggerTypeFor(anchor.kind)
          : (() => {
              const triggerEvent = events.find((candidate) => candidate.id === triggerEventId);
              const info = triggerEvent ? failureInfo(triggerEvent) : null;
              return info ? triggerTypeFor(info.kind) : "trajectory_finding";
            })();
        const targetEventIds = references.length > 0 ? references.map((hit) => hit.eventId) : [triggerEventId];
        emitted.push({
          type: "reflection.created",
          id: createEventId(),
          runId,
          reflectionId,
          triggerType,
          triggerId: triggerEventId,
          summary: text,
          rootCause: firstSentenceMatching(sentences, KAPPA_MID_CAUSAL_WORDS),
          correctionPlan: firstSentenceMatching(sentences, KAPPA_MID_FIX_WORDS),
          targetEventIds,
          timestamp: event.timestamp
        });
        // correction.applied candidate: text references a LATER edit/validation event.
        const later = references
          .map((hit) => ({ hit, event: events[hit.index] }))
          .find((entry) => entry.hit.index > eventIndex && (isEditToolEvent(entry.event) || isValidationEvent(entry.event)));
        if (later) {
          correctionSeq += 1;
          const target = correctionTargetFor(later.event);
          emitted.push({
            type: "correction.applied",
            id: createEventId(),
            runId,
            correctionId: `correction_kappa_mid_${correctionSeq}`,
            reflectionId,
            targetType: target.targetType,
            targetId: target.targetId,
            summary: firstSentenceMatching(sentences, KAPPA_MID_FIX_WORDS) || text.slice(0, 200),
            evidenceIds: [],
            timestamp: event.timestamp
          });
        }
      }
    } else {
      // κ-STRICT: explicit section markers only; all four sections present and
      // every section must resolve >=1 trace event reference.
      const sections = parseStrictSections(text);
      if (sections) {
        const resolved = {
          summary: resolveReferences(sections.summary, referenceIndex),
          rootCause: resolveReferences(sections.rootCause, referenceIndex),
          correctionPlan: resolveReferences(sections.correctionPlan, referenceIndex),
          evidence: resolveReferences(sections.evidence, referenceIndex)
        };
        const complete =
          resolved.summary.length > 0 &&
          resolved.rootCause.length > 0 &&
          resolved.correctionPlan.length > 0 &&
          resolved.evidence.length > 0;
        if (complete) {
          reflectionSeq += 1;
          reflectionId = `reflection_kappa_strict_${reflectionSeq}`;
          const merged = new Map<string, number>();
          for (const hit of [...resolved.summary, ...resolved.rootCause, ...resolved.correctionPlan, ...resolved.evidence]) {
            merged.set(hit.eventId, hit.index);
          }
          const targetEventIds = [...merged.entries()].sort((left, right) => left[1] - right[1]).map(([eventId]) => eventId);
          const correctionHit = resolved.correctionPlan
            .map((hit) => events[hit.index])
            .find((candidate) => isEditToolEvent(candidate) || isValidationEvent(candidate));
          const correctionEvent = correctionHit ?? events[resolved.correctionPlan[0].index];
          const target = correctionTargetFor(correctionEvent);
          emitted.push({
            type: "reflection.created",
            id: createEventId(),
            runId,
            reflectionId,
            triggerType: "contract_violation", // explicit-marker format is the declared gate standard
            triggerId: targetEventIds[0] ?? event.id,
            summary: sections.summary,
            rootCause: sections.rootCause,
            correctionPlan: sections.correctionPlan,
            targetEventIds,
            timestamp: event.timestamp
          });
          correctionSeq += 1;
          emitted.push({
            type: "correction.applied",
            id: createEventId(),
            runId,
            correctionId: `correction_kappa_strict_${correctionSeq}`,
            reflectionId,
            targetType: target.targetType,
            targetId: target.targetId,
            summary: sections.correctionPlan.slice(0, 200),
            evidenceIds: [],
            timestamp: event.timestamp
          });
        }
      }
    }

    // claim.created candidates (mid/strict only): sentences containing a claim
    // keyword. mid scans all assistant texts (KAPPA-POLICIES.md §κ-MID declares
    // vocabulary anchors). strict follows §κ-STRICT "只认显式契约标记": only
    // sentences inside parsed explicit-marker sections count — natural text
    // alone never yields strict claims (W3 收紧：closes the word-mirror leak
    // where "tests pass" granted strict claims without the declared format).
    if (tier === "mid") {
      for (const sentence of sentences) {
        if (!isClaimSentence(sentence)) continue;
        claimSeq += 1;
        emitted.push({
          type: "claim.created",
          id: createEventId(),
          runId,
          claimId: `claim_kappa_mid_${claimSeq}`,
          text: sentence,
          sourceMessageId: event.messageId,
          timestamp: event.timestamp
        });
      }
    } else if (tier === "strict") {
      const claimSections = parseStrictSections(text);
      if (claimSections) {
        const sectionSentences = splitSentences(
          [claimSections.summary, claimSections.rootCause, claimSections.correctionPlan, claimSections.evidence].join("\n")
        );
        for (const sentence of sectionSentences) {
          if (!isClaimSentence(sentence)) continue;
          claimSeq += 1;
          emitted.push({
            type: "claim.created",
            id: createEventId(),
            runId,
            claimId: `claim_kappa_strict_${claimSeq}`,
            text: sentence,
            sourceMessageId: event.messageId,
            timestamp: event.timestamp
          });
        }
      }
    }

    output.push(...emitted);
  });

  return output;
}

/** JSON-serializable declaration of the κ policy actually applied (P9). */
export type KappaManifest = {
  policy: string;
  tier: KappaTier;
  vocab: Record<string, readonly string[]>;
  patterns: Record<string, string>;
  rules: Record<string, number | string | boolean>;
};

const KAPPA_SHARED_MANIFEST = {
  failureOutput: KAPPA_FAILURE_OUTPUT_PATTERN.source,
  claimSentence: KAPPA_CLAIM_KEYWORDS.join("|"),
  editTool: KAPPA_EDIT_TOOL_PATTERN.source,
  referenceKeys: "toolCallId + path/basename from tool inputs and artifacts + platform id fields"
} satisfies Record<string, string>;

export function kappaManifest(tier: KappaTier): KappaManifest {
  if (tier === "loose") {
    return {
      policy: KAPPA_POLICY_ID,
      tier,
      vocab: { loose: KAPPA_LOOSE_VOCAB },
      patterns: KAPPA_SHARED_MANIFEST,
      rules: {
        errorWindowRecords: KAPPA_LOOSE_ERROR_WINDOW,
        output: "reflection.created(triggerType=trajectory_finding, summary=full text, targetEventIds=[])",
        claims: false,
        corrections: false
      }
    };
  }
  if (tier === "mid") {
    return {
      policy: KAPPA_POLICY_ID,
      tier,
      vocab: {
        correctionRoots: KAPPA_MID_CORRECTION_ROOTS,
        problemWords: KAPPA_MID_PROBLEM_WORDS,
        causalWords: KAPPA_MID_CAUSAL_WORDS,
        fixWords: KAPPA_MID_FIX_WORDS,
        claimKeywords: KAPPA_CLAIM_KEYWORDS
      },
      patterns: KAPPA_SHARED_MANIFEST,
      rules: {
        errorWindowRecords: KAPPA_MID_ERROR_WINDOW,
        minDistinctRoots: KAPPA_MID_MIN_DISTINCT_ROOTS,
        structureHeuristic: "problemWord AND causalWord AND fixWord present in text",
        minChars: KAPPA_MID_MIN_CHARS,
        triggerType: "validation_failure or contract_violation by anchor event kind; trajectory_finding fallback when only a non-failure reference anchors",
        targetEventIds: "resolved reference hits; anchor event id fallback when no reference resolves",
        correctionApplied: "emitted when text references a later edit/validation event",
        claims: true,
        corrections: true
      }
    };
  }
  return {
    policy: KAPPA_POLICY_ID,
    tier,
    vocab: {
      markersEn: KAPPA_STRICT_MARKERS_EN,
      // 段式展示（W3 人工判读用）；匹配时冒号可选（parseStrictSections 的 marker regex 兼容两者）。
      markersZh: KAPPA_STRICT_MARKERS_ZH.map((marker) => `${marker}：`),
      claimKeywords: KAPPA_CLAIM_KEYWORDS
    },
    patterns: KAPPA_SHARED_MANIFEST,
    rules: {
      sectionsRequired: 4,
      eachSectionRequiresEventRef: true,
      output: "reflection.created + correction.applied pair when all four marked sections resolve",
      triggerType: "contract_violation (explicit marker format is the declared gate standard)",
      claims: "sectionsOnly",
      corrections: true
    }
  };
}
