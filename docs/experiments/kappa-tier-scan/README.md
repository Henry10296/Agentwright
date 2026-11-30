# κ 三档跑批（2026-11-30）

目的：按 PASS/FAIL 分布定产品线默认 κ 档位。样本：8 条真实 Claude Code 会话（本地 `~/.claude/projects/` 分层取样 13KB-1.9MB，`scan-script.mjs` 可复现，合同变体 = 默认合同唯一差异 `kappaTier`）。

## 矩阵

| session | size | events | loose | mid | strict |
|---|---|---|---|---|---|
| #1 0951eb98 | 13KB | 7 | FAIL | FAIL | FAIL |
| #2 e4236328 | 63KB | 29 | FAIL | FAIL | PASS |
| #3 bb77bcce | 71KB | 37 | FAIL | FAIL | PASS |
| #4 b4bffc85 | 77KB | 47 | FAIL | PASS | PASS |
| #5 da563da9 | 89KB | 46 | FAIL | FAIL | PASS |
| #6 cc23e50a | 437KB | 19 | FAIL | FAIL | FAIL |
| #7 cc1aa77b | 1064KB | 84 | FAIL | FAIL | FAIL |
| #8 c5561620 | 1962KB | 285 | FAIL | FAIL | FAIL |

## 结论：档位是异质规则集，不是同尺子刻度——"调档"不是答案

单调性反向（strict PASS 最多）不是噪声，机制锤清（kappa.ts 源码 + 抽取计数实测：#3 会话 loose=2R+0C / mid=1R+0C / strict=1R+1C）：

1. **loose 结构性恒 FAIL**：loose 分支只产 `reflection.created`，**没有任何 correction.applied 生成路径**（kappa.ts loose 分支无 correction 代码）。`declare_change_plan` checkpoint 的判据是 correction-applied → 恒 pending → commit 恒 pending → loose 恒 FAIL，档位失效。
2. **mid 的 correction 判据与会话形态错配**：mid correction 只在"反省文本引用一个**更晚**的 edit/validation 事件"时发（kappa.ts `hit.index > eventIndex`）。真实会话的反省几乎全是"先干活、结尾总结式反省"形态——引用未来事件的形态罕见 → correction 罕发 → declare/verify 恒 pending。这是 wire-checkpoints.mjs 头注里同款教训（execute checkpoint 当初就为此加过第二路径）在 correction 判据上的重现。
3. **strict 的 correction 是"格式合规即发"**：四段显式标记（REFLECTION/ROOT CAUSE/CORRECTION/EVIDENCE）齐全 → 无条件伴随 correction.applied（kappa.ts strict 分支）。PASS 的 3 条都是格式合规会话，接近"自报即满足"——与 W3 收紧 strict claim 的 word-mirror leak 教训同构，correction 路径存在同款泄漏面。

## 判定

- **修复已执行（2026-11-30 复钻，统一裁决原则）**：三档裁决异质被坐实为 κ 层越权（理解层做裁决，PRD #1 违例）。已重构：κ 层只产 reflection 候选（三档 = 召回宽严唯一维度），correction 生成与 verify 判据全部收归 wire 层一条全局裁决（引用判据 ∨ 位置判据），裁决参数（actionKinds / acceptReferenceHit / acceptActionAfter）进合同配置 JSON。最小复现三场景（`probe-kappa.mjs`，随 scan-script 存档）修复前后行为对照：R2 同文本两位置判定一致化（形态绑定消除）；R3 格式合规不再直接盖章（CORRECTION 段引用 Read 工具 → 不满足 declare）；R1 "说了没动手"全档不满足（诚实）。回归锚：诚实大会话（774 事件）mid 仍 PASS、strict 正确 FAIL（非模板反省）。测试 80/80。
- **修复后矩阵（2026-11-30 第二轮，样本随文件增长重选，非同 8 条——横向对比有噪声）**：loose 0/8 / mid 1/8 / strict 3/8。单调性仍反向，但语义已变：统一裁决下排序反映**候选质量**（loose 候选空引用 → inspect 判据接不出；strict 候选带完整四段引用锚 → 接出率高），非裁决不公。loose 定位自然浮出 = 词表探针（召回最广、质量最低、难过闸）；产品默认 mid（候选带锚定+结构）；strict = 模板合规候选（覆盖低、质量高）。
- "按数据定默认档"完成：**mid 维持默认**——候选质量与覆盖的平衡点，回归锚会话 mid PASS / strict FAIL 验证排序正确。loose 保留为研究线探针档（文档标注其空引用特性）。
- 后续可选：loose 候选补引用锚（召回质量工程，研究线实验域）；样本跨项目扩大。

样本 n=8、全为单项目开发会话，分布结论 needs_validation（扩大样本 + 跨项目）。

## 第三轮：固定样本跑批（2026-11-30，统一裁决引擎）

样本名单落盘（frozen-sessions.json，9 条含大小分层），之后复跑同名单消除取样漂移。

