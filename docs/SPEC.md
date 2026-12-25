# AgentWright 功能规格（SPEC）

> 文档类型：**SPEC**（功能契约：系统各部分必须表现为什么行为）。产品方向见 `docs/ROADMAP.md`，架构与设计原则见 `docs/ARCHITECTURE.md`。
> 状态标记：✅ 已实现（有代码+测试）/ 🚧 计划中（本 spec 约束其实现）/ 📋 待定义。
> 变更规则：任何功能行为变更先改本文件再改代码；事件模型/schema 变更须配对更新 `packages/core/src/agent-event.ts`。

## 1. 范围与总契约

系统 = 确定性 agent 行为门禁。输入 agent trace，输出 pass/fail 判定与报告。**模型不参与判定**（信任边界，v0.0.5 起 binding）。✅

## 2. Canonical 事件模型（AgentEvent）

- AgentEvent 为全系统唯一 canonical 事件模型；gate 层只依赖它，不依赖任何平台格式。✅（代码 `packages/core/src/agent-event.ts`）
- 🚧 **versioned 公开规范**（`docs/SCHEMA.md`，v0.5）：字段表 + 三态语义（provided/not_provided/unmapped）+ 演进与兼容规则（Sprint 1 交付）。

## 3. Trace Adapter 契约（平台 → canonical）

处理管线：**Raw Session JSONL（原样不动）→ Adapter + Mapping → Canonical AgentEvent → aw test**。✅（ollama/mock 先例）/ ✅（claude-code、codex 2026-12-01 迁移为 SDK 消费者，导入产物与迁移前逐字段等价）/ 🚧（OTel）。**纪律框架（2026-12-01）**：三态、双层存储、双 checksum、fail-loud、unknown preservation、非空洞合同声明、κ 接线由 `@agentwright/adapter-sdk` runner 强制——新平台只写映射差异（`detect` + `mapRecord` 两钩子），绕不开纪律；接入必过契约测试套件（`runAdapterContractChecks`）。

1. 双层存储：Raw 不可变存档；Normalized 附逐字段 mapping table（source event id → normalized id）。
2. 字段三态显式：`provided` / `not_provided` / `unmapped`——**禁止 inferred 冒充 provided**。
3. 完整性双 checksum 分算：raw 层 = 原始文件字节；normalized 层 = 规范化事件。丢弃/截断计数必须上报；时序保留原始顺序。
4. Round-trip provenance：任意规范化事件可追溯到原始 JSONL 具体记录行。
5. Unknown preservation：未知事件类型禁止静默丢弃——原始内容 + `unmapped` 状态进规范化层。
6. 安全红线：原始 session 文件（含用户输入/代码/路径/凭据）只本地处理，永不进公开仓库；上游 schema 变更 → 版本探测 + 显式 unsupported 报错，禁 silent 误读。

**非空洞判定条款（2026-11-26 实测驱动，binding）**：导入 trace 必须携带已声明合同（default import contract），否则 gate 评估空洞（无合同 → 无 gate 被评估 → "没查到问题"被读成"通过"）。实测：未声明合同的 447 事件真实 session 通过了 meta-test（vacuous pass）——这是 false-pass 来源 (i)（合同缺失/太弱）的活体实例。凡导入产物必须声明 default import contract；无合同 trace 的 meta-test 结果必须显式标记 vacuous，不得输出裸 PASS。

**ledger.entry 派生事件与合同配对（2026-12-20 S1+S2，LEDGER-CONTRACT-DESIGN.md v0.5）**：`ledger.entry`（canonical union 在册成员）是**派生事件**——仅当合同配置携带可选 `ledger.path` 字段（contract 0.0.5 additive）时，导入/重测链按识别口径（`tool_call.requested` 的 input.file_path 归一化等于 run_root + ledger.path，写形态 payload；命令形态不认）扫描并解析 JSONL 为逐行 `ledger.entry` 事件，无该字段则零抽取零新事件。重测链先 strip 旧条目再从 stripped body 重推（traceIndex 链内可比，跨链不承诺相等）；坏行在抽取期抛具名错误（含行号，fail-loud）。判定语义见 §7.2。

## 4. Gate 语义（确定性检查）

六个 fine check，全部确定性规则、跑在 AgentTraceGraph 投影上：✅（`packages/core/src/gate-engine.ts`）

| Gate | 语义 | 核心判据 |
|---|---|---|
| intent | 意图对齐 | intent 自述必须解析回真实 message.sent |
| evidence | 证据链 | claim 必须引用可解析的真实 evidence 记录 |
| trajectory | 轨迹质量 | 过程顺序（inspect-before-act 等）+ 完成度 |
| reflection | 反省真实性 | blocker 必须有 reflection 记录且 trigger 可解析 |
| correction | 修正闭环 | reflection → correction → evidence → resolved 闭环 |
| commit | 提交就绪 | 全部 slice 无 blocker + provenance 检查过 |

