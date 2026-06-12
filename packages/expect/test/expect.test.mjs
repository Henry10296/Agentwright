import assert from "node:assert/strict";
import test from "node:test";
import { projectAgentDOM } from "../../core/dist/index.js";
import { getByClaim, StrictModeError } from "../../locator/dist/index.js";
import { expect } from "../dist/index.js";

function createDOM() {
  return projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "Research React", timestamp: 1 },
    { type: "claim.created", id: "event_2", runId: "run_1", claimId: "claim_1", text: "React has a latest release.", timestamp: 2 },
    { type: "claim.created", id: "event_3", runId: "run_1", claimId: "claim_2", text: "React supports server components.", timestamp: 3 }
  ]);
}

test("toAppear accepts multiple matches", async () => {
  const dom = createDOM();

  await expect(getByClaim(() => dom, /React/)).toAppear({ timeout: 10 });
});

test("single-node matchers reject multiple matches as strict locator errors", async () => {
  const dom = createDOM();

  await assert.rejects(() => expect(getByClaim(() => dom, /React/)).toHaveEvidence({ timeout: 10 }), StrictModeError);
});
