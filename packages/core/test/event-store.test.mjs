import assert from "node:assert/strict";
import test from "node:test";
import { EventStore } from "../dist/index.js";

const event = {
  type: "run.started",
  id: "event_1",
  runId: "run_1",
  task: "task",
  timestamp: 1
};

test("EventStore appends immutable cloned events", () => {
  const store = new EventStore();
  const mutableEvent = structuredClone(event);

  store.append(mutableEvent);
  mutableEvent.task = "mutated";

  const firstRead = store.all()[0];
  assert.equal(firstRead.task, "task");

  firstRead.task = "mutated again";
  assert.equal(store.all()[0].task, "task");
});

test("EventStore waitForEventAfter returns already-appended event after cursor", async () => {
  const store = new EventStore();
  store.append(event);

  const next = await store.waitForEventAfter(0, 10);
  assert.equal(next.id, "event_1");
});

test("EventStore waitForEventAfter resolves when a future event arrives", async () => {
  const store = new EventStore();
  const wait = store.waitForEventAfter(0, 100);

  store.append(event);

  const next = await wait;
  assert.equal(next.id, "event_1");
});

test("EventStore waitForEventAfter times out without a future event", async () => {
  const store = new EventStore();
  const next = await store.waitForEventAfter(0, 1);
  assert.equal(next, undefined);
});

