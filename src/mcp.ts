#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { generateReportForTrace, inspectTraceFile, runFineCheckForTrace, runTraceTests, type AgentWrightFineCheckName } from "./index.js";

const VERSION = "0.1.0";
const CHECKS = ["intent", "evidence", "trajectory", "reflection", "correction", "commit"] as const;

if (process.argv.some((arg) => arg === "-h" || arg === "--help")) {
  console.log(
    [
      "Usage:",
      "  agentwright-mcp",
      "",
      "Starts the AgentWright MCP server over stdio.",
      "",
      "MCP tools:",
      "  agentwright_test      Run AgentWright meta-tests on trace files or directories",
      "  agentwright_check     Run one fine-grained behavior check on a trace",
      "  agentwright_inspect   Inspect one trace and return blockers/reflection hints",
      "  agentwright_report    Generate a markdown report for one trace"
    ].join("\n")
  );
  process.exit(0);
}

const server = new McpServer({
  name: "agentwright",
  version: VERSION
});

server.registerTool(
  "agentwright_test",
  {
    title: "Run AgentWright trace tests",
    description: "Run deterministic AgentWright meta-tests on one or more trace files/directories. Returns pass/fail results and blockers.",
    inputSchema: {
      paths: z.array(z.string()).min(1).describe("Trace files or directories to test."),
      configPath: z.string().optional().describe("Optional agentwright.config.json path."),
      testMatch: z.array(z.string()).optional().describe("Optional trace filename patterns.")
    }
  },
  async ({ paths, configPath, testMatch }) => {
    const result = await runTraceTests(paths, { configPath, testMatch });
    return jsonContent(result);
  }
);

server.registerTool(
  "agentwright_check",
  {
    title: "Run one AgentWright fine check",
    description: "Run one fine-grained deterministic behavior check against a trace.",
    inputSchema: {
      tracePath: z.string().describe("Path to a trace JSON file."),
      check: z.enum(CHECKS).describe("Fine-grained check name.")
    }
  },
  async ({ tracePath, check }) => {
    const result = await runFineCheckForTrace(tracePath, check as AgentWrightFineCheckName);
    return jsonContent(result);
  }
);

server.registerTool(
  "agentwright_inspect",
  {
    title: "Inspect one AgentWright trace",
    description: "Inspect one trace and return contract status, blockers, and reflection hints without writing files.",
    inputSchema: {
      tracePath: z.string().describe("Path to a trace JSON file.")
    }
  },
  async ({ tracePath }) => {
    const result = await inspectTraceFile(tracePath);
    return jsonContent(result);
  }
);

server.registerTool(
  "agentwright_report",
  {
    title: "Generate an AgentWright markdown report",
    description: "Generate a markdown report for one trace. Returns markdown without writing files.",
    inputSchema: {
      tracePath: z.string().describe("Path to a trace JSON file.")
    }
  },
  async ({ tracePath }) => {
    const result = await generateReportForTrace(tracePath);
    return {
      content: [
        {
          type: "text",
          text: result.markdown
        }
      ]
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);

function jsonContent(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(value, null, 2)
      }
    ]
  };
}
