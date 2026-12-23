// apps/desktop/src/features/fps/csv.ts

import type { FrameRow } from "@/types/fps";

// Columns the parser cannot work without. Others are optional.
export const REQUIRED_COLUMNS = ["Application", "ProcessID", "TimeInMs", "MsBetweenPresents"] as const;

const MAX_LINE_LENGTH = 64 * 1024;
const MAX_HEADER_ATTEMPTS = 20; // lines tolerated before a header is found

/** Splits one CSV line. Handles quoted fields and doubled quotes. */
export function splitCsvLine(line: string): string[] {
  if (!line.includes('"')) return line.split(",");

  const fields: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quoted) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ",") {
      fields.push(field);
      field = "";
    } else {
      field += c;
    }
  }
  fields.push(field);
  return fields;
}

export type HeaderIndex = Record<string, number>;

export type HeaderResult =
  | { ok: true; index: HeaderIndex }
  | { ok: false; missing: string[] };

/** Reads a header line by column name, so column order and extra columns do not matter. */
export function parseHeader(line: string): HeaderResult {
  const names = splitCsvLine(line.replace(/^\uFEFF/, "")).map((n) => n.trim());
  const index: HeaderIndex = {};
  names.forEach((name, i) => {
    if (name && !(name in index)) index[name] = i;
  });

  const missing = REQUIRED_COLUMNS.filter((column) => !(column in index));
  return missing.length === 0 ? { ok: true, index } : { ok: false, missing: [...missing] };
}

export type DropReason =
  | "short-line"
  | "bad-process-id"
  | "bad-time"
  | "bad-frame-time"
  | "empty-name"
  | "oversized-line";

export type RowResult = { ok: true; row: FrameRow } | { ok: false; reason: DropReason };

const text = (value: string | undefined): string | null => {
  const t = value?.trim();
  return t && t !== "NA" ? t : null;
};

/** Parses one data line. A frame time of zero or less is rejected. */
export function parseFrameLine(line: string, header: HeaderIndex): RowResult {
  const fields = splitCsvLine(line);
  const needed = Math.max(
    header.Application,
    header.ProcessID,
    header.TimeInMs,
    header.MsBetweenPresents
  );
  if (fields.length <= needed) return { ok: false, reason: "short-line" };

  const application = text(fields[header.Application]);
  if (!application) return { ok: false, reason: "empty-name" };

  const processId = Number(fields[header.ProcessID]);
  if (!Number.isInteger(processId) || processId <= 0) return { ok: false, reason: "bad-process-id" };

  const timeMs = Number(fields[header.TimeInMs]);
  if (!Number.isFinite(timeMs) || timeMs < 0) return { ok: false, reason: "bad-time" };

  const frameMs = Number(fields[header.MsBetweenPresents]);
  if (!Number.isFinite(frameMs) || frameMs <= 0) return { ok: false, reason: "bad-frame-time" };

  const optional = (name: string) => (name in header ? text(fields[header[name]]) : null);

  return {
    ok: true,
    row: {
      application,
      processId,
      swapChain: optional("SwapChainAddress"),
      timeMs,
      frameMs,
      presentMode: optional("PresentMode"),
    },
  };
}

/**
 * Turns a stream of text chunks into lines. A line that is split across two
 * chunks is joined again. Feed it text that was decoded as UTF-8 (the capture
 * service sets the stream encoding, so a multi-byte character is never cut).
 */
export class LineReader {
  private buffer = "";
  private dropped = 0;

  constructor(private readonly maxLength = MAX_LINE_LENGTH) {}

  get oversizedLines(): number {
    return this.dropped;
  }

  push(chunk: string): string[] {
    this.buffer += chunk;
    const parts = this.buffer.split("\n");
    this.buffer = parts.pop() ?? "";

    // A "line" that never ends is not CSV. Throw it away instead of growing forever.
    if (this.buffer.length > this.maxLength) {
      this.buffer = "";
      this.dropped += 1;
    }

    const lines: string[] = [];
    for (const part of parts) {
      const line = part.endsWith("\r") ? part.slice(0, -1) : part;
      if (line.length > this.maxLength) this.dropped += 1;
      else if (line.length > 0) lines.push(line);
    }
    return lines;
  }

  /** The last line, if the stream ended without a newline. */
  flush(): string[] {
    const rest = this.buffer.endsWith("\r") ? this.buffer.slice(0, -1) : this.buffer;
    this.buffer = "";
    return rest.length > 0 && rest.length <= this.maxLength ? [rest] : [];
  }
}

export type StreamStatus = "waiting-for-header" | "ok" | "mismatch";

export interface StreamStats {
  lines: number; // non-empty lines seen
  rows: number; // frames accepted
  dropped: Partial<Record<DropReason, number>>;
}

/**
 * A PresentMon CSV stream, from raw text to frame rows. It finds the header,
 * checks it, and drops (and counts) lines it cannot read. If the header does
 * not have the columns Pulse AI needs, it stops reading and reports which
 * ones are missing, so a version change never produces wrong numbers.
 */
export class CsvFrameStream {
  status: StreamStatus = "waiting-for-header";
  missing: string[] = [];
  readonly stats: StreamStats = { lines: 0, rows: 0, dropped: {} };

  private header: HeaderIndex | null = null;
  private readonly reader = new LineReader();
  private headerAttempts = 0;
  private oversizedCounted = 0;

  push(chunk: string): FrameRow[] {
    return this.consume(this.reader.push(chunk));
  }

  /** Call when the stream ends, to read a last line that had no newline. */
  end(): FrameRow[] {
    return this.consume(this.reader.flush());
  }

  private consume(lines: string[]): FrameRow[] {
    const rows: FrameRow[] = [];

    // Oversized lines are counted inside the reader. Copy only the new ones.
    const oversized = this.reader.oversizedLines;
    if (oversized > this.oversizedCounted) {
      this.stats.dropped["oversized-line"] = (this.stats.dropped["oversized-line"] ?? 0) + (oversized - this.oversizedCounted);
      this.oversizedCounted = oversized;
    }

    for (const line of lines) {
      if (this.status === "mismatch") break;
      this.stats.lines += 1;

      if (!this.header) {
        const result = parseHeader(line);
        if (result.ok) {
          this.header = result.index;
          this.status = "ok";
        } else {
          // Report the closest candidate: the line that is missing the fewest columns
          if (this.missing.length === 0 || result.missing.length < this.missing.length) this.missing = result.missing;
          this.headerAttempts += 1;
          if (this.headerAttempts >= MAX_HEADER_ATTEMPTS) this.status = "mismatch";
        }
        continue;
      }

      const result = parseFrameLine(line, this.header);
      if (result.ok) {
        this.stats.rows += 1;
        rows.push(result.row);
      } else {
        this.stats.dropped[result.reason] = (this.stats.dropped[result.reason] ?? 0) + 1;
      }
    }
    return rows;
  }
}
