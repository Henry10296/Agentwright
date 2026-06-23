import { initCommand } from "./init.js";
import { inspectCommand } from "./inspect.js";
import { reportCommand } from "./report.js";
import { showReportCommand } from "./show-report.js";
import { testCommand } from "./test.js";
import type { CliCommand } from "../cli/types.js";

export const commandList: CliCommand[] = [testCommand, inspectCommand, reportCommand, initCommand, showReportCommand];
export const commands = new Map(commandList.map((command) => [command.name, command]));
