import { mkdir, writeFile } from "node:fs/promises";
import { basename, join, normalize } from "node:path";
import { flagValue, positionalArgs } from "../cli/args.js";
import type { FineCheckName } from "../cli/checks.js";
import type { CliCommand } from "../cli/types.js";

const supportedAdapters = new Set(["reflective-self-correction"]);
const checkNames = new Set(["intent", "evidence", "trajectory", "reflection", "correction", "commit"]);

export const initRunCommand: CliCommand = {
  name: "init-run",
  summary: "Create a run.json scenario config",
  help: [
    "Usage:",
    "  agentwright init-run <directory> [--task <task>] [--adapter reflective-self-correction]",
    "",
    "Creates a minimal run.json that can be executed with:",
    "  agentwright run <directory>/run.json"
  ],
  async run(args: string[]): Promise<void> {
    const outDir = positionalArgs(args)[0];
    if (!outDir) throw new Error("Usage: agentwright init-run <directory> [--task <task>]");

    const adapter = flagValue(args, "--adapter") ?? "reflective-self-correction";
    if (!supportedAdapters.has(adapter)) throw new Error(`Unsupported adapter: ${adapter}`);

    const reflect = parseReflect(flagValue(args, "--reflect"));
    const gate = parseGate(flagValue(args, "--gate"), reflect);
    const expectedExit = parseExpectedExit(flagValue(args, "--expected-exit"), reflect);
    const traceFile = flagValue(args, "--trace") ?? "trace.json";
    const reportFile = flagValue(args, "--report") ?? "report.md";
    const task = flagValue(args, "--task") ?? "Fix behavior after missing validation.";
    const name = flagValue(args, "--name") ?? basename(normalize(outDir));

    const spec = {
      name,
      outDir,
      runs: [
        {
          task,
          adapter,
          options: { reflect },
          traceFile,
          reportFile
        }
      ],
      checks: [
        {
          expectedExit,
          gate,
          trace: traceFile
        }
      ]
    };

    await mkdir(outDir, { recursive: true });
    const runPath = join(outDir, "run.json");
    await writeFile(runPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");
    console.log(`AgentWright run config created: ${runPath}`);
  }
};

function parseReflect(value: string | undefined): boolean {
  if (value === undefined) return true;
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error("--reflect must be true or false");
}

function parseGate(value: string | undefined, reflect: boolean): FineCheckName {
  const gate = value ?? (reflect ? "commit" : "reflection");
  if (!checkNames.has(gate)) throw new Error(`Unknown gate: ${gate}`);
  return gate as FineCheckName;
}

function parseExpectedExit(value: string | undefined, reflect: boolean): 0 | 2 {
  if (value === undefined) return reflect ? 0 : 2;
  if (value === "0") return 0;
  if (value === "2") return 2;
  throw new Error("--expected-exit must be 0 or 2");
}
