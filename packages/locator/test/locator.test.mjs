import assert from "node:assert/strict";
import test from "node:test";
import { projectAgentDOM } from "../../core/dist/index.js";
import { getByClaim, getByDecision, getByRole, getByToolCall, queryAgentDOM, StrictModeError } from "../dist/index.js";

function createDOM() {
  return projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "Research React", timestamp: 1 },
    { type: "message.sent", id: "event_2", runId: "run_1", messageId: "msg_1", role: "user", content: "Research React", timestamp: 2 },
    { type: "tool_call.requested", id: "event_3", runId: "run_1", toolCallId: "tool_1", tool: "web_search", input: { q: "React" }, timestamp: 3 },
    { type: "claim.created", id: "event_4", runId: "run_1", claimId: "claim_1", text: "React has a latest release.", timestamp: 4 },
    { type: "claim.created", id: "event_5", runId: "run_1", claimId: "claim_2", text: "React supports server components.", timestamp: 5 },
    { type: "decision.proposed", id: "event_6", runId: "run_1", decisionId: "decision_1", kind: "final_answer", payload: { text: "Answer" }, timestamp: 6 }
  ]);
}

test("queryAgentDOM finds nodes by role and name", () => {
  const dom = createDOM();

  assert.equal(queryAgentDOM(dom, { role: "tool_call", name: "web_search" }).length, 1);
  assert.equal(queryAgentDOM(dom, { role: "claim", name: /server components/ }).length, 1);
  assert.equal(queryAgentDOM(dom, { role: "decision", name: "final_answer" }).length, 1);
});

test("BehaviorLocator is lazy and reads the latest snapshot", () => {
  let dom = createDOM();
  const locator = getByClaim(() => dom, /React/);

  assert.equal(locator.resolve().length, 2);

  dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "Research React", timestamp: 1 },
    { type: "claim.created", id: "event_2", runId: "run_1", claimId: "claim_1", text: "React changed.", timestamp: 2 }
  ]);

  assert.equal(locator.resolve().length, 1);
});

test("resolveStrict throws on zero or multiple matches", () => {
  const dom = createDOM();

  assert.throws(
    () => getByRole(() => dom, "claim", { name: /missing/ }).resolveStrict(),
    StrictModeError
  );

  assert.throws(
    () => getByRole(() => dom, "claim", { name: /React/ }).resolveStrict(),
    StrictModeError
  );
});

test("first and nth disambiguate multiple matches", () => {
  const dom = createDOM();

  assert.equal(getByClaim(() => dom, /React/).first().resolveStrict().id, "claim_1");
  assert.equal(getByClaim(() => dom, /React/).nth(1).resolveStrict().id, "claim_2");
});

test("convenience locators target expected roles", () => {
  const dom = createDOM();

  assert.equal(getByToolCall(() => dom, "web_search").resolveStrict().id, "tool_1");
  assert.equal(getByDecision(() => dom, "final_answer").resolveStrict().id, "decision_1");
});