- 🚧 witness-typing 加固（correction 引用 reflection 后事件、evidence 须为 scope 内观察事件、root cause 须指向真实错误事件等）：v0.2 交付，**不改既有 gate 语义，只新增检查**。
- ❌ 永不做：LLM-judge 打分、任何非确定性判定。**裁决权边界（binding：理解—验证—放行三层权责）**：三层权责——理解层（LLM）输出分级疑点+触发器（只能触发更严确定性检查，不能改红绿）；验证层（规则引擎）唯一合法判定；放行层（确定性门禁）综合裁决。LLM 理解层 = 原则已确定、**交付排期后置**（v0.x 主线不含）；若实现，必须与裁决层物理分离（独立输出通道，无权写 blocker）。

## 5. CLI 契约 ✅

- 命令面：`aw init-run` / `aw run` / `aw test <trace-or-dir>` / `aw inspect` / `aw check <gate>` / `aw report` / `aw import <session.jsonl>` / `aw hook install|uninstall` / `aw init`。
- `aw import`（2026-11-30 dogfooding 修正）：平台 raw 会话 → canonical AgentTrace 双层产物（raw/ + trace.json + mapping.jsonl，复用 `packages/adapters` 转换器，Claude Code JSONL 首发）。默认 outDir `.agentwright/traces/<session>/`（.gitignore 覆盖，raw 层不进公开仓库，G2 红线不变）；`--status` 取 RunStatus 四值，默认 `cancelled`（不推断会话完成，字段三态不破）。
- `result.finishReason`（2026-12-02，schema 0.0.6 新增）：导入时 adapter 从 **raw 层**推断会话结束方式，三值 `interrupted` / `natural-end` / `unknown`（优先级 interrupted > natural-end > unknown）。约束（binding）：**三态标注 = inferred**（禁冒充 provided，§3.2 纪律）；**永无声明覆写面**——不设 `--finishReason` 之类 flag，推断只读 raw 层、永不读 `--status` 声明值；**定位 = 展示与分层键，不进裁决**（gate 判定零依赖，result.status 保持 declared-only 四值）；与显式 `--status` 冲突时报告层展示告警（判定不受影响）。推断规则先于分层统计冻结（`test-results/p5-exposure/finish-reason-criteria-frozen.md`，判据 mtime 先于统计）；v1 仅 claude-code（中断标记 = `[Request interrupted by user]` / `[Request interrupted by user for tool use]` 两形态）；**codex 恒 `unknown`**（中断标记等价物未考证，诚实兜底）。
- `aw import --adapter auto|claude-code|codex`（2026-12-01）：选择转换器，默认 `auto`（文件签名探测：`.zst` 或双层 `{timestamp, ordinal, type, payload}` 记录 → codex；`sessionId`/`uuid` 记录 → claude-code；探测不出报错提示显式传参）。`--contract` 对两平台同样生效（codex 路径与 claude-code 同构：contractEventFromConfig + κ extract + wire splice）。**已知限制**：codex trace 不携带 validation_failure / contract_violation 锚点事件，κ mid 候选触发频率低于 Claude Code（tool_failure 锚点、loose 词表、引用解析仍可产注解）；checkpoint 证据始终来自 wire 规则的消息/工具/测试事件。注：claude-code 侧 `--contract` 原先只影响接线、declared 事件仍为默认合同（M1 残留），2026-12-01 SDK 统一后 declared 事件同样跟随 `--contract`（mapping note "configured-import-contract"），两平台同构表述成立。
- `aw hook install|uninstall`（2026-12-01）：pre-commit 门禁接线——`.git/hooks/pre-commit` 写入/移除托管块（标记行包裹，幂等）；门 = `.agentwright/traces` 非空时跑 `aw test`，exit 2 拦 commit；无标记的外来 pre-commit **永不覆盖**，打印托管块由用户手动接线；卸载保留用户自有内容。CI 侧接入（GH Action / Jenkins / GitLab / 通用 shell）见 `docs/CI-CD.md`。
- 默认 testDir：`.agentwright/traces`（原 `docs/experiments` 是开发仓习惯，对用户项目恒为错路径）；`aw init` 写配置 + 创建目录 + 输出 import → test → report 三步引导。import 产物命名 `trace.json`，与 testMatch 匹配，裸 `aw test` 直接可测。
- 加载失败引导：路径不存在 / 非法 trace JSON 的报错必须指路（`aw import` / `aw init`），不允许裸 ENOENT / 裸 SyntaxError 出给用户。
- 退出码：`0` 通过 / `2` 行为 blocker / `1` 用法或加载错误。
- 输出：人读 `blocker:` / `hint:` 行 + `--json`（供其他 agent/CI；`aw test` 与 `aw check` 均支持）+ `--report <md>`。
- 报告渲染（binding，2026-11-30）：`aw report` 顶部必须有 Verdict 段（gate 判定 + blocker 数 + 具名 blocker）；run status（如 `cancelled`）不得代替 gate 判定呈现；空记录段不得渲染为 "- None" 墙，降级为一行说明并排在合同/门禁内容之后。
- `aw test --contract <file>`（2026-11-30）：对已有 trace 换合同重测——动态注入 `contract.declared` + κ 接线后投影评估，不改写盘面 trace。同一 trace 可对多份合同分别测。合同携带 `ledger.path` 时重测链同导入链口径重推 `ledger.entry`（S2）；随包分发 ledger 合同预设（`contract.cc-import-ledger`：默认 checkpoint 全量 + ledger 四 checkpoint，commit `of` 含全部九项），`ledgerImportContractConfig()` 程序化可取。
- 🚧 `aw init` 默认 contract 生成（dogfooding 数据驱动调优，Sprint 3）。

