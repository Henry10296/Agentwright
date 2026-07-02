import { chmod, mkdir, rm } from "node:fs/promises";
import { build } from "esbuild";

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });

const shared = {
  bundle: true,
  external: ["@modelcontextprotocol/sdk", "@modelcontextprotocol/sdk/*", "zod"],
  format: "esm",
  logLevel: "info",
  platform: "node",
  sourcemap: false,
  target: "node22"
};

await build({
  ...shared,
  entryPoints: ["src/index.ts"],
  outfile: "dist/index.js"
});

await build({
  ...shared,
  entryPoints: ["packages/report/src/cli.ts"],
  outfile: "dist/cli.js"
});

await build({
  ...shared,
  entryPoints: ["src/mcp.ts"],
  outfile: "dist/mcp.js"
});

await Promise.all([chmod("dist/cli.js", 0o755), chmod("dist/mcp.js", 0o755)]);
