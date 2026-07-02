import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, dirname } from "node:path";
import type { AgentEvent, ArtifactKind, ArtifactSource } from "@agentwright/core";
import type { ArtifactRecord } from "@agentwright/core";

export type PersistArtifactInput = {
  runId: string;
  eventId: string;
  artifactId: string;
  path: string;
  content: string;
  kind: ArtifactKind;
  source: ArtifactSource;
  timestamp?: number;
  name?: string;
};

export type PersistArtifactResult = {
  record: ArtifactRecord;
  event: Extract<AgentEvent, { type: "artifact.created" }>;
};

export async function persistHtml(input: Omit<PersistArtifactInput, "kind">): Promise<PersistArtifactResult> {
  return persistArtifact({ ...input, kind: "html" });
}

export async function persistArtifact(input: PersistArtifactInput): Promise<PersistArtifactResult> {
  await mkdir(dirname(input.path), { recursive: true });
  await writeFile(input.path, input.content, "utf8");

  const timestamp = input.timestamp ?? Date.now();
  const sha256 = hashText(input.content);
  const sizeBytes = Buffer.byteLength(input.content, "utf8");
  const name = input.name ?? basename(input.path);

  const record: ArtifactRecord = {
    artifactId: input.artifactId,
    runId: input.runId,
    kind: input.kind,
    path: input.path,
    name,
    source: input.source,
    sha256,
    sizeBytes,
    createdAt: timestamp
  };

  return {
    record,
    event: {
      type: "artifact.created",
      id: input.eventId,
      runId: input.runId,
      artifactId: input.artifactId,
      kind: input.kind,
      path: input.path,
      name,
      source: input.source,
      sha256,
      sizeBytes,
      timestamp
    }
  };
}

export function hashText(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}