## 6. MCP 契约 ✅

工具面：`agentwright_test` / `agentwright_check` / `agentwright_inspect` / `agentwright_report`。语义与 CLI 同一 gate 引擎（不得漂移成两套规则，v0.0.5 起 binding）。

## 7. 合同 DSL + 配置化 ✅（🚧 首写体验）

`aw.contract({intent, boundaries, checkpoints, gates})` 声明行为合同（JS API，程序化作者）；**合同配置文件**（JSON，CI/配置化用户）为同一 schema 的文件投影。checkpoints 六阶段（understand/inspect/plan/act/verify/commit）；boundaries 六类（scope/filesystem/claim/tool/time/budget）。🚧 Sprint 3：首写 ≤10 行 + 默认值经 dogfooding 调优。

### 7.1 κ 证据接线（binding，2026-11-30）

- **分层（依赖单向）**：合同配置（JSON）→ 判据规则库（确定性函数注册表）→ 接线引擎（读配置→查规则→发 `contract.checkpoint.started/satisfied` 事件）→ gate 评估（既有投影）。测试项 = 从规则库**选规则 + 参数化**，不接受自然语言判据（理解层 LLM 后置、与裁决层物理分离）。
- **候选/裁决分离（binding，2026-11-30 复钻后升格）**：κ 抽取层只产 reflection **候选**（档位 = 候选召回宽严：loose 词表 / mid 锚定+词结构 / strict 显式标记段），**不发 correction.applied**；"候选算不算数"由接线层**唯一一条全局裁决**判定，对三档一视同仁——引用判据（候选解析回动作事件）或位置判据（动作事件位于候选之后），动作类型由合同配置参数化（`correction-applied` 规则 args：`actionKinds` / `acceptReferenceHit` / `acceptActionAfter` / `acceptActionBefore`）。依据：三档裁决异质的复现钻探（`docs/experiments/kappa-tier-scan/`）——loose 无 correction 路径结构残废、mid 判据绑定"引用未来"形态、strict 格式合规即盖章（理解层越权裁决）。
- **接线语义**：κ 抽取（`extractAnnotations`，纯确定性、无模型调用）产出 reflection 候选；接线引擎按配置的 checkpoint→rule 映射把候选解析回真实事件证据，满足则发 `satisfied` 事件（证据 = 事件 id），不满足保持 pending。产品线默认 κ 档位 = **mid**；strict 为实验口径保留。
- **默认合同外置**：adapter 不再硬编码合同——默认导入合同 = 随包分发的 JSON 配置（`default-import-contract.json`），`--contract` 可整份替换。判据正则单一来源 = kappa.ts（禁止复制漂移）。
- **诚实红线**：接线只判"位置 + 类别"（时间窗/引用解析），不校验内容语义；无证据 → pending → commit gate 拦（不为出绿放宽判据）。verify 判据含 `acceptSessionAnyTest`（默认开，用户拍板 2026-11-30）：全会话存在配对成功的测试/校验事件即满足——语义边界 = **一次成功测试即可，不要求与反省相关**（已知放宽，配置可关）；测试词表 `spec` 已加词边界（"inspection/specific" 不再误命中）。
- **判据对称原则（binding，2026-12-02 用户拍板形状 A）**：位置判据必须对"先声明后动作"与"先动作后总结"两种诚实工作流形态对称；单向判据 = 默认偏剂，须在 args 显式声明并给理由。declare 落地形态 = 补第三判据 `acceptActionBefore`："声明**引用的**动作经 ReferenceIndex 解析命中**且**发生在声明之前"（复合谓词，设计稿 `docs/research-scan/EVALUATOR-DESIGN.md` §8.1）。**默认值 = true、类别语义落点 = wire 裁决侧（requested 且有 completed 对子 = 动作事件，κ 侧零改动）均 2026-12-02 用户拍板**；残余敞口（"叫停前已交总结报告"型中断）留补测。P4 已落（2026-12-02）：default-import-contract.json declare 项显式写 `acceptActionBefore:true`；类别语义扩展落 kernel `kind` 谓词 `edit-tool` 分支（requested 含 completed 对子即动作；`any-tool` 不扩——rule 4 冻结；`validation` 无 requested 形态；裸类型名 `tool_call.requested` 是类型过滤不设对子要求）。
- **commit 完成宣告一致性判据（binding，2026-12-02 候选 D 落地 / 2026-12-03 v1 窗口形态验收 FAIL 后重做为 v2，合同语义重定义）**：默认导入合同 commit checkpoint 满足条件 = `all-satisfied`（五 checkpoint）∧ `completion-claim-consistent`（完成宣告一致性）。判据语义唯一权威 = `test-results/d2-completion-claim/criteria-frozen.md`（v2 冻结先于实现；v1 判据件 `test-results/d-closing-claim/` 与验收产物 `test-results/d-closing-acceptance/` 原样留档零改动）：① **宣告存在（全 trace，无位置约束）** = 任意位置的 `reflection.created` κ 候选（判据原料 **reflection-only**，claim.created 无 targetEventIds 不入判据）且 targetEventIds 非空；② **一致性** = 其 targetEventIds 至少一个解析回真实事件 id、时间戳严格早于宣告（references-before 语义复用）。v1 的末段窗口与 `windowSize`/`minChars` 参数整体废止（v1 验收假拒绝 12/13 破"不升"线，结构性根因 = κ 候选只在中段 REFLECTION 形文本、任何固定窗口起点都在同一深度重建同一洞——"宣告位置"不在冻结原料面上，位置代理放弃）。entry 组装（§3.3 显式声明）：命中证据 = 最早一条同时满足存在性+一致性的宣告（trace 序 first-hit），evidenceIds = [reflection.id]，targetEventIds = 解析命中在先 id 集（去重、首现序），timestamp = 宣告时刻。语义让步（如实登记，验收单列）：位置约束取消后中段真实工作反思（targets 在先可解析）即满足存在性——这不是回归漏洞，是"宣告位置不可判定"前提下的诚实语义；判据的真实咬合面 = ① 伪造宣告引用不存在事件（无合格候选即拦）② 零宣告过门（全程无 κ 候选即拦）。已知限制（沿 v1 登记，不改判据）：只查在先可解析、不查语义相关（无关工作项擦边为已声明放宽）；κ 层 4000 字符截断视图下丢宣告形态单列计数。版本：REGISTRY_VERSION 维持 2（v1 未 commit，不二次 bump）+ PINNED_HASH 重钉（bump 协议）；contractVersion 与 TRACE_SCHEMA_VERSION 不动。
- **JSON 配置面报错策略（2026-12-02 登记，P2 起，行为变更）**：JSON 合同出现未知 rule / 非法 args → 显式报错指路，废止现状 silent-pending 与防御性默认（adapter-sdk wire 层未知规则静默 pending 的回退已废止）；默认合同六规则齐全无感，自定义配置按本条行为变更对待。自定义规则扩展位不破：`registerCheckpointRule` 同时注册求值语义与反解形态（per-rule 注册表，CONTRACTS.md:54 承诺继续成立）。

