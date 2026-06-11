import { projectAgentDOM, type AgentDOM } from "./agent-dom.js";
import { AgentController } from "./agent-controller.js";
import type { AgentContext } from "./agent-context.js";
import { EventStore } from "./event-store.js";
import type { AgentEvent } from "./agent-event.js";
import { TraceRecorder, type AgentTrace } from "./trace-recorder.js";

export type AgentAdapter = {
  name: string;
  start(input: {
    runId: string;
    task: string;
    context: AgentContext;
    controller: AgentController;
  }): Promise<void>;
  dispose?(): Promise<void>;
};

let nextRunId = 0;
let nextEventId = 0;

export class AgentRun {
  readonly id: string;
  readonly events = new EventStore();
  readonly controller: AgentController;
  readonly traceRecorder: TraceRecorder;

  private started = false;
  private execution: Promise<void> | undefined;
  private readonly adapter: AgentAdapter;

  constructor(
    readonly context: AgentContext,
    agent: string | AgentAdapter
  ) {
    this.id = createRunId();
    this.adapter = typeof agent === "string" ? createNamedAdapter(agent) : agent;
    this.controller = new AgentController(this.events, () => this.context);
    this.traceRecorder = new TraceRecorder(this.id, { name: this.adapter.name, adapter: this.adapter.name });
  }

  async start(task: string): Promise<void> {
    if (this.started) throw new Error("AgentRun already started");
    this.started = true;

    this.appendEvent({
      type: "run.started",
      id: createEventId(),
      runId: this.id,
      task,
      timestamp: Date.now()
    });

    this.execution = this.adapter
      .start({
        runId: this.id,
        task,
        context: this.context,
        controller: this.controller
      })
      .then(() => {
        if (!this.hasFinishedEvent()) {
          this.appendEvent({
            type: "run.finished",
            id: createEventId(),
            runId: this.id,
            status: "passed",
            timestamp: Date.now()
          });
        }
      })
      .catch((error: unknown) => {
        if (!this.hasFinishedEvent()) {
          this.appendEvent({
            type: "run.finished",
            id: createEventId(),
            runId: this.id,
            status: "failed",
            error: String(error),
            timestamp: Date.now()
          });
        }
        throw error;
      });
  }

  async send(message: string): Promise<void> {
    this.controller.enqueueCommand({
      type: "message.send",
      commandId: createEventId(),
      runId: this.id,
      message
    });

  }

  async finished(options: { timeout?: number } = {}): Promise<void> {
    const timeout = options.timeout ?? 10_000;
    const startedAt = Date.now();

    while (Date.now() - startedAt < timeout) {
      const finished = this.finishedEvent();
      if (finished) {
        const remaining = timeout - (Date.now() - startedAt);
        await waitForExecution(this.execution, Math.max(1, remaining), this.id);
        if (finished.status === "failed") {
          throw new Error(finished.error ?? `AgentRun ${this.id} failed`);
        }
        return;
      }

      const cursor = this.events.version();
      const remaining = timeout - (Date.now() - startedAt);
      await this.events.waitForEventAfter(cursor, Math.max(1, Math.min(100, remaining)));
    }

    throw new Error(`AgentRun ${this.id} did not finish within ${timeout}ms`);
  }

  snapshot(): AgentDOM {
    return projectAgentDOM(this.events.all());
  }

  trace(): AgentTrace {
    return this.traceRecorder.createTrace(this.events.all(), this.snapshot());
  }

  recordExpectation(record: Parameters<TraceRecorder["recordExpectation"]>[0]): void {
    this.traceRecorder.recordExpectation(record);
  }

  recordAction(record: Parameters<TraceRecorder["recordAction"]>[0]): void {
    this.traceRecorder.recordAction(record);
  }

  private appendEvent(event: AgentEvent): void {
    this.events.append(event);
  }

  private hasFinishedEvent(): boolean {
    return this.finishedEvent() !== undefined;
  }

  private finishedEvent(): Extract<AgentEvent, { type: "run.finished" }> | undefined {
    return this.events
      .all()
      .find((event): event is Extract<AgentEvent, { type: "run.finished" }> => event.type === "run.finished" && event.runId === this.id);
  }
}

export function createEventId(): string {
  nextEventId += 1;
  return `event_${nextEventId}`;
}

function createRunId(): string {
  nextRunId += 1;
  return `run_${nextRunId}`;
}

async function waitForExecution(execution: Promise<void> | undefined, timeout: number, runId: string): Promise<void> {
  if (!execution) return;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      execution,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`AgentRun ${runId} did not finish within ${timeout}ms`)), timeout);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function createNamedAdapter(name: string): AgentAdapter {
  return {
    name,
    async start() {
      throw new Error(`No adapter registered for agent ${name}`);
    }
  };
}
