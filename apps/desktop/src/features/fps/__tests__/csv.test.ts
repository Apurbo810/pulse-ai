// apps/desktop/src/features/fps/__tests__/csv.test.ts

import { describe, expect, it } from "vitest";

import {
  CsvFrameStream,
  LineReader,
  parseFrameLine,
  parseHeader,
  splitCsvLine,
  type HeaderIndex,
} from "../csv";
import { chunk, readFixture } from "./helpers";

const cs2 = readFixture("cs2.csv");
// Git may change line endings on some machines, so accept both
const cs2Lines = cs2.split(/\r?\n/).filter((l) => l.length > 0);
const REAL_HEADER = cs2Lines[0];
const FIRST_DATA_LINE = cs2Lines[1];

const headerOf = (line: string): HeaderIndex => {
  const result = parseHeader(line);
  if (!result.ok) throw new Error("test header must be valid");
  return result.index;
};

describe("splitCsvLine", () => {
  it("splits plain lines, including empty fields", () => {
    expect(splitCsvLine("a,b,,d,")).toEqual(["a", "b", "", "d", ""]);
  });

  it("keeps commas and doubled quotes inside quoted fields", () => {
    expect(splitCsvLine('"a,b",c,"say ""hi"""')).toEqual(["a,b", "c", 'say "hi"']);
  });
});

describe("parseHeader", () => {
  it("reads the real PresentMon 2.6.0 header, with its byte order mark", () => {
    expect(REAL_HEADER.startsWith("\uFEFF")).toBe(true);
    const result = parseHeader(REAL_HEADER);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.index.Application).toBe(0);
      expect(result.index.ProcessID).toBe(1);
      expect(result.index.SwapChainAddress).toBe(2);
      expect(result.index.PresentMode).toBe(7);
      expect(result.index.TimeInMs).toBe(8);
      expect(result.index.MsBetweenPresents).toBe(10);
    }
  });

  it("does not depend on column order or extra columns", () => {
    const result = parseHeader("Extra,MsBetweenPresents,TimeInMs,ProcessID,Application");
    expect(result).toEqual({
      ok: true,
      index: { Extra: 0, MsBetweenPresents: 1, TimeInMs: 2, ProcessID: 3, Application: 4 },
    });
  });

  it("lists the missing columns", () => {
    expect(parseHeader("Application,ProcessID,FrameTime")).toEqual({
      ok: false,
      missing: ["TimeInMs", "MsBetweenPresents"],
    });
  });
});

describe("parseFrameLine", () => {
  const header = headerOf(REAL_HEADER);

  it("reads the first real CS2 row", () => {
    expect(parseFrameLine(FIRST_DATA_LINE, header)).toEqual({
      ok: true,
      row: {
        application: "cs2.exe",
        processId: 21872,
        swapChain: "0x16684EA3140",
        timeMs: 131.7919,
        frameMs: 116.2474,
        presentMode: "Composed: Flip",
      },
    });
  });

  it("turns NA optional fields into null", () => {
    const h = headerOf("Application,ProcessID,TimeInMs,MsBetweenPresents,PresentMode,SwapChainAddress");
    const result = parseFrameLine("a.exe,5,10,16.6,NA,NA", h);
    expect(result).toMatchObject({ ok: true, row: { presentMode: null, swapChain: null } });
  });

  it("works when the optional columns are not in the header at all", () => {
    const h = headerOf("Application,ProcessID,TimeInMs,MsBetweenPresents");
    expect(parseFrameLine("a.exe,5,10,16.6", h)).toMatchObject({ ok: true, row: { presentMode: null, swapChain: null } });
  });

  it("reads a quoted application name that contains a comma", () => {
    const h = headerOf("Application,ProcessID,TimeInMs,MsBetweenPresents");
    expect(parseFrameLine('"my, game.exe",5,10,16.6', h)).toMatchObject({ ok: true, row: { application: "my, game.exe" } });
  });

  it.each([
    ["a.exe,5,10", "short-line"],
    ["NA,5,10,16.6", "empty-name"],
    [",5,10,16.6", "empty-name"],
    ["a.exe,abc,10,16.6", "bad-process-id"],
    ["a.exe,0,10,16.6", "bad-process-id"],
    ["a.exe,1.5,10,16.6", "bad-process-id"],
    ["a.exe,5,NA,16.6", "bad-time"],
    ["a.exe,5,-1,16.6", "bad-time"],
    ["a.exe,5,10,NA", "bad-frame-time"],
    ["a.exe,5,10,0", "bad-frame-time"],
    ["a.exe,5,10,-3", "bad-frame-time"],
    ["a.exe,5,10,Infinity", "bad-frame-time"],
  ])("rejects %s", (line, reason) => {
    const h = headerOf("Application,ProcessID,TimeInMs,MsBetweenPresents");
    expect(parseFrameLine(line, h)).toEqual({ ok: false, reason });
  });
});

