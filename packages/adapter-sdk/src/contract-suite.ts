import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { runAdapterImport } from "./runner.js";
import type { AdapterImportStats, PlatformAdapter } from "./types.js";
import { truncate } from "./utils.js";

/**
 * Adapter contract suite (SPEC §3 as executable assertions): a reusable acceptance
 * harness any platform adapter must pass before it ships. Each check pins one
 * framework honesty discipline the runner owns — an adapter cannot opt out, so the
 * suite exercises behavior, not declarations:
 *
 *  - import-succeeds        a well-formed session imports without error
 *  - non-vacuous-contract   the trace carries a contract.declared event (no vacuous gates)
 *  - dual-checksum          raw + trace checksums match the bytes actually on disk
 *  - round-trip-provenance  every mapping row's eventId resolves to a trace event
 *  - unknown-preservation   unrecognized records are inventoried, raw layer stays byte-identical
 *  - pairing-integrity      an unpaired session reports requested > completed and a fallback row
 *  - rejects-drifted-format parses-but-maps-nothing sessions fail loud
 *  - rejects-empty-session  record-free sessions fail loud
 */

/** One named contract check. Names are stable so test files can assert on them. */
export type CheckResult = { name: string; ok: boolean; detail?: string };

/** Fixture session paths the suite runs against (see test/fixtures for reference sets). */
export type AdapterContractFixtures = {
  /** Well-formed session: maps cleanly and embeds one record type the adapter does not know. */
  happy: string;
  /** Parses cleanly but produces zero canonical events (upstream format drift). */
  drifted: string;
  /** A file with no records at all. */
  empty: string;
  /** Tool-call pairing broken: a request with no completion plus a stray result. */
  unpaired: string;
};

const CONTRACT_CHECK_NAMES = [
  "import-succeeds",
  "non-vacuous-contract",
  "dual-checksum",
  "round-trip-provenance",
  "unknown-preservation",
  "pairing-integrity",
  "rejects-drifted-format",
  "rejects-empty-session"
] as const;