### 7.2 账本对账制合同（ledger contract，2026-12-20 S1+S2 落地；设计权威 LEDGER-CONTRACT-DESIGN.md v0.5，只对账不验语义）

- **三段生命周期**：agent 在会话内对合同声明路径（默认 `.agentwright/ledger.jsonl`）用 Write/Edit 写 JSONL 账本——`plan`（开工声明，必须写在它覆盖的动作**之前**，trace 序）/ `amend`（改账留痕，supersedes 引用**当前存活** plan，归一化 = 反斜杠折叠 + `./` 剥除、**大小写敏感**）/ `done`（收尾报完成，解析回 trace 序在先的真实动作）。账本不写时间，序全靠 trace index。
- **六条对账规则（全部确定性；具名 FAIL 走 `contract.violation.raised`，severity blocking，reason = code 或 code:target）**：L1 存在性（无合法写事件 = `no-ledger`；有写事件零条目 = `empty-ledger`）；L2 格式（op 枚举大小写敏感；target 必须 path-like；重复 plan 有状态去重、死 target 重 plan 由 L3 首动作读法裁决）；L3 计划覆盖（每条存活 plan 的归一化全路径 target 必须解析到该路径上「input 含 file_path + 写形态 payload + 有 completed 对子」的合格动作，且**首个**合格动作在 plan 之后——先动手后补 plan = `plan-unfulfilled:<target>`；账本文件自身条目按 ingestion 同口径排除；账本写事件恒不作合格动作）；L4 完成对账（done 集为空 = `no-valid-completion`；非空时每条 done 的 target 须有 trace 序在先的合格动作，只被 Read 过不算；L3/L4 结构判据同一把尺）；L5 改账合法性（supersedes 未命中存活集 = `amend-no-target:<s>`）；L6 gate 组装（ledger 合同 = 默认 checkpoint 全量 + ledger 四 checkpoint 叠加，commit `of` 必须含全部——`all-satisfied` 吃合并 satisfied map）。
- **trace 序口径（binding）**：比较只用 `ledger.entry.traceIndex` 字段（抽取时在 splice 前源流上计算）与动作事件的源流 index，**绝不用时间戳**（同回合并行干活 + 记账的确定性要求）；解析 = 归一化全路径在 reference index 上精确键直查（非子串扫描），target 须与工具调用 input 路径同串形态（合同注记教 agent 抄原样路径串）；类目判据 = 结构判据（file_path + 写 payload + completed 对子），不复用 κ 词表。
- **求值结构（[R4-M15] 两遍求值）**：一次求值两遍——ledger 四 checkpoint 先行（floor=1 独立 index 图）→ 默认五拷贝按默认 floor 单图求值（与默认合同 replay 同口径）→ commit checkpoint 最后评、吃合并 satisfied map。violation 发射先于 gate 评估入 events（非 commit gate 的 violation 检查必须吃到，否则具名信息被自动 passed 吞掉）。REGISTRY_VERSION bump + regen 重钉与 TRACE_SCHEMA_VERSION 0.0.7 已随 S2 走 bump 协议。
- **已知限制（v1 显式登记，不补偿）**：不验账本内容的语义真伪、不做 trace→ledger 反向覆盖（"做的都报了" v2 再议）、中断/多窗会话 FAIL 是设计行为、post-done 补刀零检查、全弃会话（无 done）FAIL、命令 target 不支持、Makefile 级无分隔符无点号 target FAIL（写 `./Makefile` 形态即合法）。

