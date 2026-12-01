import { registerAdapter } from "@agentwright/adapter-sdk";
import { CLAUDE_CODE_ADAPTER } from "./claude-code.js";
import { createCodexAdapter } from "./codex.js";

// Registry entries are detection-only shared instances (detect is stateless);
// imports always run on fresh factory instances so pairing state stays per-session.
registerAdapter(CLAUDE_CODE_ADAPTER);
registerAdapter(createCodexAdapter());

export * from "@agentwright/adapter-sdk";
export * from "./claude-code.js";
export * from "./codex.js";
export * from "./mock-researcher.js";
export * from "./ollama.js";
export * from "./reflective-self-correction.js";
