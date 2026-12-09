// apps/desktop/electron/services/diagnostics/__tests__/crashes.test.ts

import { describe, expect, it } from "vitest";

import { countCrashes, parseCrashRows, type RawCrashRow } from "../crashes";

const T = 1_700_000_000_000;

const power = (code: string, t = T): RawCrashRow => ({ k: "power", t, id: 41, p: [code] });
const app = (p: string[], t = T): RawCrashRow => ({ k: "app", t, id: 1000, p });

const WHEA_MESSAGE =
  "A fatal hardware error has occurred.\r\n\r\nReported by component: Processor Core\r\nError Source: Machine Check Exception\r\nError Type: ...";

describe("shutdowns and blue screens", () => {
  it("treats stop code 0 as an unexpected shutdown with no blue screen", () => {
    const [event] = parseCrashRows([power("0")]);
    expect(event.kind).toBe("unexpected-shutdown");
    expect(event.bugcheck).toBeUndefined();
  });

  it("names known stop codes", () => {
    const [tdr, page] = parseCrashRows([power("278", T), power("80", T + 1)]).reverse();
    expect(tdr).toMatchObject({ kind: "bluescreen", bugcheck: 278, bugcheckName: "VIDEO_TDR_FAILURE" });
    expect(page).toMatchObject({ bugcheck: 80, bugcheckName: "PAGE_FAULT_IN_NONPAGED_AREA" });
  });

  it("shows the hex code for an unknown stop code", () => {
    const [event] = parseCrashRows([power("99999")]);
    expect(event.kind).toBe("bluescreen");
    expect(event.bugcheckName).toBeNull();
    expect(event.title).toContain("0x1869F");
  });

  it("ignores other event ids from the same provider", () => {
    expect(parseCrashRows([{ k: "power", t: T, id: 6008, p: ["0"] }])).toEqual([]);
  });
});

describe("app crashes", () => {
  it("reads app, module and exception code", () => {
    const [event] = parseCrashRows([
      app(["Godot_v4.7.2-stable_win64.exe", "4.7.2.0", "t", "Godot_v4.7.2-stable_win64.exe", "v", "t", "c000001d"]),
    ]);
    expect(event).toMatchObject({
      kind: "app-crash",
      app: "Godot_v4.7.2-stable_win64.exe",
      exceptionCode: "c000001d",
      exceptionName: "ILLEGAL_INSTRUCTION",
    });
  });

  it("names .NET exceptions and keeps the faulting module", () => {
    const [event] = parseCrashRows([
      app(["8BitDo Ultimate Software.exe", "1", "t", "KERNELBASE.dll", "v", "t", "e0434352"]),
    ]);
    expect(event.exceptionName).toBe(".NET exception");
    expect(event.module).toBe("KERNELBASE.dll");
  });

  it("skips events that are not crashes, such as the Codex message", () => {
    expect(parseCrashRows([app(["The Codex sandbox service is running.", "", "", "", "", "", ""])])).toEqual([]);
  });

  it("skips rows with missing fields", () => {
    expect(parseCrashRows([{ k: "app", t: T, id: 1000, p: null }])).toEqual([]);
  });
});

describe("hardware errors", () => {
  it("reads the component and source from the message", () => {
    const [event] = parseCrashRows([{ k: "whea", t: T, id: 18, m: WHEA_MESSAGE }]);
    expect(event).toMatchObject({
      kind: "hardware-error",
      fatal: true,
      component: "Processor Core",
      source: "Machine Check Exception",
    });
  });

  it("marks corrected errors as not fatal", () => {
    const [event] = parseCrashRows([
      { k: "whea", t: T, id: 17, m: "A corrected hardware error has occurred.\r\nReported by component: PCI Express Root Port" },
    ]);
    expect(event.fatal).toBe(false);
    expect(event.title).toBe("Corrected hardware error");
  });
});

describe("the whole list", () => {
  it("removes duplicates and sorts newest first", () => {
    const events = parseCrashRows([
      { k: "whea", t: T, id: 18, m: WHEA_MESSAGE },
      { k: "whea", t: T, id: 18, m: WHEA_MESSAGE }, // exact duplicate
      power("0", T + 5000),
    ]);
    expect(events).toHaveLength(2);
    expect(events[0].kind).toBe("unexpected-shutdown");
  });

  it("ignores broken rows", () => {
    const events = parseCrashRows([
      null as unknown as RawCrashRow,
      { k: "power", t: NaN, id: 41, p: ["0"] },
      { k: "other" as "app", t: T, id: 1 },
      power("0"),
    ]);
    expect(events).toHaveLength(1);
  });

  it("counts each kind", () => {
    const counts = countCrashes(
      parseCrashRows([power("0", 1), power("0", 2), power("80", 3), app(["a.exe", "", "", "m", "", "", "c0000005"], 4)])
    );
    expect(counts).toEqual({
      "unexpected-shutdown": 2,
      bluescreen: 1,
      "hardware-error": 0,
      "app-crash": 1,
    });
  });
});