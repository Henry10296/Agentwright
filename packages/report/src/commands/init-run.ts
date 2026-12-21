import { mkdir, writeFile } from "node:fs/promises";
import { basename, join, normalize } from "node:path";
import { flagValue, positionalArgs } from "../cli/args.js";
import type { FineCheckName } from "../cli/checks.js";
import type { CliCommand } from "../cli/types.js";

const checkNames = new Set(["intent", "evidence", "trajectory", "commit"]);

/** Gates removed with the 0.4.0 κ fine-check retirement — named, not silently unknown. */
const removedGates = new Set(["reflection", "correction"]);

export const initRunCommand: CliCommand = {
  name: "init-run",
  summary: "Create run.json trace scenario config",
  help: [
    "Usage:",
    "  agentwright init-run <directory> [--trace <trace.json>] [--gate <gate>] [--expected-exit 0|2]",
    "",
    "Creates a run.json that points to real trace JSON. aw run will fail until that trace exists."
  ],
  async run(args: string[]): Promise<void> {
    const outDir = positionalArgs(args)[0];
    if (!outDir) throw new Error("Usage: agentwright init-run <directory> [--trace <trace.json>]");

    const gate = parseGate(flagValue(args, "--gate"));
    const expectedExit = parseExpectedExit(flagValue(args, "--expected-exit"));
    const traceFile = flagValue(args, "--trace") ?? "trace.json";
    const reportFile = flagValue(args, "--report") ?? "report.md";
    const name = flagValue(args, "--name") ?? basename(normalize(outDir));

    const spec = {
      name,
      outDir,
      traces: [
        {
          trace: traceFile,
          report: reportFile
        }
      ],
      checks: [
        {
          expectedExit,
          gate,
          trace: traceFile
        }
      ],
      readme: [
        `# ${name}`,
        "",
        "This AgentWright run config checks a real trace file. It does not start an agent adapter or synthesize behavior.",
        "",
        "Run:",
        "",
        "```powershell",
        `aw run ${join(outDir, "run.json")}`,
        `aw check ${gate} ${join(outDir, traceFile)}`,
        "```",
        "",
        `Create or copy the real trace to \`${traceFile}\` before running the scenario.`
      ].join("\n")
    };

    await mkdir(outDir, { recursive: true });
    await writeFile(join(outDir, "run.json"), `${JSON.stringify(spec, null, 2)}\n`, "utf8");
    console.log(`Wrote ${join(outDir, "run.json")}`);
  }
};

function parseGate(value: string | undefined): FineCheckName {
  const gate = value ?? "commit";
  if (removedGates.has(gate)) {
    throw new Error(
      `gate "${gate}" was removed in 0.4.0 (κ fine-check retirement; SPEC §7.4/§8). Use one of: intent, evidence, trajectory, commit.`
    );
  }
  if (!checkNames.has(gate)) throw new Error(`Unknown gate: ${gate}`);
  return gate as FineCheckName;
}

function parseExpectedExit(value: string | undefined): 0 | 2 {
  if (value === undefined) return 0;
  if (value === "0") return 0;
  if (value === "2") return 2;
  throw new Error("--expected-exit must be 0 or 2");
}
