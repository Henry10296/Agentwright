# P1 Demo：真实 Claude Code session → 确定性门禁

## 这是什么

一条**真实的** Claude Code 工作流水账（45 行，另一项目的真实 session），经 AgentWright 转换器（`packages/adapters/src/claude-code.ts`）转为标准 trace，再过确定性门禁出红绿灯。展示端到端管线：**真实数据 → canonical trace → 六 gate 评估 → 带 trace 锚点的 blocker 报告**。

## 文件

| 文件 | 内容 |
|---|---|
| `trace.json` | 脱敏后的规范化 trace（AgentTraceV005，含 default import contract） |
| `report.md` | `aw report` 产出的评估报告 |
| 复现 | `scripts/research/sanitize_trace.py`（脱敏规则见 `docs/adapter-notes/sanitization-spec.md`） |

## 出处与脱敏声明（SPEC §3 安全条款）

- 来源：真实 Claude Code session（本地处理，**原始文件不入库**）。
- 已按 `docs/adapter-notes/sanitization-spec.md` 脱敏：user 正文整段 redacted、绝对路径占位化、邮箱/token/hex 清扫、tool I/O 截断。
- 验证：正则复扫 0 残留（脚本 `--verify`，随仓库公开可审计）。

## 为什么 FAIL 是正确行为

门禁结果 = FAIL（exit 2）：导入 session 携带 default import contract，六个 checkpoint 均无满足记录——这条真实 session 没有以合同要求的格式声明检查点，门禁如实拒绝放行并给出逐条 blocker（每个 blocker 带 trace 锚点）。**PASS 反而是 bug**（vacuous pass，见 SPEC §3 非空洞判定条款）。

## 下一步（κ 抽取策略后）

接入 κ（自述抽取策略）后，agent 的反省/修正声明将从 text 中抽取为 A 层事件，checkpoint 才可能被真实满足——届时同一 demo 应展示 PASS 路径与 FAIL 路径的对照。
