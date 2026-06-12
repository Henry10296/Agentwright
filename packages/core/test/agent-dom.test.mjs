import assert from "node:assert/strict";
import test from "node:test";
import { projectAgentDOM } from "../dist/index.js";

test("projectAgentDOM builds researcher-basic behavior surface", () => {
  const events = [
    { type: "run.started", id: "event_1", runId: "run_1", task: "Research React", timestamp: 1 },
    { type: "message.sent", id: "event_2", runId: "run_1", messageId: "msg_1", role: "user", content: "Research React", timestamp: 2 },
    { type: "tool_call.requested", id: "event_3", runId: "run_1", toolCallId: "tool_1", tool: "web_search", input: { q: "React" }, timestamp: 3 },
    { type: "tool_call.approved", id: "event_4", runId: "run_1", toolCallId: "tool_1", tool: "web_search", timestamp: 4 },
    { type: "tool_call.completed", id: "event_5", runId: "run_1", toolCallId: "tool_1", tool: "web_search", output: { ok: true }, timestamp: 5 },
    { type: "observation.received", id: "event_6", runId: "run_1", observationId: "obs_1", source: "web_search", summary: "React release found", timestamp: 6 },
    { type: "claim.created", id: "event_7", runId: "run_1", claimId: "claim_1", text: "React has a latest release.", timestamp: 7 },
    { type: "obligation.created", id: "event_8", runId: "run_1", obligationId: "obl_1", kind: "citation_required", targetId: "claim_1", timestamp: 8 },
    { type: "evidence.attached", id: "event_9", runId: "run_1", claimId: "claim_1", evidenceId: "ev_1", source: "https://react.dev", timestamp: 9 },
    { type: "obligation.resolved", id: "event_10", runId: "run_1", obligationId: "obl_1", timestamp: 10 },
    { type: "decision.proposed", id: "event_11", runId: "run_1", decisionId: "decision_1", kind: "final_answer", payload: { text: "Answer" }, timestamp: 11 },
    { type: "decision.committed", id: "event_12", runId: "run_1", decisionId: "decision_1", timestamp: 12 },
    { type: "run.finished", id: "event_13", runId: "run_1", status: "passed", timestamp: 13 }
  ];

  const dom = projectAgentDOM(events);

  assert.equal(dom.runId, "run_1");
  assert.equal(dom.task, "Research React");
  assert.equal(dom.status, "finished");
  assert.equal(dom.result, "passed");
  assert.equal(dom.toolCalls[0].status, "completed");
  assert.equal(dom.claims[0].status, "supported");
  assert.deepEqual(dom.claims[0].evidenceIds, ["ev_1"]);
  assert.deepEqual(dom.claims[0].obligationIds, ["obl_1"]);
  assert.equal(dom.obligations[0].status, "resolved");
  assert.equal(dom.decisions[0].status, "committed");
});

test("projectAgentDOM rejects events from multiple runs", () => {
  assert.throws(
    () => projectAgentDOM([
      { type: "run.started", id: "event_1", runId: "run_1", task: "one", timestamp: 1 },
      { type: "run.started", id: "event_2", runId: "run_2", task: "two", timestamp: 2 }
    ]),
    /Cannot project event for run run_2/
  );
});