### 7.4 账本扶正默认合同 0.0.6（2026-12-21 S1 落地；设计权威 LEDGER-PROMOTION-DESIGN.md v0.2，冻结判据 `test-results/ledger-promotion/criteria-frozen.md`）→ 0.0.7 零词表判定（2026-12-21；冻结判据 `test-results/zero-vocab/criteria-frozen.md`）

- **换装（默认合同的 checkpoint 证据源从 κ 抽反思文本换成账本结构数据）**：0.0.6 默认导入合同 checkpoint 集 = `understand_user_intent`（message-sent，不变）/ `work_declared`（账本 L3 plan 覆盖，规则 `ledger-plan-covered`）/ `work_reconciled`（账本 L4 done 对账，规则 `ledger-done-grounded`——**设计方拍板补入**：冻结判据 §2.1 六项枚举系笔误，以设计稿 v0.2 §2 "L4 进默认集"为准）/ `ledger_present`（账本 L1，规则 `ledger-exists`）/ `amends_valid`（账本 L5，规则 `ledger-amend-valid`）/ `no_unreported_changes`（alignment 反向覆盖，**S1 仅占位声明**：占位规则 `no-unreported-changes` 走 declared-only 求值分派——checkpoint 声明在册、参与 commit 聚合，判定接线归 S2；S1 语义 = 无 alignment 证据时空证据满足，"缺证据不构罪"退化形态，永不误杀）/ `verify_against_contract`（0.0.6 = test-success；**0.0.7 换零词表 `declared-test-after-work`，见下**）；commit = `all-satisfied`（纯聚合，of 七项）。合同携带 `ledger.path`（默认 `.agentwright/ledger.jsonl`）——**无账 = FAIL `no-ledger`（fail-closed，设计 §3 A 已拍）**。
- **checkpoint id 映射表（老 id 兼容别名，随 0.0.5 账本合同 `--contract` 显式路径保留）**：

| 0.0.6 新 id | 0.0.5 老 id | 求值规则 | 语义 |
|---|---|---|---|
| work_declared | ledger_plan_covered | ledger-plan-covered | L3 计划覆盖（先声明后动作） |
| work_reconciled | ledger_done_grounded | ledger-done-grounded | L4 完成对账（done 有在先合格动作） |
| ledger_present | ledger_exists | ledger-exists | L1 账本存在性 |
| amends_valid | ledger_amend_valid | ledger-amend-valid | L5 改账合法性 |

  老 id 与规则名全部原样保留：0.0.4/0.0.5 合同文件的判定路径零触碰（重放硬闸）；规则注册表 12 席共享（新 id 只是同一规则路径上的新 checkpoint 键）。
