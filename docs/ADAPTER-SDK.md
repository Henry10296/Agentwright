# Adapter SDK（@agentwright/adapter-sdk）

> 文档类型：指南（复用流程）。规范来源：`docs/SPEC.md` §3（adapter 契约六条纪律）。
> 状态：🚧 experimental（v0.x API 允许破坏性变更，见 CHANGELOG）。

## 这是什么

一个平台的会话记录要过 AgentWright 的确定性门禁，先要变成 canonical AgentTrace。转换器（adapter）里最容易出事的地方不是"字段映射写错"，而是**诚实纪律被静默绕过**：inferred 冒充 provided、未知记录被静默丢弃、格式漂移后导入出一条"看起来诚实的空 trace"、缺合同声明导致 vacuous PASS。

Adapter SDK 把这些纪律做成**框架属性而不是开发者美德**：三态字段、双层存储、双 checksum 分算、fail-loud 守卫、unknown preservation、非空洞合同声明、κ 证据接线，全部由 runner 强制。你只写映射差异（`detect` + `mapRecord` 两个钩子），想绕都绕不开。claude-code 与 codex 两个官方 adapter 就构建在它之上（迁移后导入产物与迁移前逐字段等价）。

## 安装

```bash
pnpm add @agentwright/adapter-sdk
```

包内含：`PlatformAdapter` 接口、纪律 runner（`runAdapterImport`）、registry（签名探测 + CLI `--adapter` 校验共用）、契约测试套件（`runAdapterContractChecks`）、默认导入合同与 κ/wire 管线。

## 最小 adapter（~60 行）

```ts
import {
  runAdapterImport,
  truncate,
  type AdapterImportOptions,
  type MapRecordContext,
  type PlatformAdapter,
} from "@agentwright/adapter-sdk";
import { createEventId } from "@agentwright/core";

export function createMyAgentAdapter(): PlatformAdapter {
  const pendingTools = new Map<string, string>(); // call_id -> tool，跨记录配对状态
  return {
    name: "my-agent",
    // 三个 synthetic mapping 行的溯源键（保持与你平台行的键序一致）
    syntheticProvenance: { sourceKind: null },

    // 签名探测：registry 用第一行记录判断平台；探测不出会显式报错，禁 silent 误读
    detect(ctx) {
      const parsed = ctx.parsedFirstLine;
      return parsed !== null && typeof parsed === "object" && "kind" in parsed;
    },

    // 默认任务标签（run.started 用）；没有真实用户文本就返回 null
    firstTaskLabel(records) {
      for (const rec of records as Array<Record<string, unknown>>) {
        if (rec.kind === "user" && typeof rec.text === "string" && rec.text.trim()) {
          return truncate(rec.text.trim(), 200);
        }
      }
      return null;
    },

    // 每条原始记录调一次；只能通过 ctx 三钩子写事件/溯源/清单
    mapRecord(rec: unknown, ctx: MapRecordContext) {
      const record = rec as Record<string, unknown>;
      const kind = String(record.kind ?? "<none>");
      const ts = typeof record.timestamp === "string" && !Number.isNaN(Date.parse(record.timestamp))
        ? Date.parse(record.timestamp)
        : Date.now();
      const provenance = { sourceKind: kind };

      if (kind === "user" || kind === "assistant") {
        const text = truncate(String(record.text ?? ""), ctx.maxContentChars);
        if (!text.trim()) { ctx.skip(`${kind}.empty`); return; }
        ctx.stats.messages += 1;
        ctx.emit({
          type: "message.sent",
          id: createEventId(),
          runId: ctx.runId,
          messageId: `ma-msg-${ctx.lineNumber}`,
          role: kind === "user" ? "user" : "assistant",
          content: text,
          timestamp: ts
        }, provenance);
        return;
      }

      if (kind === "tool_call") {
        const toolCallId = String(record.id ?? `tool-${ctx.lineNumber}`);
        const tool = String(record.tool ?? "<unknown>");
        pendingTools.set(toolCallId, tool);
        ctx.stats.toolCallsRequested += 1;
        ctx.emit({
          type: "tool_call.requested",
          id: createEventId(),
          runId: ctx.runId,
          toolCallId,
          tool,
          input: record.input ?? null,
          timestamp: ts
        }, provenance);
        return;
      }

      if (kind === "tool_result") {
        const toolCallId = String(record.id ?? "");
        const pending = toolCallId ? pendingTools.get(toolCallId) : undefined;
        const output = truncate(String(record.output ?? ""), ctx.maxContentChars);
        if (pending) {
          ctx.stats.toolCallsCompleted += 1;
          ctx.emit({
            type: "tool_call.completed",
            id: createEventId(),
            runId: ctx.runId,
            toolCallId,
            tool: pending,
            output,
            timestamp: ts
          }, provenance);
        } else {
          // 未配对结果：保留为观察事件，溯源不丢（禁静默丢弃）
          ctx.emit({
            type: "observation.received",
            id: createEventId(),
            runId: ctx.runId,
            observationId: `ma-obs-${ctx.lineNumber}`,
            source: "my-agent.tool_result",
            summary: output,
            timestamp: ts
          }, provenance, "unpaired-tool-result:observation-fallback");
        }
        return;
      }

      // 未知类型：进 unmapped 清单 + raw 层保留（框架保证不静默丢弃）
      ctx.skip(`my-agent.${kind}`);
    }
  };
}

## 导入入口 + CLI 注册

```ts
// 导入入口：runner 接管全部纪律管线，返回统一 stats
export async function importMyAgentSession(options: AdapterImportOptions): Promise<AdapterImportStats> {
  return runAdapterImport(createMyAgentAdapter(), options);
}
```

CLI 探测与 `--adapter` 校验都走 registry。要在 `aw import --adapter auto` 里被探测到，注册一个**仅探测用**的实例（`detect` 无状态，注册共享实例安全；导入始终用工厂新建实例，配对状态按会话隔离）：

```ts
import { registerAdapter } from "@agentwright/adapter-sdk";
registerAdapter(createMyAgentAdapter()); // 之后 aw import --adapter my-agent 即可用
```

runner 产出的双层产物与你平台无关：`raw/`（字节级原样副本，永不进公开仓库）、`trace.json`（canonical trace，可直接 `aw test`）、`mapping.jsonl`（逐事件溯源 + unmapped 清单）。

## 契约测试套件（接入必过闸）

每个 adapter 发布前必须通过 SDK 的契约检查——这是 SPEC §3 六条纪律的自动断言：

```ts
import { runAdapterContractChecks } from "@agentwright/adapter-sdk";

