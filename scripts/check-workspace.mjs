import { existsSync } from "node:fs";
import { resolve } from "node:path";

const requiredPaths = [
  "package.json",
  "pnpm-workspace.yaml",
  "tsconfig.json",
  ".github/pull_request_template.md",
  ".github/workflows/ci.yml",
  "docs/PROJECT_MANAGEMENT.md",
  "docs/GITHUB_BRANCHING.md",
  "docs/ISSUE_BACKLOG.md",
  "packages/core/package.json",
  "packages/core/src/index.ts",
  "packages/core/test/agent-event.test.mjs"
];

const missing = requiredPaths.filter((path) => !existsSync(resolve(path)));

if (missing.length > 0) {
  console.error("Missing required workspace files:");
  for (const path of missing) {
    console.error(`- ${path}`);
  }
  process.exit(1);
}

console.log("Workspace foundation files are present.");

