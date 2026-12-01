import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const npmCommand = "npm";
const npmOptions = { shell: process.platform === "win32" };
const tempRoot = await mkdtemp(join(tmpdir(), "agentwright-package-smoke-"));

try {
  const declaration = await readFile(join(repoRoot, "dist", "index.d.ts"), "utf8");
  assert.equal(
    declaration.includes("@agentwright/"),
    false,
    "dist/index.d.ts must not reference internal @agentwright/* workspace packages"
  );

  const pack = await run(npmCommand, ["pack", "--json", "--silent", "--pack-destination", tempRoot], { cwd: repoRoot, ...npmOptions });
  const packInfo = parsePackJson(pack.stdout);
  const tarball = join(tempRoot, packInfo[0].filename);

  await run(npmCommand, ["init", "-y"], { cwd: tempRoot, ...npmOptions });
  await run(npmCommand, ["install", "--silent", tarball, "typescript@^5.8.3", "@types/node@^22.15.30"], { cwd: tempRoot, ...npmOptions });

  const packageRoot = join(tempRoot, "node_modules", "agentwright-cli");
  await run(process.execPath, [join(packageRoot, "dist", "cli.js"), "-h"], { cwd: repoRoot });
  await run(process.execPath, [join(packageRoot, "dist", "mcp.js"), "--help"], { cwd: repoRoot });

  await writeFile(
    join(tempRoot, "index.ts"),
    [
      'import {',
      "  generateMarkdownReport,",
      "  generateReportForTrace,",
      "  inspectTraceFile,",
      "  runFineCheckForTrace,",
      "  runTraceTests,",
      "  type AgentWrightFineCheckName,",
      "  type AgentWrightTrace",
      '} from "agentwright-cli";',
      "",
      'const trace: AgentWrightTrace = { schemaVersion: "0.0.5", runId: "smoke", status: "passed" };',
      'const checkName: AgentWrightFineCheckName = "commit";',
      "",
      "generateMarkdownReport(trace);",
      'void runTraceTests(["docs/experiments/v004-five-websites"]);',
      'void inspectTraceFile("docs/experiments/v005-self-reflection/self-correcting.trace.json");',
      'void runFineCheckForTrace("docs/experiments/v005-self-reflection/self-correcting.trace.json", checkName);',
      'void generateReportForTrace("docs/experiments/v005-self-reflection/self-correcting.trace.json");',
      ""
    ].join("\n"),
    "utf8"
  );
  await writeFile(
    join(tempRoot, "tsconfig.json"),
    JSON.stringify(
      {
        compilerOptions: {
          module: "NodeNext",
          moduleResolution: "NodeNext",
          noEmit: true,
          strict: true,
          target: "ES2022",
          types: ["node"]
        },
        include: ["index.ts"]
      },
      null,
      2
    ),
    "utf8"
  );
  await run(process.execPath, [join(tempRoot, "node_modules", "typescript", "bin", "tsc"), "-p", tempRoot], { cwd: tempRoot });

  await writeFile(
    join(tempRoot, "mcp-smoke.mjs"),
    [
      'import assert from "node:assert/strict";',
      'import { join } from "node:path";',
      'import { Client } from "@modelcontextprotocol/sdk/client/index.js";',
      'import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";',
      "",
      'const repoRoot = process.env.AGENTWRIGHT_REPO_ROOT;',
      'const mcpPath = join(process.cwd(), "node_modules", "agentwright-cli", "dist", "mcp.js");',
      'const client = new Client({ name: "agentwright-package-smoke", version: "0.0.0" });',
      "const transport = new StdioClientTransport({",
      "  command: process.execPath,",
      "  args: [mcpPath],",
      "  cwd: repoRoot,",
      '  stderr: "pipe"',
      "});",
      "",
      "await client.connect(transport);",
      "try {",
      "  const tools = await client.listTools();",
      "  const names = tools.tools.map((tool) => tool.name).sort();",
      '  assert.deepEqual(names, ["agentwright_check", "agentwright_inspect", "agentwright_report", "agentwright_test"].sort());',
      "  const result = await client.callTool({",
      '    name: "agentwright_check",',
      "    arguments: {",
      '      tracePath: "docs/experiments/v005-self-reflection/self-correcting.trace.json",',
      '      check: "commit"',
      "    }",
      "  });",
      '  const content = result.content?.[0];',
      '  assert.equal(content?.type, "text");',
      "  const parsed = JSON.parse(content.text);",
      '  assert.equal(parsed.status, "passed");',
      "} finally {",
      "  await client.close();",
      "}",
      ""
    ].join("\n"),
    "utf8"
  );
  await run(process.execPath, [join(tempRoot, "mcp-smoke.mjs")], {
    cwd: tempRoot,
    env: { ...process.env, AGENTWRIGHT_REPO_ROOT: repoRoot }
  });

  console.log(`package smoke passed: ${packInfo[0].filename}`);
} finally {
  await rm(tempRoot, { recursive: true, force: true });
}

function parsePackJson(stdout) {
  const trimmed = stdout.trim();
  const start = trimmed.indexOf("[");
  const end = trimmed.lastIndexOf("]");
  assert.ok(start >= 0 && end > start, `npm pack did not return JSON: ${trimmed}`);
  const parsed = JSON.parse(trimmed.slice(start, end + 1));
  assert.ok(Array.isArray(parsed) && parsed.length === 1, "npm pack JSON must contain exactly one package");
  return parsed;
}

function run(command, args, options = {}) {
  return new Promise((resolveRun, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? repoRoot,
      env: options.env ?? process.env,
      shell: options.shell ?? false,
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolveRun({ stdout, stderr });
        return;
      }
      reject(new Error(`${command} ${args.join(" ")} failed with code ${code}\n${stdout}\n${stderr}`));
    });
  });
}
