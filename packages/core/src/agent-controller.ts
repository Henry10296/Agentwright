import type { AgentCommand, AgentCommandOf, AgentCommandType } from "./agent-command.js";
import type { AgentEvent } from "./agent-event.js";
import type { EventStore } from "./event-store.js";

export class AgentController {
  private readonly commands: AgentCommand[] = [];
  private readonly listeners = new Set<(command: AgentCommand) => void>();

  constructor(
    private readonly events: EventStore,
    private readonly contextProvider: () => unknown
  ) {}

  emit(event: AgentEvent): void {
    this.events.append(event);
  }

  enqueueCommand(command: AgentCommand): void {
    this.commands.push(structuredClone(command));
    for (const listener of this.listeners) {
      listener(structuredClone(command));
    }
  }

  waitForCommand<T extends AgentCommandType>(
    type: T,
    predicate: (command: AgentCommandOf<T>) => boolean,
    options: { timeout?: number } = {}
  ): Promise<AgentCommandOf<T>> {
    const timeout = options.timeout ?? 5_000;
    const existing = this.takeCommand((command): command is AgentCommandOf<T> => {
      return command.type === type && predicate(command as AgentCommandOf<T>);
    });

    if (existing) return Promise.resolve(structuredClone(existing));

    return new Promise((resolve, reject) => {
      let unsubscribe: (() => void) | undefined;

      const timer = setTimeout(() => {
        unsubscribe?.();
        reject(new Error(`Timed out waiting for command ${type}`));
      }, timeout);

      const listener = (command: AgentCommand) => {
        if (command.type !== type) return;

        const typed = command as AgentCommandOf<T>;
        if (!predicate(typed)) return;
        const consumed = this.takeCommand((candidate): candidate is AgentCommandOf<T> => {
          return candidate.commandId === typed.commandId;
        });
        if (!consumed) return;

        clearTimeout(timer);
        unsubscribe?.();
        resolve(structuredClone(consumed));
      };

      unsubscribe = this.subscribe(listener);
    });
  }

  async waitForApproval(toolCallId: string, options: { timeout?: number } = {}): Promise<"approved" | "blocked"> {
    const command = await this.waitForToolCommand(toolCallId, options);
    return command.type === "tool_call.approve" ? "approved" : "blocked";
  }

  async waitForCommit(decisionId: string, options: { timeout?: number } = {}): Promise<"committed"> {
    await this.waitForCommand("decision.commit", (item) => item.decisionId === decisionId, options);
    return "committed";
  }

  getContext<TContext = unknown>(): TContext {
    return this.contextProvider() as TContext;
  }

  private waitForToolCommand(
    toolCallId: string,
    options: { timeout?: number } = {}
  ): Promise<AgentCommandOf<"tool_call.approve"> | AgentCommandOf<"tool_call.block">> {
    const timeout = options.timeout ?? 5_000;
    const isMatch = (
      command: AgentCommand
    ): command is AgentCommandOf<"tool_call.approve"> | AgentCommandOf<"tool_call.block"> => {
      return (
        (command.type === "tool_call.approve" || command.type === "tool_call.block") &&
        command.toolCallId === toolCallId
      );
    };

    const existing = this.takeCommand(isMatch);
    if (existing) return Promise.resolve(structuredClone(existing));

    return new Promise((resolve, reject) => {
      let unsubscribe: (() => void) | undefined;
      const timer = setTimeout(() => {
        unsubscribe?.();
        reject(new Error(`Timed out waiting for tool command ${toolCallId}`));
      }, timeout);

      unsubscribe = this.subscribe((command) => {
        if (!isMatch(command)) return;
        const consumed = this.takeCommand((candidate): candidate is AgentCommandOf<"tool_call.approve"> | AgentCommandOf<"tool_call.block"> => {
          return candidate.commandId === command.commandId;
        });
        if (!consumed) return;

        clearTimeout(timer);
        unsubscribe?.();
        resolve(structuredClone(consumed));
      });
    });
  }

  private takeCommand<TCommand extends AgentCommand>(predicate: (command: AgentCommand) => command is TCommand): TCommand | undefined {
    const index = this.commands.findIndex(predicate);
    if (index === -1) return undefined;

    const [command] = this.commands.splice(index, 1);
    return command as TCommand;
  }

  private subscribe(listener: (command: AgentCommand) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
