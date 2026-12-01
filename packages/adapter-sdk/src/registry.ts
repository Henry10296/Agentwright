import type { AdapterDetectContext, PlatformAdapter } from "./types.js";

/**
 * Adapter registry (SPEC §3.6): signature probing across registered adapters.
 * Detection is by file signature, never by extension alone — a new platform
 * registers itself and is detectable without any CLI change.
 */

const registry = new Map<string, PlatformAdapter>();

/** Register an adapter. Later registrations never shadow earlier ones (stable order). */
export function registerAdapter(adapter: PlatformAdapter): void {
  if (registry.has(adapter.name)) {
    throw new Error(`Adapter already registered: ${adapter.name}`);
  }
  registry.set(adapter.name, adapter);
}

/** Look up a registered adapter by platform name. */
export function getAdapter(name: string): PlatformAdapter | undefined {
  return registry.get(name);
}

/** Registered adapter names in registration order. */
export function listAdapters(): string[] {
  return [...registry.keys()];
}

/**
 * Signature detection across registered adapters (first match wins, registration
 * order). Throws with the legacy fail-loud guidance when nothing matches: the
 * caller should pass --adapter explicitly.
 */
export function detectAdapterFor(rawPath: string, firstLine: string): PlatformAdapter {
  let parsedFirstLine: unknown;
  let parseFailed = false;
  try {
    parsedFirstLine = JSON.parse(firstLine);
  } catch {
    parseFailed = true;
  }
  for (const adapter of registry.values()) {
    if (adapter.detect({ rawPath, firstLine, parsedFirstLine }) ) {
      return adapter;
    }
  }
  if (parseFailed) {
    throw new Error(
      `Cannot detect the adapter for ${rawPath}: first line is not JSON. Pass --adapter ${listAdapters().join("|")} explicitly.`
    );
  }
  throw new Error(
    `Cannot detect the adapter for ${rawPath} from its first line. Pass --adapter ${listAdapters().join("|")} explicitly.`
  );
}
