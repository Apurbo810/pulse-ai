// apps/desktop/electron/services/diagnostics/exportRules.ts

import type { ExportRequest } from "../../../src/types/diagnostics";

export const MAX_EXPORT_BYTES = 20 * 1024 * 1024;

export const EXPORT_EXTENSIONS: Record<ExportRequest["kind"], string> = {
  markdown: "md",
  json: "json",
};

/** A safe default file name: no path parts, no odd characters, correct extension. */
export function sanitizeFileName(name: string, ext: string): string {
  const cleaned = name
    .replace(/\.(md|json)$/i, "")
    .replace(/[^A-Za-z0-9._ -]+/g, "-")
    .replace(/^[.\s-]+|[.\s-]+$/g, "")
    .slice(0, 80)
    .replace(/[.\s-]+$/g, "");

  return `${cleaned || "pulse-ai-report"}.${ext}`;
}

export type ExportCheck =
  | { ok: true; request: ExportRequest; fileName: string; ext: string }
  | { ok: false; error: string };

// The renderer can send anything, so check the request before using it.
export function validateExport(input: unknown, maxBytes = MAX_EXPORT_BYTES): ExportCheck {
  if (!input || typeof input !== "object") return { ok: false, error: "Invalid export request." };

  const raw = input as Record<string, unknown>;
  const kind = raw.kind;
  if (kind !== "markdown" && kind !== "json") return { ok: false, error: "Unknown export type." };

  if (typeof raw.content !== "string" || raw.content.length === 0) {
    return { ok: false, error: "Nothing to export." };
  }
  if (Buffer.byteLength(raw.content, "utf8") > maxBytes) {
    return { ok: false, error: "The export is too large." };
  }

  const suggestedName = typeof raw.suggestedName === "string" ? raw.suggestedName : "";
  const ext = EXPORT_EXTENSIONS[kind];

  return {
    ok: true,
    request: { kind, suggestedName, content: raw.content },
    fileName: sanitizeFileName(suggestedName, ext),
    ext,
  };
}