describe("LineReader", () => {
  it("joins a line that is split across chunks", () => {
    const reader = new LineReader();
    expect(reader.push("abc,d")).toEqual([]);
    expect(reader.push("ef\nsecond")).toEqual(["abc,def"]);
    expect(reader.push("\n")).toEqual(["second"]);
  });

  it("removes carriage returns and skips empty lines", () => {
    expect(new LineReader().push("a\r\n\r\nb\r\n")).toEqual(["a", "b"]);
  });

  it("gives the same lines for any chunking", () => {
    const text = "one\r\ntwo\r\nthree\r\nfour";
    for (const size of [1, 2, 3, 5, 100]) {
      const reader = new LineReader();
      const lines = chunk(text, [size]).flatMap((c) => reader.push(c));
      expect([...lines, ...reader.flush()]).toEqual(["one", "two", "three", "four"]);
    }
  });

  it("drops a line that is too long, and counts it", () => {
    const reader = new LineReader(10);
    expect(reader.push("x".repeat(25))).toEqual([]);
    expect(reader.push("\nok\n")).toEqual(["ok"]);
    expect(reader.oversizedLines).toBe(1);
  });

  it("flush returns the last line when the stream ends without a newline", () => {
    const reader = new LineReader();
    reader.push("last,line\r");
    expect(reader.flush()).toEqual(["last,line"]);
    expect(reader.flush()).toEqual([]);
  });
});

describe("CsvFrameStream", () => {
  it("reads every row of the real CS2 capture", () => {
    const stream = new CsvFrameStream();
    const rows = stream.push(cs2);
    expect(stream.status).toBe("ok");
    expect(rows).toHaveLength(1182);
    expect(stream.stats.rows).toBe(1182);
    expect(stream.stats.dropped).toEqual({});
    expect(new Set(rows.map((r) => r.processId))).toEqual(new Set([21872]));
  });

  it("gives identical rows however the text is cut into chunks", () => {
    const whole = new CsvFrameStream().push(cs2);

    // Deterministic pseudo-random chunk sizes, so a failure can be repeated
    let seed = 12345;
    const sizes = Array.from({ length: 40 }, () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return 1 + (seed % 300);
    });

    for (const pattern of [[1], [7], [4096], sizes]) {
      const stream = new CsvFrameStream();
      const rows = chunk(cs2, pattern).flatMap((c) => stream.push(c));
      expect(rows.concat(stream.end())).toEqual(whole);
    }
  });

  it("reads a last row that has no newline", () => {
    const stream = new CsvFrameStream();
    const text = `${REAL_HEADER}\r\n${FIRST_DATA_LINE}`;
    expect(stream.push(text)).toEqual([]);
    expect(stream.end()).toHaveLength(1);
  });

  it("tolerates a few non-CSV lines before the header", () => {
    const stream = new CsvFrameStream();
    const rows = stream.push(`PresentMon 2.6.0\r\nstarting trace\r\n${REAL_HEADER}\r\n${FIRST_DATA_LINE}\r\n`);
    expect(stream.status).toBe("ok");
    expect(rows).toHaveLength(1);
  });

  it("reports a mismatch when the header lacks required columns", () => {
    const stream = new CsvFrameStream();
    const lines = ["Application,ProcessID,FrameTime", ...Array.from({ length: 25 }, () => "a.exe,1,16.6")];
    const rows = stream.push(lines.join("\n") + "\n");
    expect(stream.status).toBe("mismatch");
    expect(stream.missing).toEqual(["TimeInMs", "MsBetweenPresents"]);
    expect(rows).toEqual([]);
  });

  it("stays waiting if the stream ends before a header", () => {
    const stream = new CsvFrameStream();
    stream.push("hello\n");
    expect(stream.status).toBe("waiting-for-header");
  });

  it("drops bad lines and counts them by reason", () => {
    const stream = new CsvFrameStream();
    const rows = stream.push(
      `${REAL_HEADER}\r\n${FIRST_DATA_LINE}\r\ncs2.exe,1\r\n${FIRST_DATA_LINE.replace(",116.24740000000000,", ",0,")}\r\n${FIRST_DATA_LINE}\r\n`
    );
    expect(rows).toHaveLength(2);
    expect(stream.stats.dropped).toEqual({ "short-line": 1, "bad-frame-time": 1 });
    expect(stream.stats.lines).toBe(5);
  });

  it("counts lines that are too long", () => {
    const stream = new CsvFrameStream();
    stream.push(`${REAL_HEADER}\r\n`);
    stream.push("x".repeat(70_000));
    stream.push(`\r\n${FIRST_DATA_LINE}\r\n`);
    expect(stream.stats.dropped["oversized-line"]).toBeGreaterThanOrEqual(1);
    expect(stream.stats.rows).toBe(1);
  });
});
