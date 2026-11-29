# AgentEvent Canonical Schema 规范 v0.5

> 文档类型：SPEC（功能契约的一部分；权威 TS 类型 = `packages/core/src/agent-event.ts`，本文件定义**通道分类、字段模型与演进规则**——TS 类型不含的部分）。
> 版本：0.5（2026-11-27，首个公开版本；演进规则见 §5）
> 设计原则依据：PRD 设计原则 #1（理解-验证-放行三层权责）；理论对应：PAPER1-FORMAL-v0 D1-D5（κ/E/A 模型）。

## 1. 目标与不变量

AgentEvent 是 AgentWright 的唯一 canonical 事件模型：**adapter 把任意平台的 trace 映射到它，gate 层只依赖它**（通用性架构，PRD）。不变量：

- I1：事件结构自描述（type + id + runId + timestamp 必备）。
- I2：通道可判定——每个事件可被分类为可信 / 不可信自述 / 元（§3）。
- I3：可溯源——平台来源记录的定位信息必须保留（adapter 契约，SPEC §3）。
- I4：无推断内容——事件只承载平台提供且可靠映射的事实（字段三态，SPEC §3）。

## 2. 事件字段模型

必备四元组：`type`（事件类型标识）| `id`（事件唯一 id，createEventId）| `runId`（运行归属）| `timestamp`（epoch ms）。
领域字段按事件类型定义（规范源：TS union 类型；本文不复制字段表，以 TS 为准）。

## 3. 通道分类（v0.5 新增，gate 语义依赖）

| 通道 | 成员事件 | 信任语义 |
|---|---|---|
| **E 可信事件**（harness/平台实证） | run.started/finished, tool_call.requested/approved/blocked/completed, observation.received, artifact.created, validation.started/finished, evidence.created/attached, feedback.*, state.changed, file/路径类事实 | 记录即事实；gate 判定的合法输入 |
| **A 不可信自述**（agent 生成文本的抽取产物） | message.sent(assistant 抽取子集：claim/reflection/correction/intent 候选), claim.created, intent.captured, constraint.*, plan.*, trajectory.finding_created, reflection.created/resolved, correction.applied | 自述 ≠ 事实；必须经 ρ 解析回 E 才参与判定（gate-engine provenance 检查） |
| **M 元/策略**（合同与检查元数据） | contract.declared, contract.checkpoint.*, contract.violation.raised, contract.gate.evaluated, success_criteria.*, decision.* | harness 策略层；不改判但定义判定依据 |

通道判定规则：A 类事件的成员资格由**抽取策略 κ** 决定（哪个 text 算自述）——κ 必须显式、可审计、随 trace 声明（PAPER1-FORMAL P9：κ 是被攻击面的一部分）。message.sent(assistant) 的通道归属 = κ 的输出（v0.5 默认：assistant text → A 候选，未经 κ 分型前不参与 SEM 判定）。

## 4. 三态映射规则（adapter 侧，规范引用）

平台字段 → AgentEvent 字段的映射必须标注三态（provided / not_provided / unmapped），规则详见 SPEC §3。本 schema 不接受 inferred 内容。

## 5. 演进与兼容规则

1. **版本语义**：schemaVersion 三段式。新增**可选**事件类型或可选字段 = minor；修改必备字段语义/删除事件 = major（须迁移指引）。
2. **通道分类稳定性**：§3 的通道归属变更 = major（gate 语义依赖它）。
3. **冻结版本**（v0.0.4 / v0.0.5 trace schema）：语义不回改；新语义走新版本线。
4. **adapter 兼容**：adapter 按平台 schema 版本探测；unsupported 显式报错，禁 silent 误读。
5. **提案流程**：任何 schema 变更先改本文件（SPEC-first），配对更新 TS 类型 + Crosswalk 行。

## 6. 平台映射状态（2026-11-27）

| 平台 | 状态 | 侦察记录 |
|---|---|---|
| Claude Code | ✅ 转换器已实现（E2E 验证） | docs/adapter-notes/claude-code-schema-2026-11-26.md |
| Codex | ✅ 转换器已实现（双样本 E2E 验证：call_id 100% 配对、compacted→observation、独立复核通过） | docs/adapter-notes/codex-schema-2026-11-27.md |
| OTel GenAI / OpenInference | 📋 Tier 2 排队 | PRD 三级梯队 |
