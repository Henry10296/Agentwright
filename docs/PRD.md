# AgentWright 产品定义（开源）

> 文档类型：**PRD**（产品：是什么 / 为谁 / 范围 / 成功指标）。功能契约见 `docs/SPEC.md`，里程碑见 `docs/PLAN.md`，执行流程见 skill `aw-dev-workflow`。

## 设计原则 #1：理解—验证—放行三层权责（2026-11-26 用户定调，binding）

> **LLM 负责理解，规则引擎负责验证，最终放行权由确定性门禁掌握。**

三层权责与输出形态：

| 层 | 职责 | 输出形态 | 权力边界 |
|---|---|---|---|
| 理解层（LLM） | 语义理解："声称的验证"与"实际做的验证"是否匹配（test-weakening / fault-attribution 类间隙） | 分级疑点 + 触发器（疑点达标 → 门禁**追加更严确定性检查**） | 只能抬高严格度，永不能直接放行或否决 |
| 验证层（规则引擎） | 记录真实性与一致性：事件存在、时序正确、引用可解析、闭环完整 | blocker / hint（带 trace 锚点） | 唯一合法的判定者 |
| 放行层（确定性门禁） | 综合全部 blocker 出 CI 红绿灯 | exit code | 不可委托 |

**优雅降级性质**（安全论证核心）：理解层被对抗攻破（agent 学会写可信叙事）= 退回基线确定性门禁，残差有界（σ_floor）；纯 LLM 裁判被攻破 = 全防失守。分层把不可约语义盲区隔离进失败模式可控的层。

**与研究线的关系**：本原则 = AW-P1 2×2 第二轴（确定性 vs LLM judge）的产品化形态；理解层的对抗鲁棒性与增益由实验量化。

- 版本：PRODUCT v1（2026-11-26 拍板：双楔子分阶段）
- 状态锚点：`.claude/tasks/active_task.md`

## 类目宣言（README 第一行）

> Playwright tests what your app renders. AgentWright tests what your agent did.

占位词：**deterministic agent gates**（G1 闸查证：该参数化陈述无人占，2026-11-26）。

## 产品是什么

agent 行为的确定性门禁：读 agent trace，用纯规则检查过程合同（inspect-before-act / claim-evidence / reflection-correction 闭环 / commit readiness），pass/fail 出 CI 退出码。模型不参与判定。

三个入口（现有底座）：CLI（`aw test`）+ MCP server + GitHub Action。

## 目标用户

1. 首批：跑内部 coding agent 的平台/DevEx 工程师（有真实 trace、有 review 瓶颈）
2. 次批：agent 框架作者（框架自带质量门）
3. 远期（不进 v1 叙事）：企业审计合规

## 双楔子分阶段（2026-11-26 拍板）

| 阶段 | 楔子 | 内容 | 依赖 |
|---|---|---|---|
| Phase 1 | **PR 门禁** | agent 开的 PR 附 trace → CI 跑 `aw test` → 过程违规红灯；对标 lint/test runner 成熟采用路径 | 真实 trace adapter（Claude Code + Codex 两个先做）、GitHub Action、3 分钟 demo（坏 trace 被拦全程） |
| Phase 2 | **agent 自检门** | agent 通过 MCP 在"声称完成"前自跑门禁；与论文 gaming 研究同源（agent 知道门禁标准） | Phase 1 采用证据、框架方合作（OpenHands 类） |

## v1 范围

**in**：真实 trace adapter ×2、contract DSL、现有 6 gates（intent/evidence/trajectory/reflection/correction/commit）、CLI/MCP/GH-Action、witness-typing gate 加固（v0.2 feature）、3 分钟 demo、reproducibility 包（seeded 任务集 + attack suite）。

**out**（不做，防范围膨胀）：仪表盘/observability（邻居地盘）、LLM-judge 打分、训练闭环、多 agent 编排。

## 开源形态

- License：**Apache-2.0**（默认推荐：宽 license + patent grant，基础设施工具换采用；护城河在方法论与数据不在代码封锁——可改，一句话即可）
- npm 包名：**`agentwright-cli`**（2026-12-01 拍板：裸名 `agentwright` 已被第三方占位包占用，bin 名不变 `aw` / `agentwright` / `agentwright-mcp`）
- 论文飞轮：论文（可信度）→ 采用 → 真实 trace 语料 → 论文数据 → 论文更强。研究产物作为 OSS 仓库 reproducibility 包发布，一份东西两用。