const results = await runAdapterContractChecks(createMyAgentAdapter, {
  happy: "fixtures/happy.jsonl",     // 正常会话：含配对工具调用 + 一条未知类型记录
  drifted: "fixtures/drifted.jsonl", // 能 parse 但产零 canonical 事件（上游格式漂移）
  empty: "fixtures/empty.jsonl",     // 零记录
  unpaired: "fixtures/unpaired.jsonl" // tool_call 无对应 result
});
// 8 项检查全 ok 才算过：import-succeeds / non-vacuous-contract / dual-checksum /
// round-trip-provenance / unknown-preservation / pairing-integrity /
// rejects-drifted-format / rejects-empty-session
```

官方两个 adapter 的接入测试见 `packages/adapters/test/contract.test.mjs`。

## 谁负责什么

| 件 | 归属 | 说明 |
|---|---|---|
| 字段三态（禁 inferred 冒充 provided） | 框架 | 只能经 `ctx.emit`（provided）/ `ctx.skip`（unmapped）声明；无"猜一个值"的通道 |
| 双层存储 + 双 checksum 分算 | 框架 | raw 层字节副本 + rawSha256/traceSha256 自动落 stats 与 mapping |
| fail-loud（零 canonical 事件 / 零记录） | 框架 | 上游格式漂移显式抛错，不出 vacuous trace |
| ≥80% unmapped 降级告警 | 框架 | `degradationWarning` + mapping 条目 |
| unknown preservation | 框架 | `ctx.skip` 进清单，raw 层永存原文 |
| 非空洞合同声明 | 框架 | 每次 import 自动带 default（或 `--contract`）合同声明事件 |
| κ 证据接线 | 框架 | extractAnnotations → wireCheckpoints → splice，adapter 无感 |
| 记录形状 → 事件映射 | 你 | `mapRecord`：本平台的全部差异就在这一个方法 |
| 配对状态 | 你 | 工厂闭包持有（`pendingTools` 这类），每会话新实例 |
| 平台特有解码 | 你 | `decode?`（如 codex 的 zstd） |

## 明确不做（防范围膨胀）

- 运行时配置化 adapter（信任地基：转换器是开发时模块，不是插件市场）
- LLM 参与映射或判定（理解层后置且与裁决层物理分离，SPEC §4）
- 原始 session 进公开仓库（安全红线，SPEC §3.6）
