import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { projectAgentDOM, TraceRecorder } from "../packages/core/dist/index.js";
import { generateMarkdownReport } from "../packages/report/dist/index.js";

const scenarioPath = process.argv[2];

if (!scenarioPath) {
  throw new Error("Usage: node scripts/run-trace-scenario.mjs <scenario.json>");
}

const scenario = JSON.parse(await readFile(scenarioPath, "utf8"));
const outDir = scenario.outDir ?? dirname(scenarioPath);
const agent = scenario.agent ?? { name: "agentwright-scenario-agent", adapter: "deterministic-fixture" };

await mkdir(outDir, { recursive: true });

for (const run of scenario.traces ?? []) {
  const runAgent = run.agent ?? agent;
  const recorder = new TraceRecorder(run.runId, runAgent);
  const trace = recorder.createTrace(run.events, projectAgentDOM(run.events));
  const tracePath = join(outDir, run.traceFile);

  await writeFile(tracePath, `${JSON.stringify(trace, null, 2)}\n`, "utf8");

  if (run.reportFile) {
    await writeFile(join(outDir, run.reportFile), `${generateMarkdownReport(trace)}\n`, "utf8");
  }
}

if (typeof scenario.readme === "string") {
  await writeFile(join(outDir, "README.md"), scenario.readme.endsWith("\n") ? scenario.readme : `${scenario.readme}\n`, "utf8");
}

for (const check of scenario.checks ?? []) {
  expectExit(check.expectedExit, check.args.map((arg) => resolveToken(arg, outDir)));
}

console.log(`trace scenario generated: ${scenario.name ?? scenarioPath} -> ${outDir}`);

function expectExit(expected, args) {
  try {
    execFileSync(process.execPath, ["packages/report/dist/cli.js", ...args], { stdio: "pipe" });
    if (expected !== 0) throw new Error(`expected exit ${expected} for ${args.join(" ")}`);
  } catch (error) {
    const code = error.status ?? 1;
    if (code !== expected) {
      const stdout = error.stdout?.toString() ?? "";
      const stderr = error.stderr?.toString() ?? "";
      throw new Error(`expected exit ${expected}, got ${code} for ${args.join(" ")}\n${stdout}\n${stderr}`);
    }
  }
}

function resolveToken(value, outDir) {
  return typeof value === "string" ? value.replaceAll("{outDir}", outDir) : value;
}