function sha256Bytes(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Reject guard probe: the import must throw with `needle` in the error message. */
async function expectGuardRejection(
  adapter: PlatformAdapter,
  rawPath: string,
  outDir: string,
  needle: string,
  name: string
): Promise<CheckResult> {
  try {
    const stats = await runAdapterImport(adapter, { rawPath, outDir });
    return {
      name,
      ok: false,
      detail: `import succeeded but should have rejected (canonicalEvents=${stats.canonicalEvents})`
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      name,
      ok: message.includes(needle),
      detail: message.includes(needle)
        ? `rejected as required: ${truncate(message, 160)}`
        : `rejected with unexpected message: ${message}`
    };
  }
}

/**
 * Run every SPEC §3 contract check against `makeAdapter` using the fixture set.
 * Each import gets a fresh adapter instance (pairing state is per-import) and an
 * outDir under a temp directory that is removed when the suite returns. Always
 * returns the full fixed set of named checks, in {@link CONTRACT_CHECK_NAMES} order;
 * a failed happy import marks the checks that depend on it as skipped-failed.
 */
export async function runAdapterContractChecks(
  makeAdapter: () => PlatformAdapter,
  fixtures: AdapterContractFixtures
): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  const tmpRoot = mkdtempSync(path.join(os.tmpdir(), "aw-adapter-contract-"));
  try {
    let stats: AdapterImportStats | undefined;
    try {
      stats = await runAdapterImport(makeAdapter(), { rawPath: fixtures.happy, outDir: path.join(tmpRoot, "happy") });
      results.push({
        name: "import-succeeds",
        ok: true,
        detail: `canonicalEvents=${stats.canonicalEvents} parsedLines=${stats.parsedLines}`
      });
    } catch (error) {
      results.push({
        name: "import-succeeds",
        ok: false,
        detail: error instanceof Error ? error.message : String(error)
      });
    }

    if (stats) {
      // b. Non-vacuous contract: the written trace must declare a contract.
      const trace = JSON.parse(readFileSync(stats.outPaths.trace, "utf8")) as {
        events?: Array<{ id?: unknown; type?: unknown }>;
      };
      const events = Array.isArray(trace.events) ? trace.events : [];
      const hasDeclared = events.some((event) => event?.type === "contract.declared");
      results.push({
        name: "non-vacuous-contract",
        ok: hasDeclared,
        detail: hasDeclared ? "trace carries contract.declared" : "trace.json events carry no contract.declared event"
      });

      // c. Dual checksums: stats must describe the bytes actually written to disk.
      const rawMatches = sha256Bytes(readFileSync(stats.outPaths.raw)) === stats.rawSha256;
      const traceMatches = sha256Bytes(readFileSync(stats.outPaths.trace)) === stats.traceSha256;
      results.push({
        name: "dual-checksum",
        ok: rawMatches && traceMatches,
        detail: `rawSha256 match=${rawMatches}, traceSha256 match=${traceMatches}`
      });

      // d. Round-trip provenance: every non-null mapping eventId exists in the trace.
      const traceEventIds = new Set(events.map((event) => String(event?.id ?? "")));
      const mappingRows = readFileSync(stats.outPaths.mapping, "utf8")
        .split(/\r?\n/)
        .filter((line) => line.trim())
        .map((line) => JSON.parse(line) as { eventId?: unknown });
      const referenced = mappingRows
        .map((row) => row.eventId)
        .filter((id): id is string => typeof id === "string" && id.length > 0);
      const dangling = referenced.filter((id) => !traceEventIds.has(id));
      results.push({
        name: "round-trip-provenance",
        ok: dangling.length === 0,
        detail:
          dangling.length === 0
            ? `${referenced.length} mapping rows resolved into trace events`
            : `dangling eventIds: ${dangling.join(", ")}`
      });

      // e. Unknown preservation: the fixture's unknown record is inventoried and the
      // raw copy stays byte-identical to the source session.
      const unmappedTypes = Object.keys(stats.unmappedByType);
      const byteIdentical = readFileSync(stats.outPaths.raw).equals(readFileSync(fixtures.happy));
      results.push({
        name: "unknown-preservation",
        ok: unmappedTypes.length > 0 && byteIdentical,
        detail:
          unmappedTypes.length > 0 && byteIdentical
            ? `unmapped inventory: ${JSON.stringify(stats.unmappedByType)}; raw copy byte-identical`
            : `unmappedByType=${JSON.stringify(stats.unmappedByType)}; raw copy byte-identical=${byteIdentical}`
      });
    } else {
      for (const name of CONTRACT_CHECK_NAMES.slice(1, 5)) {
        results.push({ name, ok: false, detail: "skipped: happy import failed" });
      }
    }

    // f. Pairing integrity: a broken pairing must be counted and fallback-noted,
    // never silently completed. Fresh adapter instance: pairing state is per-import.
    try {
      const unpairedStats = await runAdapterImport(makeAdapter(), {
        rawPath: fixtures.unpaired,
        outDir: path.join(tmpRoot, "unpaired")
      });
      const requested = unpairedStats.toolCallsRequested;
      const completed = unpairedStats.toolCallsCompleted;
      const hasFallback = readFileSync(unpairedStats.outPaths.mapping, "utf8").includes("observation-fallback");
      results.push({
        name: "pairing-integrity",
        ok: requested > completed && hasFallback,
        detail: `toolCallsRequested=${requested} > toolCallsCompleted=${completed}: ${requested > completed}; observation-fallback row in mapping.jsonl: ${hasFallback}`
      });
    } catch (error) {
      results.push({
        name: "pairing-integrity",
        ok: false,
        detail: error instanceof Error ? error.message : String(error)
      });
    }

    // g. Format drift guard, h. empty-session guard.
    results.push(
      await expectGuardRejection(
        makeAdapter(),
        fixtures.drifted,
        path.join(tmpRoot, "drifted"),
        "no canonical events",
        "rejects-drifted-format"
      )
    );
    results.push(
      await expectGuardRejection(
        makeAdapter(),
        fixtures.empty,
        path.join(tmpRoot, "empty"),
        "contains no records",
        "rejects-empty-session"
      )
    );
  } finally {
    rmSync(tmpRoot, { recursive: true, force: true });
  }
  return results;
}
