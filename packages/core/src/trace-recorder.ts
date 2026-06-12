import type { AgentDOM } from "./agent-dom.js";
import type { AgentEvent, RunStatus } from "./agent-event.js";

export type ExpectationRecord = {
  matcher: string;
  status: "passed" | "failed";
  attempts: number;
  error?: string;
  timestamp: number;
};

export type ActionRecord = {
  action: string;
  status: "requested" | "confirmed" | "failed" | "timed_out";
  targetId?: string;
  error?: string;
  timestamp: number;
};

export type AgentTrace = {
  schemaVersion: "0.0.1";
  runId: string;
  agent: { name: string; adapter: string };
  events: AgentEvent[];
  snapshots: AgentDOM[];
  expectations: ExpectationRecord[];
  actions: ActionRecord[];
  result: { status: RunStatus; error?: string };
};

export class TraceRecorder {
  private readonly expectations: ExpectationRecord[] = [];
  private readonly actions: ActionRecord[] = [];

  constructor(
    private readonly runId: string,
    private readonly agent: { name: string; adapter: string }
  ) {}

  recordExpectation(record: ExpectationRecord): void {
    this.expectations.push(structuredClone(record));
  }

  recordAction(record: ActionRecord): void {
    this.actions.push(structuredClone(record));
  }

  createTrace(events: AgentEvent[], snapshot: AgentDOM): AgentTrace {
    const finished = [...events].reverse().find((event) => event.type === "run.finished");
    const status = finished?.type === "run.finished" ? finished.status : "failed";
    const error = finished?.type === "run.finished" ? finished.error : "run_not_finished";

    return {
      schemaVersion: "0.0.1",
      runId: this.runId,
      agent: this.agent,
      events,
      snapshots: [snapshot],
      expectations: this.expectations.map((item) => structuredClone(item)),
      actions: this.actions.map((item) => structuredClone(item)),
      result: error ? { status, error } : { status }
    };
  }
}

