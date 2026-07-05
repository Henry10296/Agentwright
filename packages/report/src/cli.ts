#!/usr/bin/env node
import { basename } from "node:path";
import { commands } from "./commands/index.js";
import { isHelpFlag } from "./cli/args.js";
import type { CliCommand } from "./cli/types.js";

const rawArgs = process.argv.slice(2).filter((arg) => arg !== "--");
const invokedAsReport = basename(process.argv[1] ?? "").includes("agentwright-report");

try {
  const resolution = resolveCommand(rawArgs, invokedAsReport);

  if (resolution.kind === "main-help") {
    printMainHelp();
    process.exitCode = 0;
  } else if (resolution.kind === "command-help") {
    printCommandHelp(resolution.command);
    process.exitCode = 0;
  } else if (resolution.kind === "unknown") {
    console.error(`Unknown command: ${resolution.commandName}`);
    console.error("");
    printMainHelp();
    process.exitCode = 1;
  } else {
    await resolution.command.run(resolution.args);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

type CommandResolution =
  | { kind: "main-help" }
  | { kind: "command-help"; command: CliCommand }
  | { kind: "run"; command: CliCommand; args: string[] }
  | { kind: "unknown"; commandName: string };

function resolveCommand(args: string[], reportBin: boolean): CommandResolution {
  if (reportBin) return resolveReportBin(args);
  if (args.length === 0 || isHelpFlag(args[0]!)) return { kind: "main-help" };

  if (args[0] === "help") {
    const command = args[1] ? commands.get(args[1]) : undefined;
    return command ? { kind: "command-help", command } : { kind: "main-help" };
  }

  const command = commands.get(args[0]!);
  if (!command) return { kind: "unknown", commandName: args[0]! };

  const commandArgs = args.slice(1);
  if (commandArgs.some(isHelpFlag)) return { kind: "command-help", command };
  return { kind: "run", command, args: commandArgs };
}

function resolveReportBin(args: string[]): CommandResolution {
  const reportCommand = commands.get("report")!;
  if (args.length === 0 || args.some(isHelpFlag)) return { kind: "command-help", command: reportCommand };

  const command = commands.get(args[0]!);
  if (command) {
    const commandArgs = args.slice(1);
    if (commandArgs.some(isHelpFlag)) return { kind: "command-help", command };
    return { kind: "run", command, args: commandArgs };
  }

  return { kind: "run", command: reportCommand, args };
}

function printMainHelp(): void {
  const lines = [
    "Usage:",
    "  agentwright <command> [options]",
    "",
    "Commands:",
    ...[...commands.values()].filter((command) => !command.hidden).map((command) => `  ${command.name.padEnd(16)} ${command.summary}`),
    "",
    "Run agentwright <command> -h for command-specific help.",
    "",
    "Exit codes:",
    "  0 meta-test passed or command completed",
    "  2 meta-test failed with blockers",
    "  1 usage, command, or trace loading failed"
  ];
  console.log(lines.join("\n"));
}

function printCommandHelp(command: CliCommand): void {
  console.log(command.help.join("\n"));
}
