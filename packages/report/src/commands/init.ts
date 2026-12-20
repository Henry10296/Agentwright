import { mkdir, writeFile } from "node:fs/promises";
import { flagValue } from "../cli/args.js";
import { defaultConfig } from "../cli/config.js";
import type { AgentWrightConfig, CliCommand } from "../cli/types.js";
import { LEDGER_PROTOCOL_FILE, ledgerProtocolNotes } from "./ledger-protocol.js";

export const initCommand: CliCommand = {
  name: "init",
  summary: "Create agentwright.config.json",
  help: [
    "Usage:",
    "  agentwright init [--config agentwright.config.json]",
    "",
    "Writes a starter AgentWright CLI config, creates the trace directory, writes a",
    "copy of the default contract you can edit (agentwright.contract.json), and prints",
    "the next steps (import a session, run aw test)."
  ],
  async run(args: string[]): Promise<void> {
    const output = flagValue(args, "--config") ?? "agentwright.config.json";
    const config: AgentWrightConfig = {
      testDir: defaultConfig.testDir,
      testMatch: [...defaultConfig.testMatch],
      reporter: "line",
      outputDir: "test-results/agentwright",
      contractPath: "agentwright.contract.json"
    };
    await mkdir(config.testDir!, { recursive: true });

    const { defaultImportContractConfig } = await import("@agentwright/adapters");
    const contract = defaultImportContractConfig();
    const contractFile = `${JSON.stringify(contract, null, 2)}\n`;
    await writeFile("agentwright.contract.json", contractFile, "utf8");

    // M5/M6 (LEDGER-PROMOTION-DESIGN.md v0.2 §7.5): the ledger workflow protocol
    // ships with init — written as a paste-ready file (CLAUDE.md material) and
    // printed, so agents learn the protocol from the project itself, not from
    // the user hand-teaching it (the "存量全红是持续态" evidence).
    const notes = ledgerProtocolNotes(contract.ledger?.path ?? ".agentwright/ledger.jsonl");
    await writeFile(LEDGER_PROTOCOL_FILE, `${notes}\n`, "utf8");

    await writeFile(output, `${JSON.stringify(config, null, 2)}\n`, "utf8");
    console.log(`Wrote ${output}`);
    console.log(`Wrote agentwright.contract.json (edit checkpoints/gates, then rerun: aw test)`);
    console.log(`Wrote ${LEDGER_PROTOCOL_FILE} (the ledger workflow protocol - paste it into your project's CLAUDE.md)`);
    console.log(`A first contract can be ~10 lines - see docs/CONTRACTS.md in the repo`);
    console.log(`Created trace directory: ${config.testDir}`);
    console.log("");
    console.log("Ledger protocol (the gate enforces this):");
    console.log(notes);
    console.log("");
    console.log("Next steps:");
    console.log(`  1. Import a real agent session (Claude Code: ~/.claude/projects/<project>/<session>.jsonl):`);
    console.log(`       aw import <session.jsonl>`);
    console.log(`  2. Run the gates (uses agentwright.contract.json automatically):`);
    console.log(`       aw test`);
    console.log(`  3. Write a markdown report:`);
    console.log(`       aw report <trace.json> --out report.md`);
  }
};
