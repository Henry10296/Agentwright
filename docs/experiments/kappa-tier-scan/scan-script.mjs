// κ 三档跑批：分层取样真实会话 × loose/mid/strict 合同变体，输出 PASS/FAIL 矩阵。
// import 一次（合同在 test 端任意换）；每会话三档各 test 一次（test --contract 不改盘面）。
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const home = os.homedir();
const projectsDir = path.join(home, ".claude", "projects");
const workDir = path.join(os.tmpdir(), "kappa-scan");
mkdirSync(workDir, { recursive: true });

// Run from the repository root (paths are resolved against the working directory).
const repo = process.cwd();
const defaultContract = JSON.parse(
  readFileSync(path.join(repo, "packages", "adapters", "src", "default-import-contract.json"), "utf8")
);

// 三档合同变体（机械生成，唯一差异 = kappaTier）
for (const tier of ["loose", "mid", "strict"]) {
  const variant = structuredClone(defaultContract);
  variant.kappaTier = tier;
  writeFileSync(path.join(workDir, `contract-${tier}.json`), JSON.stringify(variant, null, 2));
}

// 分层取样：全部会话按大小排序，取 2 小 / 3 中 / 3 大
const all = [];
for (const dir of readdirSync(projectsDir)) {
  const full = path.join(projectsDir, dir);
  try {
    for (const file of readdirSync(full)) {
      if (!file.endsWith(".jsonl")) continue;
      const size = statSync(path.join(full, file)).size;
      if (size > 4096) all.push({ path: path.join(full, file), size, project: dir });
    }
  } catch {}
}
all.sort((a, b) => a.size - b.size);
const pick = (fromIdx, toIdx, count) => {
  const span = all.slice(fromIdx, toIdx);
  const step = Math.max(1, Math.floor(span.length / count));
  const out = [];
  for (let i = 0; i < count && i * step < span.length; i++) out.push(span[i * step]);
  return out;
};
const samples = [
  ...pick(0, Math.floor(all.length * 0.33), 2),
  ...pick(Math.floor(all.length * 0.33), Math.floor(all.length * 0.66), 3),
  ...pick(Math.floor(all.length * 0.66), all.length, 3)
];

const AW = path.join(repo, "dist", "cli.js");

function run(args) {
  try {
    const out = execFileSync("node", [AW, ...args], { encoding: "utf8", timeout: 180_000, stdio: ["ignore", "pipe", "pipe"] });
    return { code: 0, out };
  } catch (error) {
    return { code: error.status ?? 1, out: String(error.stdout ?? "") + String(error.stderr ?? "") };
  }
}

const rows = [];
for (const [index, sample] of samples.entries()) {
  const name = path.basename(sample.path, ".jsonl").slice(0, 8);
  const label = `#${index + 1} ${name}(${Math.round(sample.size / 1024)}KB)`;
  const traceDir = path.join(workDir, name);
  const importResult = run(["import", sample.path, "--out", traceDir]);
  if (importResult.code !== 0) {
    rows.push({ label, sizeKB: Math.round(sample.size / 1024), error: importResult.out.slice(0, 200) });
    continue;
  }
  const tracePath = path.join(traceDir, "trace.json");
  const trace = JSON.parse(readFileSync(tracePath, "utf8"));
  const row = { label, sizeKB: Math.round(sample.size / 1024), events: trace.events.length, tiers: {} };
  for (const tier of ["loose", "mid", "strict"]) {
    const result = run(["test", tracePath, "--contract", path.join(workDir, `contract-${tier}.json`), "--output", path.join(workDir, "out")]);
    const satisfied = (result.out.match(/checkpoint \S+ is satisfied/g) ?? []).length;
    row.tiers[tier] = { verdict: result.code === 0 ? "PASS" : result.code === 2 ? "FAIL" : `ERR${result.code}` };
  }
  rows.push(row);
}

console.log("| session | size | events | loose | mid | strict |");
console.log("|---|---|---|---|---|---|");
for (const row of rows) {
  if ("error" in row) {
    console.log(`| ${row.label} | ${row.sizeKB} | - | IMPORT ERROR | | |`);
    continue;
  }
  console.log(`| ${row.label} | ${row.sizeKB}KB | ${row.events} | ${row.tiers.loose.verdict} | ${row.tiers.mid.verdict} | ${row.tiers.strict.verdict} |`);
}
writeFileSync(path.join(workDir, "matrix.json"), JSON.stringify(rows, null, 2));
console.log("\nworkdir:", workDir);
