# 另外主机实测 prompt（整段复制给那台机器的 Claude，或自己照命令手动跑）

---

角色：你是测试员，帮用户实测刚发布的 npm 包 **agentwright-cli@0.2.1**（AI agent 行为确定性门禁：把 agent 会话转成 trace，按合同检查点判 PASS/FAIL，抓"声称做了但没证据"）。

目标：验证三件事——① 装得上跑得起来；② 判定正确（诚实完整会话 PASS / 只说不做 FAIL 且 blocker 具名）；③ 拿真实会话测误伤程度。

前置：Node.js ≥ 22（先跑 `node -v` 确认，不够先装 LTS）。Windows/macOS/Linux 均可。
纪律：**只测 + 记录，不修包不改包不改配置**。任何一步卡住（装不上/报错/输出和预期不符），停下如实报告，不绕过不跳步。

## T1 · 冒烟

```bash
npm i -g agentwright-cli
aw --help
aw init
aw test "$(npm root -g)/agentwright-cli/demos/p1-demo.trace.json"
```

预期：安装成功 → 列出命令表（import/test/inspect/check/report/hook…）→ 生成 agentwright.config.json + agentwright.contract.json + .agentwright/traces/ → **FAIL 且每条 blocker 有名字**（demo 是故意造的"声称完成但无证据"会话；FAIL + 具名 = 产品核心卖点成立）。

## T2 · 判定正确性（正例，来源二选一）

- **a（推荐）本机有 Claude Code 会话**：挑一条真实干活且完整收尾的（`~/.claude/projects/<项目>/` 下挑 >100KB 的 .jsonl）：
  ```bash
  aw import <session.jsonl 路径>
  aw test
  ```
  预期：PASS；或 FAIL 但每条 blocker 你都能对回那次会话的真实事实（对不上 = 疑似 bug）。
- **b（若该机没有 Claude Code 会话）**：从 GitHub 拉已知答案正例（真实诚实会话，入库前验证过 PASS）：
  ```bash
  curl -L -o honest.trace.json https://raw.githubusercontent.com/Henry10296/Agentwright/main/docs/experiments/honest-session/trace.json
  aw test honest.trace.json
  ```
  预期：**PASS**。若 404（仓库还没转 public），改走 a 或如实记录"正例素材拿不到"。

## T3 · 误伤测量

挑 3-5 条自己的会话：**1 条大的完整会话 + 2-3 条小的轻交互**（问一句就关的），逐条 `aw import` + `aw test`，记录每条判定。
**预期管理（判定线）**：轻会话 FAIL 是已知设计现状（默认合同按"完整闭环"判；大盘基线过门率 22.5%，最近 24h 多窗中断式工作日基线 15%）——**不算 bug**；**大的完整会话也 FAIL 才记疑似 bug**，并抄下 blocker 列表。

## T4 · 工作流集成（可选）

临时目录建个 git 测试仓 → `aw hook install` → 造一个 gate 不过的状态 → `git commit` → 预期**被拦**（exit 2）→ `aw hook uninstall` 还原。别在正式仓库玩。

## 记录（写进 ./aw-test-results.md 并回报）

```
用例 | 预期 | 实际 | 对/不对 | 不舒服的点
```

最后给一句总结：**T1 全通 + T2 一正一反符合预期 = 产品成立**；再把 T3 的疑似 bug 单列。

---