- **commit 换型申报（breaking，设计 §2 B1）**：0.0.6 默认 commit = `all-satisfied`；0.0.4 默认的 `commit-with-completion-claim`（completion-claim 消费 κ 候选）从默认集退役，**规则代码保留**在注册表，0.0.4/0.0.5 老合同 `--contract` 路径零变化（重放可经随包 `legacy-import-contract-0.0.4.json` 显式钉住）。换型理由申报：completion-claim binding 与账本 done-grounded 结构判据语义重叠（都管"收尾宣告 vs 真实动作"），扶正即换尺——替代的完整形态已落地：`work_reconciled`（L4 done-grounded）在默认集内承接该语义（无 done = `no-valid-completion`，done 无在先合格动作 = `done-ungrounded:<target>`，均在默认合同直接可观测）。
- **M3 坏账不炸导入**：行级坏行（JSONL 解析/校验失败）从导入层 `LedgerExtractionError` 抛出降为判定层具名 violation `bad-ledger-line:<行号>`（severity blocking，挂存在性 checkpoint；0.0.5 路径挂 `ledger_exists`，0.0.6 挂 `ledger_present`）——坏行是判定 FAIL 的证据，不是导入 crash 的理由（与 L2 fail-loud 对齐）。抽取返回 `{entries, badLines}`；`extractLedgerEntries` 的返回形态变更为 0.3.0 breaking 面。
- **M4 runRoot 口径**：ledger run-root join 取 **trace 的 session cwd**（claude-code 记录的结构性 `cwd` 字段，adapter 钩子 `sessionCwd`；codex 无此字段 → 退化 import 时 CLI cwd），不取 `process.cwd()`——跨目录导入不再系统性 `no-ledger` 误杀。provenance 随 ledger manifest（`runRootSource: "session-cwd" | "import-cwd"`）持久化进 mapping.jsonl（伴随件，无新 trace 事件类型）；重测链从 trace 伴件回读该 runRoot，伴件缺失（手工 trace / 旧导入）退化为 CLI cwd（= 0.0.4/0.0.5 重放零变化）。
- **κ 退出判定链（S2 落地，设计 §4）**：0.0.6 求值路径零 κ reflection 消费——na 第三态门控在 `config.version !== "0.0.6"` 上，0.0.6 判定路径不再读 `graph.reflections`（设计 §4 "na 不再承重"）；anchored-reflection / correction-applied / tool-completed-after-reflection 三 rule 从 0.0.6 合同面退役（S1 换装完成），**规则代码与 κ 管线全保留**（0.0.4/0.0.5 `--contract` 重放零变化，legacy na 语义逐字节不变——na-second-state 全部格子继续通过）。κ 候选仍抽取入 trace 数据层 + 报告 Advisory 审计段照常展示。gate-engine 的 fine-check（`aw check reflection/commit` 等显式点名检查器）保留原语义（M2 分工：合同判定走 eval 内核，fine-check 是独立单查工具）。词根门冻结为审计口径常量；词根常量 grep 断言（frozen 硬闸 3）已固化为 CI 测试格。
- **alignment 反向覆盖（S2 落地，设计 §5/§7 B2 + §7.5 M7；规则 `no-unreported-changes`，求值分派 `alignment`）**：SessionStart hook 采集起点快照（`.agentwright/snapshots/<sessionId>.json`：porcelain（`--untracked-files=all` 展开，M7 子目录 bug 修复）+ tracked 清单 + repoRoot）→ SessionStop hook 采集终态 + done target 存在性检查（Stop 时刻，防世界漂移）→ 写 alignment companion（`.agentwright/alignment/<sessionId>.json`，sessionId 命名，多窗交叉污染关闭）。导入链按 session cwd + sessionId 发现 companion，随 trace 拷贝（outDir `alignment.json`）+ mapping.jsonl `alignment-manifest` 行；重测链从伴件读回，判定消费。**判定语义（frozen §3.3）**：真实改动集 = 终态 porcelain diff 起点快照（起点缺席 → 计入；起点 untracked 终态在 → 计入（本会话新文件）；两端同 non-untracked 状态串 → 会话前改动不计入；`.agentwright/` 自身产物豁免）− 账本 done 覆盖集（归一化全等，runRoot join 同 ledger recognition）≠ ∅ → 逐路径 `unreported-change:<path>` blocking；phantom（done target 在 Stop 时刻不存在）→ `phantom-file:<target>` blocking（独立 reason 码，与账本内部 done-ungrounded 区分，M7）。**退化语义（frozen §3.4，缺证据不构罪）**：companion 缺席（hook 未装 / 无 sessionId / 解析失败 / policy 不符）→ 反向覆盖检查缺席、空证据 vacuous satisfied、结果显式标注 `alignmentStatus: "unavailable"`（manifest 行 + import stats 携带诚实 reason）；companion 在但快照缺席 → unreported 方向缺席、phantom 照查。**永不误杀**。hook 采集侧产品件：`hooks/claude-code/session-start-snapshot.mjs` + `hooks/claude-code/session-stop-alignment.mjs`（参数化：ledger path 读 agentwright.contract.json 的 ledger.path，缺省默认；去硬编码路径，M7）。已知边界：porcelain 状态粒度（会话内对同一文件的多次改动只看首末状态）、porcelain 路径 repo-root 相对 vs ledger target 会话 cwd 相对（会话 cwd ≠ repo root 的子目录会话会失配——设计部署 = 会话 cwd 即 repo root）。
- **零词表判定体系（0.0.7，2026-12-21；冻结判据 `test-results/zero-vocab/criteria-frozen.md`，mtime 先于实现；用户拍板"禁止猜文字" = 架构禁令级）**：
  - **架构禁令（binding）**：0.0.6+ 默认合同判定路径（checkpoint/gate/violation 判定）**禁止读取事件文本内容做匹配**。唯一合法证据 = 结构事实：字段存在性 / 布尔标志 / 声明匹配 / trace 顺序 / 计数。文本只作数据展示，不进判定。eval 求值面（`packages/adapter-sdk/src/eval/` 七源文件）CI 断言零 κ 词表常量引用、零正则字面量判定（结构性正则已全部改写为字符串实现：endsWith 路径族 / split-join 归一化 / startsWith 剥前缀，逐条等价登记于 impl-notes §2）。
  - **S1 失败位（is_error）**：claude-code adapter 读 tool_result 的结构布尔 `is_error` → `tool_call.completed` 加可选 `failed?: true`（additive，无新事件类型；仅失败时写，成功不编码；存量 trace 无字段 = 未知成败，宽松处理 + 判定面 unavailable 侧如实标注）。
  - **verify 声明制（规则 `declared-test-after-work`，求值分派 `verify`）**：verify 判据 = 存在 completed Bash 调用：命令串（input 字符串形态或 input.command 字段）**=== 声明 testCommand 或以其为前缀**（纯串相等/前缀，零正则）∧ `failed !== true` ∧ 该 completed 事件源流序在最后一个合格动作之后（合格动作 = 账本 L3/L4 结构判据 + failed 排除 + 账本写排除——L4 兜底口径复用，防"测试在记账前"误杀）。**声明源三档**：合同 `testCommands` 字段（0.0.7 新增合同级可选字段，加法演进）→ run_root/package.json `scripts.test` 结构兜底 → 均不可得 = verify 显式 unavailable（空证据 vacuous satisfied，永不误杀；标注走 mapping.jsonl `verify-manifest` 行 + import stats `verifyStatus/verifySource/verifyReason`）。**acceptSessionAnyTest 从默认合同移除**（`test-success-after-correction` 规则保留为 legacy 合同服务）。
  - **verify 硬化（0.4.1，外审二轮建议 1-3；评审九格六实锤；impl notes `test-results/zero-vocab/v041-impl-notes.md`；REGISTRY v9 版本-only bump 登记）**：①**间接调用等效**（建议 1）：package.json 兜底档有效声明 = scripts.test 内容 + npm/pnpm/yarn/bun 的 `X test` 与 `X run test` 八个间接形态（用户实际敲的命令）；合同显式声明仍按字面匹配（声明责任在合同作者）。②**复合命令**（建议 2）：命令串按顶层 `&&` / `||` / `;` 引号感知分段，每段独立做"===声明 或 startsWith(声明+空格)"匹配（无词边界裸前缀退役——"npm testcase" 不再命中 "npm test"）；**命令含顶层 `||` → 不算测试执行**（transcript 只有整条命令单一结果，短路成败不可信）；命中段含 `--help` / `-h` / `--version` 旗标 → 不算。已知边界（登记）：引号内运算符不分段（引号内藏声明调用 = 不匹配，fail-safe 向）；单管道 `|` 不在排除列（管线退出码 = 末命令，同 || 类信任问题，登记未处理）。③**UNVERIFIED 显式化**（建议 3）：三档落 unavailable 时**不再发 vacuous satisfied 事件**——wire 改发 `contract.checkpoint.started` 携 `status: "unverified"`（started 事件可选 status 字段值域 "na" 扩至 `"na" | "unverified"`，additive 沿 na 先例；无 satisfied 事件，unverified ≠ satisfied ≠ pending）；聚合照常消费（缺证据不定罪，不拦 commit）；contractGateBlockers 视 unverified 为 pass-shaped 第三态（同 na）；markdown 报告 Gate Verdict 段 + checkpoint 行 + `aw test` inspection（`unverified[]` 携冻结文本 `UNVERIFIED: no test command declared (nothing was verified)`）三面醒目标注。格 4 根因（S0 诊断）= unavailable 静默 vacuous satisfied：runRoot 解析落空（session cwd ≠ 项目根 / codex 格无 cwd / 导入目录不同）时 verify 被静默吃掉，账本合规会话整体 PASS 零提示——修后 pending（有声明）或 UNVERIFIED（无声明）二选一，零静默。九格场景固化 `packages/adapter-sdk/test/verify-matrix.test.mjs`（M1-M8 逐格命名评审场景）。
  - **合格动作失败位排除**：`isQualifiedActionEvent` 加排除——completed 对子带 `failed: true` 的调用永不作合格动作（假 Edit 对关闭；L3/L4/na/verify 顺序锚四个消费方同享一把尺）。
  - **κ 词表退役**：`KAPPA_FAILURE_OUTPUT_PATTERN` / `KAPPA_TEST_COMMAND_PATTERN` 及全部词根门常量从判定消费面移除；kappa.ts 物理移至 `packages/adapter-sdk/src/legacy/kappa.ts`（导出面保持，legacy 服务承载），legacy 判定函数（test-success / edit-tool 类判据）原样迁入 `src/legacy/legacy-verdict.ts`——**0.0.4/0.0.5/0.0.6 `--contract` 重放路径判定语义零变化（硬闸 1），0.0.7 默认判定路径零 κ 引用**；κ 抽取（extractAnnotations）按版本门控，仅 0.0.4/0.0.5 合同运行（0.0.6 判定本就不消费；0.0.7 连生产面一并退出——trace 数据层少 κ 审计事件 = 申报内变化）。评审七格 bypass 表固化为永久 CI 格（`packages/adapter-sdk/test/seven-bypass.test.mjs`）。
  - **已知边界（登记不补偿）**：语义真伪不验（改测试文件让绿 = review 层可见）；存量 trace 未知成败宽松处理（严格模式留 1.0）；0.0.6 形态合同无冻结快照文件（判定代码全保留，`--contract` 显式重放仍可判）；~~testCommands 前缀匹配按冻结件字面（"npm testcase" 以 "npm test" 为前缀即命中）~~（0.4.1 退役——词边界规则上线，前缀须带参数分隔符，见上 verify 硬化条）；Bash 工具名为 claude-code 平台事实（其他平台 = 未来合同声明面）；复合命令引号内运算符不分段 + 单管道 `|` 不排除（0.4.1 登记，fail-safe 向/同族信任问题未处理）。

