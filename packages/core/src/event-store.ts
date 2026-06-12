import { assertAgentEvent, type AgentEvent } from "./agent-event.js";

export type EventListener = (event: Readonly<AgentEvent>, version: number) => void;

export class EventStore {
  private readonly events: Readonly<AgentEvent>[] = [];
  private readonly listeners = new Set<EventListener>();

  append(event: AgentEvent): number {
    assertAgentEvent(event);

    const frozen = deepFreeze(structuredClone(event));
    this.events.push(frozen);

    const version = this.events.length;
    for (const listener of this.listeners) {
      listener(structuredClone(frozen), version);
    }

    return version;
  }

  version(): number {
    return this.events.length;
  }

  all(): AgentEvent[] {
    return this.events.map((event) => structuredClone(event));
  }

  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  waitForEventAfter(cursor: number, timeoutMs: number): Promise<AgentEvent | undefined> {
    if (this.events.length > cursor) {
      return Promise.resolve(structuredClone(this.events[cursor]));
    }

    return new Promise((resolve) => {
      let unsubscribe: (() => void) | undefined;

      const timer = setTimeout(() => {
        unsubscribe?.();
        resolve(undefined);
      }, timeoutMs);

      unsubscribe = this.subscribe((event, version) => {
        if (version <= cursor) return;

        clearTimeout(timer);
        unsubscribe?.();
        resolve(structuredClone(event));
      });
    });
  }
}

function deepFreeze<T>(value: T): Readonly<T> {
  if (typeof value !== "object" || value === null) return value;

  Object.freeze(value);

  for (const key of Object.keys(value)) {
    const child = (value as Record<string, unknown>)[key];
    if (typeof child === "object" && child !== null && !Object.isFrozen(child)) {
      deepFreeze(child);
    }
  }

  return value;
}

