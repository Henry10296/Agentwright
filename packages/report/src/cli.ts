import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { generateMarkdownReport } from "./index.js";
import type { AgentTrace } from "@agentwright/core";

const args = process.argv.slice(2);
const input = args[0];
const outIndex = args.indexOf("--out");
const output = outIndex >= 0 ? args[outIndex + 1] : undefined;

if (!input || !output) {
  console.error("Usage: agentwright-report <trace.json> --out <report.md>");
  process.exitCode = 1;
} else {
  const trace = JSON.parse(await readFile(input, "utf8")) as AgentTrace;
  const report = generateMarkdownReport(trace);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, `${report}\n`, "utf8");
  console.log(`Wrote ${output}`);
}
