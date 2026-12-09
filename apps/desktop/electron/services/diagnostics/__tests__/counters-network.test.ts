// apps/desktop/electron/services/diagnostics/__tests__/counters-network.test.ts

import { describe, expect, it } from "vitest";

import { parseCounterLine, pickPrimaryNetwork } from "../parsers";
import { aggregateProcessCounters } from "../processCounters";

describe("network counters in the stream", () => {
  const line = JSON.stringify({
    "\\\\PC\\Network Interface(Realtek PCIe GbE Family Controller)\\Bytes Received/sec": 566000,
    "\\\\PC\\Network Interface(Realtek PCIe GbE Family Controller)\\Bytes Sent/sec": 29000,
    "\\\\PC\\Network Interface(Radmin VPN Ethernet Adapter)\\Bytes Received/sec": 900000,
    "\\\\PC\\Network Interface(Radmin VPN Ethernet Adapter)\\Bytes Sent/sec": 10,
    "\\\\PC\\Paging File(_Total)\\% Usage": 4,
  });

  it("groups received and sent bytes per adapter", () => {
    const rows = parseCounterLine(line)?.networkAdapters ?? [];
    expect(rows).toHaveLength(2);
    const real = rows.find((r) => r.name.includes("realtek"));
    expect(real).toMatchObject({ down: 566000, up: 29000 });
  });

  it("still reads the other counters from the same line", () => {
    expect(parseCounterLine(line)?.pageFileUsedPercent).toBe(4);
  });

  it("picks the real adapter, not the VPN", () => {
    const rows = parseCounterLine(line)?.networkAdapters ?? [];
    const result = pickPrimaryNetwork(
      rows.map((r) => ({ iface: r.name, operstate: "up", rx_sec: r.down, tx_sec: r.up }))
    );
    expect(result.down).toBe(566000);
    expect(result.adapter).toContain("realtek");
  });

  it("returns no adapters when the line has none", () => {
    expect(parseCounterLine('{"x\\\\% disk time": 1}')?.networkAdapters).toBeUndefined();
  });
});

describe("aggregateProcessCounters", () => {
  const rows = [
    { p: "\\\\pc\\gpu engine(pid_100_luid_0_engtype_3d)\\utilization percentage", i: "pid_100_luid_0_engtype_3d", v: 30 },
    { p: "\\\\pc\\gpu engine(pid_100_luid_0_engtype_copy)\\utilization percentage", i: "pid_100_luid_0_engtype_copy", v: 12 },
    { p: "\\\\pc\\gpu engine(pid_200_luid_0_engtype_3d)\\utilization percentage", i: "pid_200_luid_0_engtype_3d", v: 80 },
    { p: "\\\\pc\\gpu engine(pid_200_luid_0_engtype_3d)\\utilization percentage", i: "pid_200_luid_0_engtype_3d", v: 80 },
    { p: "\\\\pc\\process(cs2)\\id process", i: "cs2", v: 100 },
    { p: "\\\\pc\\process(cs2)\\io read bytes/sec", i: "cs2", v: 2000 },
    { p: "\\\\pc\\process(cs2)\\io write bytes/sec", i: "cs2", v: 500 },
    { p: "\\\\pc\\process(idle)\\io read bytes/sec", i: "idle", v: 9000 }, // no id, ignored
  ];

  it("adds GPU engines per process and caps at 100", () => {
    const { gpu } = aggregateProcessCounters(rows);
    expect(gpu.get(100)).toBe(42);
    expect(gpu.get(200)).toBe(100);
  });

  it("combines disk read and write by process id", () => {
    const { disk } = aggregateProcessCounters(rows);
    expect(disk.get(100)).toBe(2500);
    expect(disk.size).toBe(1);
  });

  it("ignores bad numbers", () => {
    const { gpu } = aggregateProcessCounters([
      { p: "\\\\pc\\gpu engine(x)\\utilization percentage", i: "pid_5_luid", v: NaN },
    ]);
    expect(gpu.size).toBe(0);
  });
});