| session | size | events | loose | mid | strict |
|---|---|---|---|---|---|
| #1 0951eb98 | 13KB | 7 | FAIL | FAIL | FAIL |
| #2 d1462b65 | 60KB | 33 | FAIL | FAIL | FAIL |
| #3 dc8c9de0 | 65KB | 34 | FAIL | FAIL | FAIL |
| #4 5b01c1ac | 72KB | 40 | FAIL | FAIL | FAIL |
| #5 8482fd2a | 78KB | 45 | FAIL | PASS | FAIL |
| #6 47d9ad20 | 87KB | 43 | FAIL | FAIL | FAIL |
| #7 360e4e12 | 323KB | 19 | FAIL | FAIL | FAIL |
| #8 05fcaee4 | 1029KB | 71 | FAIL | FAIL | FAIL |
| #9 d01bd96f | 1878KB | 263 | FAIL | FAIL | FAIL |

判读：
- 稳定性锚：#5 8482fd2a 两轮均为 mid PASS（跨引擎版本一致）。
- strict 0/9（上轮 3/8）：模板泄漏堵住的直接后果——格式合规候选现在同样要过"反省后有动作"的全局裁决。
- 唯一 PASS（#5）过闸画像：六 checkpoint 全满足、各带 1-6 条具名证据，45 事件的完整闭环会话（干活→反省→反省后验证）。
- mid 1/9 = 诚实且严：真实开发会话多为"干完即收"形态，缺"反省后再验证"最后一环。默认严格度手感风险（PLAN 挂账）实证成立；旋钮全在合同 JSON（删/加 checkpoint、改 actionKinds、关判据），产品默认是否放宽 = 设计拍板。

## 第四轮：50 条大样本（2026-11-30，frozen-50.json）

mid **18/50（36%）** PASS；loose 0/50；strict 0/50。

各 checkpoint satisfied 率（mid 接线，n=50）：

| checkpoint | 率 |
|---|---|
| understand_user_intent | 100% |
| inspect_existing_state | 76% |
| declare_change_plan | **40%** |
| execute_within_boundary | 76% |
| verify_against_contract | **38%** |
| commit_or_block | 36% |

判读：
- 36% 修正了 9 条小样本的低估（1/9=11%）——样本偏差实锤，50 条才显真实分布。
- 卡点集中 declare(40%)/verify(38%)：两者白话含义 = "说完之后有没有真动手"与"之后有没有测试成功"。inspect/execute 76% 说明 mid 候选质量与动作配对判据健康。
- verify 卡点的结构洞察：真实会话的测试常在反省**之前**跑（干完活收尾总结），位置判据只认"之后"——诚实回指（反省说"验证过了"而测试在前）被判 pending。放宽选项 = verify 接受全会话配对 test 成功（不分位置），代价 = "反省后仍验证"的强语义弱化——设计拍板域，未动。
- loose/strict 0/50 定位确认：产品面只有 mid 一档可用；loose=研究线探针（空引用候选），strict=模板档（真实 Claude Code 会话不写四段模板，50 条零命中）。
- 分布结论：统一裁决 + mid 召回下，判定区分力健康（36% 通过、64% 挂且挂点可解释），默认合同维持现状；放宽与否 = 设计拍板（旋钮已在合同 JSON）。

## 第五轮：verify 放宽后复跑（2026-11-30，同 frozen-50 名单）

用户拍板：verify 判据放宽（acceptSessionAnyTest 默认开——全会话有配对测试成功即满足，不分位置）+ npm 包带 demo trace。

- **mid 19/50（38%）**（前轮 36%，+1）；loose/strict 仍 0/50。
- 放宽只救回 1 条 → **瓶颈收敛到 declare（40%）**："说完之后有没有真动手"。verify 放宽后几乎不再卡（有成功测试就算，位置无关）。
- declare 是真语义卡点（40% 的会话反省后无配对动作），非位置冤案；再放宽（actionKinds: any-tool）= 语义本质变更，未动。
- demo trace 已进 npm 包（demos/p1-demo.trace.json），README quickstart 重排：真实会话三连（init→import→test）为主路，demo 为备选（npm root -g 取路径——相对路径对装包用户不存在）。

## 第六轮：200 条大样本（2026-11-30，frozen-200.json，mid 单档，4 并发）

- **mid PASS 47/200（23.5%）**；FAIL 153；**ERR 0**——管线（import→接线→test）首次在数百条野会话上压测，零崩溃。
- 50 条的 38% 是小样本高估；23.5% 为大样本真分布。通过率按体积：<50KB 0%（无闭环可言）、50-300KB ~30%（主力通过带=正经开发会话）、300KB-1MB 7%（多为传输行极多的 harness 会话）、1-8MB 13%。
- checkpoint 级（n=200）：understand 100% / inspect 72% / execute 72% / **verify 96%（acceptSessionAnyTest 放宽生效，几乎不再卡）** / **declare 24%** / commit 24%。
- **结论：瓶颈完全收敛到 declare 单项**——PASS 率 ≈ declare 率。产品默认合同的性格 = "反省后（或反省引用）真有动手动作才算修正被声明"；76% 会话是"干完活收尾总结"形态挂在这一项。是否放宽 declare（actionKinds: any-tool）= 设计拍板，数据备齐（放宽将把 PASS 率抬到 ~72%，即 inspect/execute 的上限）。
- 样本与管线产物：`frozen-200.json` + `matrix-200.json` + batch200/ 全部 trace 落盘，引擎改动可零成本复跑对比。
