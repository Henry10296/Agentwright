import { checkCommand } from "./check.js";
import { checkCommitCommand } from "./check-commit.js";
import { checkCorrectionCommand } from "./check-correction.js";
import { checkEvidenceCommand } from "./check-evidence.js";
import { checkIntentCommand } from "./check-intent.js";
import { checkReflectionCommand } from "./check-reflection.js";
import { checkTrajectoryCommand } from "./check-trajectory.js";
import { hookCommand } from "./hook.js";
import { importCommand } from "./import.js";
import { initCommand } from "./init.js";
import { initRunCommand } from "./init-run.js";
import { inspectCommand } from "./inspect.js";
import { reportCommand } from "./report.js";
import { runCommand } from "./run.js";
import { showReportCommand } from "./show-report.js";
import { testCommand } from "./test.js";
import { traceCommand } from "./trace.js";
import type { CliCommand } from "../cli/types.js";

export const commandList: CliCommand[] = [
  runCommand,
  testCommand,
  inspectCommand,
  checkCommand,
  checkIntentCommand,
  importCommand,
  checkEvidenceCommand,
  checkTrajectoryCommand,
  checkReflectionCommand,
  checkCorrectionCommand,
  checkCommitCommand,
  hookCommand,
  traceCommand,
  reportCommand,
  initRunCommand,
  initCommand,
  showReportCommand
];
export const commands = new Map(commandList.map((command) => [command.name, command]));