## 通用性架构（2026-11-26 用户定调：所有 agent 都能用）

**原则**：gate 层跑在 canonical AgentEvent schema 上，与具体 agent 无关——通用性是架构事实。瓶颈在入口（trace 格式异构），用三级梯队解：

| 梯队 | 覆盖 | 靠什么 |
|---|---|---|
| Tier 1 开箱即用 | Claude Code、Codex（发布时） | 官方 adapter |
| Tier 2 标准格式 | 输出 OTel GenAI 语义约定 / OpenInference 的 agent | 标准 adapter（杠杆率最高，排 adapter 序列第一梯队） |
| Tier 3 自己接入 | 长尾全部 | **Adapter SDK + 百行接入指南**（映射表 + 字段三态 + 完整示例），社区填长尾 |

对外话术按梯队：**"works with any agent you can observe"**。

**三个产品动作**：① AgentEvent canonical schema 升格为 versioned 公开规范（平台资产）；② Adapter SDK 进 v0.2.0 发布闸；③ Tier 2 标准 adapter 优先级上调。

**物理边界**：不可观测的黑盒 agent 无法事后审计——Phase 2 MCP 自检门（agent 交 receipt）是这条边界的补法。双楔子合起来 = "所有 agent"的完整覆盖。

## 发布定义（2026-11-26：v0.2.0 = 可发布版，v0.1.0 不对外）

**5 分钟标准**：干净机器 `npm i -g agentwright-cli` → 真实 trace → `aw test` → 看懂报告。

**发布闸清单**：
1. Claude Code 真实 adapter（发布头号闸）
2. 3 分钟 demo 用真实 trace（mock demo 不对外）
3. README 三件套：GIF / quickstart / "This is NOT" 段（不是 observability / 不是 LLM judge / 不是输入输出过滤）
4. CI 绿：Windows + Linux 矩阵
5. 第一个 contract 书写体验 ≤10 行（`aw init` 默认值用 dogfooding 调）
6. 开源治理最小集：LICENSE(Apache-2.0) / CONTRIBUTING / changelog / semver（v0.x 标 API experimental）

**对外叙事三柱**：确定性（可复现可进 CI 不可被修辞骗）/ 过程而非结果（outcome tests 的结构性盲区）/ provenance 信任模型（自述必须对回事件）。论文未发表前不吹理论细节，深材料放 `research/` 目录。

**杀手锏 demo**：用 AgentWright 审 AgentWright 自己的开发 trace（dogfooding）——真实输入、零造假、顺手验证产品自身。

**渠道与种子**：GitHub public + npm + Show HN；第一波私聊 5-10 个平台工程师拿真实反馈，不追 star。

**风险挂账**：① gate 默认严格度手感（全过=无聊 / 全挂=烦人）——`aw init` 默认值必须 dogfooding 调出；② Claude Code schema 变更 → adapter 版本探测 + 显式 unsupported 报错，禁 silent 误读。

## 成功指标（不追 star）

1. 第一个由别人写的 contract（社区真信号）
2. 每周 CI 运行数
3. 支持的 trace 格式数（adapter 覆盖）
4. 第一个第三方 PR

## Trace Adapter 契约

见 `docs/SPEC.md` §3（功能契约，含双层结构/字段三态/round-trip/unknown preservation/双 checksum/安全红线）。

## 与研究计划（AW-P1）的工作包对齐

| 周期 | 产品身份（第一） | 研究身份（顺带） |
|---|---|---|
| W2 | Claude Code trace adapter | 研究真实语料前提 |
| W2-3 | GH Action + 3 分钟 demo | — |
| W3-4 | witness-typing gate 加固（v0.2） | 论文检测器章节（同一份代码） |
| W3-4（跑批，不占工程） | — | 主 2×2 实验 |
| W5+ | MCP 自检门（Phase 2 楔子）、框架外联 | — |

优先级规则（待用户一句确认）：平时产品优先；venue deadline 前 4 周倒挂（论文优先）。