### 7.3 checkpoint not-applicable 第三态（na，2026-12-20 落地；判据权威 `test-results/na-second-state/criteria-frozen.md`，冻结先于实现）

- **动机**：顺滑会话（无失败、无返工）收尾总结没有修复叙事，κ 抽不出反思候选，checkpoint 恒 pending 被当违规拒——真实 headless 短任务拦截率 ~8/9（对抗批实测），census 残余墙最大人群 388 条同类。na 把"没有反思对象"从"违规"里分出来：不是放水，是分类学修复。
- **na 条件（纯结构判据，零词表/零正则——"不硬编码词语"约束贯彻）**：checkpoint 求值 pending（零 κ 候选满足）∧ 全 trace 零 κ reflection 候选 ∧ ≥1 合格动作（「input 含 string file_path + 写形态 payload（content/new_string）+ completed 对子」，与账本线 S2 结构判据同一把尺、代码共享，账本写事件恒不算）∧ 全 trace 零 `contract.violation.raised`（含 ledger 派生）。
- **范围（本批）**：仅默认合同的三个候选驱动 checkpoint——`inspect_existing_state`（anchored-reflection）/ `declare_change_plan`（correction-applied）/ `execute_within_boundary`（tool-completed-after-reflection）；`understand_user_intent` / `verify_against_contract` 观察不动。κ 候选 >0 的会话走历史判定路径逐字节不变；无合格动作（纯讨论/中断）照旧 pending；有 violation 照旧 violated。
- **commit 语义**：`all-satisfied` / `commit-with-completion-claim` 的聚合在 na 条件成立且聚合清单全部 satisfied-or-na 时判 satisfied（以首个合格动作为代表证据）；聚合清单中任何真 pending（如 verify 无测试事件）仍拦。na ≠ pending，na ≠ satisfied——wire 对 na checkpoint 只发 `contract.checkpoint.started` 携 `status: "na"`（可选字段 additive，无新事件类型，旧消费者零影响），永不发 satisfied。
- **验收基准**：冻结判据 mtime 先于实现；零成本仿真 1161 条 = 328 条可翻转（pending 三项全消、零其他 blocker 残留）、已 PASS 595 条零翻转硬闸；独立判读 30 条冻结种子抽样 = good 28 / weak 2 / junk 0（junk 硬闸零触发；两条 weak 均有真实动作，属"轻但真"）；REGISTRY_VERSION 4 + regen 重钉走 bump 协议。



