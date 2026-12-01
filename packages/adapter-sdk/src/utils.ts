import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

/** SHA-256 of a file's raw bytes (raw-layer checksum, SPEC §3.3). */
export function sha256File(filePath: string): string {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

/**
 * Storage truncation marker: canonical layer keeps a bounded prefix and says so —
 * the full content stays in the raw layer (field tri-state, never fabricated).
 */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}…[truncated ${text.length - max} chars — see raw layer]`;
}

/**
 * Default session slug: first 8 hex chars of a trailing uuid in the file name,
 * else the first 8 characters of the base name. Works for both claude-code
 * session files and codex rollout file names.
 */
export function defaultSessionSlug(rawPath: string): string {
  const base = path.basename(rawPath).replace(/\.(jsonl\.zst|zst|jsonl)$/i, "");
  const uuid = base.match(/([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  if (uuid) return uuid[1];
  return base.slice(0, 8) || base;
}