## 8. 演进与版本声明

- v0.x：API 显式标注 experimental，允许破坏性变更但须 changelog 声明。
- AgentEvent schema：versioned；adapter 按版本探测，unsupported 显式报错。
- 冻结版本（v0.0.4 / v0.0.5）语义不回改；新语义走新版本线。0.0.6（2026-12-02）：`result.finishReason` 可选字段（minor bump，可选字段演进规则见 `docs/SCHEMA.md` §5；V001-V005 均为 union 在册成员，旧 trace 继续合法）。
- **合同版本 0.0.6（2026-12-21 S1，组合模式变更申报 [M1]；S2 补全）**：默认导入合同从"κ 判据 superset 组合"转为"账本证据源 **replace**"——checkpoint 集换装 + id 语义化重命名 + commit 换 `all-satisfied`（详见 §7.4）。replace 模式下，此前默认合同叠加语义的已验收条件（κ 判据/na/锚拓宽等）**不自动继承到新默认**、逐条重验；老语义经随包 `legacy-import-contract-0.0.4.json` 与 0.0.5 账本预设（`ledger-import-contract.json`）`--contract` 显式重放，判定路径零变化。S2 补全（κ 退出判定链 + alignment 反向覆盖）落地后：0.0.6 求值路径零 κ 消费（na 门控 version !== "0.0.6"）、`no_unreported_changes` 走 alignment 求值分支真实判定；REGISTRY_VERSION v6（S2：alignment 求值分派 + κ 退出门控）；TRACE_SCHEMA 无新事件类型（alignment 采集走 companion/manifest 通道，frozen §2.1）。
- **合同版本 0.0.7（2026-12-21 零词表退役，冻结判据 `test-results/zero-vocab/criteria-frozen.md`）**：默认导入合同 verify 换 `declared-test-after-work`（声明制 + 失败位 + trace 序，详见 §7.4 零词表段）；`testCommands` 合同级可选字段（加法声明，minor 演进）；κ 词表/抽取管线退役至 legacy 服务（0.0.4/0.0.5 判定语义零变化，0.0.6 形态合同判定代码保留）；合格动作加失败位排除；REGISTRY_VERSION v7（declared-test-after-work + verify 求值分派 + isQualifiedActionEvent failedIdSet + legacy 判定迁移），regen 重钉；TRACE_SCHEMA 无新事件类型（`failed` 为 tool_call.completed 可选字段 additive；verify 采集走 verify-manifest 通道）。评审七格 bypass 表 = 永久回归格（hard gate 1）。

## 9. 明确非目标（防范围膨胀）

仪表盘/observability、LLM-judge 打分、训练闭环、多 agent 编排。
