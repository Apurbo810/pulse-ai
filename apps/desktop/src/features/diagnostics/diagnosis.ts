// apps/desktop/src/features/diagnostics/diagnosis.ts

import type {
  Confidence,
  CrashHistory,
  DiagnosisFinding,
  DiagnosisReport,
  DiagnosisSeverity,
  Reading,
  Sample,
  SensorKey,
  SessionMeta,
} from "@/types/diagnostics";
import { OWN_PROCESS_NAME } from "@/types/diagnostics";

import { summarizeProcesses, type ProcessHistory, type ProcessSummary } from "./processHistory";
import {
  detectCpuThrottling,
  isPerformanceLimiting,
  summarizeGpuLimits,
  type GpuLimit,
} from "./signals";
import { withoutWarmup } from "./warmup";

// First guesses. Tune them against real sessions.
export const THRESHOLDS = {
  minValues: 5, // fewer readings than this and a rule stays silent
  shortRecording: 15,
  memory: { medium: 85, high: 92 }, // average % used
  cpu: { avg: 70, highAvg: 85, hot: 90, hotShare: 0.2, highHotShare: 0.5 },
  gpu: { avg: 80, hot: 95, hotShare: 0.4 },
  disk: { hot: 90, hotShare: 0.1, highHotShare: 0.25, avg: 40, highAvg: 60 },
  gpuLimitShare: 0.2, // share of busy samples held back by heat or power
  gpuTemp: { max: 85, high: 90 },
  crashShutdowns: 5,
} as const;

const T = THRESHOLDS;

interface Ctx {
  session: SessionMeta;
  samples: Sample[];
  processes: ProcessHistory;
  crashes: CrashHistory | null;
}

type Rule = (c: Ctx) => DiagnosisFinding | null;

// ---------- helpers ----------

const finite = (v: Reading): v is number => typeof v === "number" && Number.isFinite(v);

function values(samples: Sample[], pick: (s: Sample) => Reading): number[] {
  const out: number[] = [];
  for (const s of samples) {
    const v = pick(s);
    if (finite(v)) out.push(v);
  }
  return out;
}

const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const max = (v: number[]) => Math.max(...v);
const share = (v: number[], test: (n: number) => boolean) => v.filter(test).length / v.length;
const pct = (v: number) => `${Math.round(v)} %`;
const size = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`);

const confidenceFor = (count: number): Confidence =>
  count >= 30 ? "high" : count >= 10 ? "medium" : "low";

function top(
  processes: ProcessHistory,
  by: (p: ProcessSummary) => number,
  min: number,
  count = 3
): ProcessSummary[] {
  return processes.processes
    .filter((p) => by(p) >= min)
    .sort((a, b) => by(b) - by(a))
    .slice(0, count);
}

const list = (items: ProcessSummary[], fmt: (p: ProcessSummary) => string) =>
  items.map((p) => `${p.name} (${fmt(p)})`).join(", ");

const SYSTEM_PROCESSES = new Set([
  "system", "system idle process", "registry", "memory compression", "secure system",
  "smss.exe", "csrss.exe", "wininit.exe", "services.exe", "lsass.exe", "lsaiso.exe",
  "svchost.exe", "dwm.exe", "fontdrvhost.exe", "audiodg.exe",
  OWN_PROCESS_NAME.toLowerCase(),
]);

/** The first program a user can actually act on, skipping Windows system processes. */
const firstApp = (items: ProcessSummary[]) =>
  items.find((p) => !SYSTEM_PROCESSES.has(p.name.toLowerCase()));

// ---------- rules ----------

const memoryRule: Rule = (c) => {
  const used = values(c.samples, (s) => s.memory.usedPercent);
  if (used.length < T.minValues) return null;

  const a = avg(used);
  if (a < T.memory.medium) return null;

  const evidence = [`Memory used averaged ${pct(a)} and peaked at ${pct(max(used))}.`];

  const page = values(c.samples, (s) => s.memory.pageFileUsedPercent);
  if (page.length >= T.minValues) {
    evidence.push(`The page file (disk space used as extra memory) averaged ${pct(avg(page))} full.`);
  }

  const heavy = top(c.processes, (p) => p.avgMemoryMB, 200);
  if (heavy.length) evidence.push(`Largest memory users seen: ${list(heavy, (p) => size(p.avgMemoryMB))}.`);

  return {
    id: "memory-pressure",
    title: "Memory is almost full",
    summary:
      "Your RAM was close to full during this recording. When RAM runs out, Windows moves data to the disk, which can make programs stutter and open slowly.",
    severity: a >= T.memory.high ? "high" : "medium",
    confidence: confidenceFor(used.length),
    evidence,
    actions: [
      "Close programs and browser tabs you are not using.",
      firstApp(heavy) ? `Restart ${firstApp(heavy)!.name}, since it is among the largest memory users.` : "Restart programs that have been open for a long time.",
      "If memory is always this high with few programs open, more RAM would help.",
    ],
  };
};

const cpuRule: Rule = (c) => {
  const cpu = values(c.samples, (s) => s.cpu.usage);
  if (cpu.length < T.minValues) return null;

  const a = avg(cpu);
  const hot = share(cpu, (v) => v >= T.cpu.hot);
  if (a < T.cpu.avg && hot < T.cpu.hotShare) return null;

  const evidence = [
    `CPU usage averaged ${pct(a)} and was above ${T.cpu.hot} % for ${pct(hot * 100)} of the recording.`,
  ];
  const busy = top(c.processes, (p) => p.avgCpu, 5);
  if (busy.length) evidence.push(`Busiest programs seen: ${list(busy, (p) => `${p.avgCpu} % CPU`)}.`);

  return {
    id: "cpu-bound",
    title: "Processor at its limit",
    summary:
      "Your processor was close to fully busy. When the CPU is saturated, every program competes for time, so everything feels slower.",
    severity: a >= T.cpu.highAvg || hot >= T.cpu.highHotShare ? "high" : "medium",
    confidence: confidenceFor(cpu.length),
    evidence,
    actions: [
      "Close programs you do not need while this happens.",
      firstApp(busy) ? `Check ${firstApp(busy)!.name} first, since it used the most CPU.` : "Check which program is using the most CPU in the Processes page.",
      "If one program stays at high CPU for no reason, restart or update it.",
    ],
  };
};

const gpuRule: Rule = (c) => {
  const gpu = values(c.samples, (s) => s.gpu.usage);
  if (gpu.length < T.minValues) return null;

  const a = avg(gpu);
  const hot = share(gpu, (v) => v >= T.gpu.hot);
  if (a < T.gpu.avg && hot < T.gpu.hotShare) return null;

  const evidence = [`GPU usage averaged ${pct(a)} and peaked at ${pct(max(gpu))}.`];
  const cpu = values(c.samples, (s) => s.cpu.usage);
  if (cpu.length >= T.minValues && avg(cpu) < T.cpu.avg) {
    evidence.push(`CPU averaged ${pct(avg(cpu))}, so the graphics card is the more likely limit.`);
  }
  const users = top(c.processes, (p) => p.maxGpu, 20);
  if (users.length) evidence.push(`Heaviest GPU users seen: ${list(users, (p) => `${p.maxGpu} %`)}.`);

  return {
    id: "gpu-bound",
    title: "Graphics card at its limit",
    summary:
      "Your graphics card was working close to its maximum. In a game this is normal, but it means the GPU is what limits the frame rate.",
    severity: "medium",
    confidence: confidenceFor(gpu.length),
    evidence,
    actions: [
      "Lower the resolution or graphics settings in the game.",
      "Turn on upscaling (such as DLSS or FSR) if the game offers it.",
      "Close other programs that use the GPU, such as browsers and overlays.",
    ],
  };
};

const diskRule: Rule = (c) => {
  const disk = values(c.samples, (s) =>
    finite(s.disk.activePercent) ? Math.min(100, s.disk.activePercent) : null
  );
  if (disk.length < T.minValues) return null;

  const a = avg(disk);
  const hot = share(disk, (v) => v >= T.disk.hot);
  if (hot < T.disk.hotShare && a < T.disk.avg) return null;

  const evidence = [
    `The disk was busy more than ${T.disk.hot} % of the time for ${pct(hot * 100)} of the recording (average ${pct(a)}).`,
  ];

  const queue = values(c.samples, (s) => s.disk.queueLength);
  if (queue.length >= T.minValues) {
    evidence.push(`The average queue was ${avg(queue).toFixed(1)}. A long queue means requests are waiting for the disk.`);
  }
  const writers = top(c.processes, (p) => p.maxDiskMBps, 5);
  if (writers.length) evidence.push(`Heaviest disk users seen: ${list(writers, (p) => `${p.maxDiskMBps} MB/s`)}.`);

  const hdds = c.session.hardware.disks.filter((d) => d.type === "HDD");
  if (hdds.length) {
    evidence.push(
      `This PC has a hard drive (${hdds.map((d) => d.name).join(", ")}). The counter covers all drives, so it cannot say which one was busy.`
    );
  }

  return {
    id: "disk-saturation",
    title: "Disk was saturated",
    summary:
      "Your disk was fully busy for part of the recording. While it is saturated, programs that need it have to wait, which feels like freezing or slow loading.",
    severity: hot >= T.disk.highHotShare || a >= T.disk.highAvg ? "high" : "medium",
    confidence: confidenceFor(disk.length),
    evidence,
    actions: [
      "Let updates, backups and antivirus scans finish.",
      firstApp(writers) ? `Check ${firstApp(writers)!.name}, which read or wrote the most data.` : "Check the Processes page for programs with heavy disk use.",
      ...(hdds.length ? ["Move games and heavy programs to an SSD if you have one."] : []),
    ],
  };
};

const cpuThrottleRule: Rule = (c) => {
  const signal = detectCpuThrottling(c.samples);
  if (signal.status !== "suspected") return null;

  const evidence = [
    `${signal.lowClockSamples} of ${signal.loadedSamples} busy moments ran below the processor's base speed (average ${signal.averageClockPercent} % of base).`,
  ];
  if (c.session.hardware.powerPlan) evidence.push(`Active power plan: ${c.session.hardware.powerPlan}.`);

  return {
    id: "cpu-throttling",
    title: "Processor may be slowed down",
    summary:
      "Under heavy load your processor ran slower than its normal speed. This usually means it is limited by heat, power or the power plan.",
    severity: "high",
    confidence: confidenceFor(signal.loadedSamples),
    evidence,
    actions: [
      "Choose a Balanced or High performance power plan.",
      "Check that the CPU cooler and case fans work and are not clogged with dust.",
      "Keep the PC well ventilated.",
    ],
  };
};

const LIMIT_LABEL: Partial<Record<GpuLimit, string>> = {
  thermal: "heat",
  "power-cap": "its power limit",
  "hardware-slowdown": "a hardware slowdown",
  "power-brake": "a power brake",
};

const gpuThrottleRule: Rule = (c) => {
  const summary = summarizeGpuLimits(c.samples);
  if (summary.loadedSamples < T.minValues) return null;

  const limits = (Object.entries(summary.share) as [GpuLimit, number][])
    .filter(([cause, s]) => isPerformanceLimiting([cause]) && s >= T.gpuLimitShare)
    .sort((a, b) => b[1] - a[1]);
  if (limits.length === 0) return null;

  return {
    id: "gpu-throttling",
    title: "Graphics card was held back",
    summary:
      "While the graphics card was busy, it was slowed down on purpose to protect it. This lowers performance until the limit goes away.",
    severity: "high",
    confidence: confidenceFor(summary.loadedSamples),
    evidence: limits.map(
      ([cause, s]) => `Limited by ${LIMIT_LABEL[cause] ?? cause} during ${pct(s * 100)} of the busy moments.`
    ),
    actions: [
      "Improve case airflow and clean dust from the graphics card.",
      "Lower the graphics settings or cap the frame rate to reduce heat and power.",
      "Check that the power cables to the graphics card are firmly connected.",
    ],
  };
};

const gpuHotRule: Rule = (c) => {
  const temp = values(c.samples, (s) => s.gpu.temperatureC);
  if (temp.length < T.minValues || max(temp) < T.gpuTemp.max) return null;

  return {
    id: "gpu-hot",
    title: "Graphics card ran hot",
    summary: "The graphics card reached a high temperature, which can lead to slowdowns and shorter hardware life.",
    severity: max(temp) >= T.gpuTemp.high ? "high" : "medium",
    confidence: confidenceFor(temp.length),
    evidence: [`GPU temperature averaged ${Math.round(avg(temp))} °C and peaked at ${Math.round(max(temp))} °C.`],
    actions: [
      "Improve case airflow and clean dust from the fans.",
      "Lower the graphics settings or cap the frame rate.",
    ],
  };
};

const instabilityRule: Rule = (c) => {
  const crashes = c.crashes;
  if (!crashes || !crashes.available) return null;

  const { counts, events } = crashes;
  const fatalHardware = events.filter((e) => e.kind === "hardware-error" && e.fatal).length;
  const serious = counts["unexpected-shutdown"] + counts.bluescreen + fatalHardware;

  if (serious === 0 && counts["app-crash"] < 3) return null;

  const evidence: string[] = [];
  if (counts["unexpected-shutdown"]) evidence.push(`${counts["unexpected-shutdown"]} unexpected shutdowns in the last ${crashes.days} days.`);
  if (counts.bluescreen) {
    const names = [...new Set(events.filter((e) => e.kind === "bluescreen").map((e) => e.bugcheckName ?? e.title))];
    evidence.push(`${counts.bluescreen} blue screens (${names.join(", ")}).`);
  }
  if (fatalHardware) evidence.push(`${fatalHardware} fatal hardware errors reported by Windows.`);
  if (counts["app-crash"]) {
    const byApp = new Map<string, number>();
    for (const e of events) if (e.kind === "app-crash" && e.app) byApp.set(e.app, (byApp.get(e.app) ?? 0) + 1);
    const worst = [...byApp.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    evidence.push(`${counts["app-crash"]} program crashes (${worst.map(([app, n]) => `${app} ×${n}`).join(", ")}).`);
  }
  if (events[0]) evidence.push(`Most recent: ${new Date(events[0].t).toLocaleDateString()}.`);

  return {
    id: "system-instability",
    title: "Windows recorded crashes and unexpected shutdowns",
    summary:
      "These come from the Windows event log, not from this recording. They show the PC has been unstable, but the log alone cannot say why.",
    severity:
      fatalHardware > 0 || counts.bluescreen >= 2 || counts["unexpected-shutdown"] >= T.crashShutdowns
        ? "high"
        : serious > 0
          ? "medium"
          : "low",
    confidence: "high",
    source: "event-log",
    evidence,
    actions: [
      "Open Reliability history in Windows (search for it in the Start menu) to see when each crash happened.",
      "Keep Windows and your graphics driver up to date.",
      "Note what you were doing when a shutdown happened. Shutdowns with no blue screen are often related to power or heat.",
    ],
  };
};

const RULES: Rule[] = [
  memoryRule,
  cpuRule,
  gpuRule,
  diskRule,
  cpuThrottleRule,
  gpuThrottleRule,
  gpuHotRule,
  instabilityRule,
];

// ---------- engine ----------

const SEVERITY_RANK: Record<DiagnosisSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
const CONFIDENCE_RANK: Record<Confidence, number> = { high: 0, medium: 1, low: 2 };

export function diagnose(
  session: SessionMeta,
  samples: Sample[],
  crashes: CrashHistory | null = null,
  now: number = Date.now()
): DiagnosisReport {
  const ctx: Ctx = { session, samples: withoutWarmup(samples), processes: summarizeProcesses(samples, 30), crashes };

  const findings: DiagnosisFinding[] = [];
  for (const rule of RULES) {
    const finding = rule(ctx);
    if (finding) findings.push(finding);
  }

  const enough = samples.length >= T.minValues;

  if (samples.length < T.shortRecording) {
    findings.push({
      id: "short-recording",
      title: "The recording was short",
      summary: "Short recordings can miss the problem. The results below may be incomplete.",
      severity: "low",
      confidence: "high",
      evidence: [`Only ${samples.length} samples were recorded.`],
      actions: ["Record again for a minute or more, while the problem is happening."],
    });
  }

  if (enough && findings.every((f) => f.id === "short-recording")) {
    findings.push({
      id: "no-issues",
      title: "No clear problem found",
      summary: "Nothing in this recording stood out as a performance problem.",
      severity: "low",
      confidence: confidenceFor(samples.length),
      evidence: ["CPU, memory, GPU and disk stayed below the warning levels."],
      actions: ["If the slowdown happens at other times, record again while it is happening."],
    });
  }

  findings.sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      CONFIDENCE_RANK[a.confidence] - CONFIDENCE_RANK[b.confidence]
  );

  const problems = findings.filter((f) => f.severity !== "low");
  const summary = !enough
    ? "There was not enough data to diagnose anything. Record again for longer."
    : problems.length === 0
      ? "No clear performance problem was found in this recording."
      : `${problems.length} possible ${problems.length === 1 ? "issue" : "issues"} found. Most important: ${problems[0].title}.`;

  return {
    sessionId: session.id,
    generatedAt: now,
    durationSec: samples.length > 1 ? (samples[samples.length - 1].t - samples[0].t) / 1000 : 0,
    summary,
    findings,
    unavailableSensors: (Object.keys(session.sensors ?? {}) as SensorKey[]).filter((key) => !session.sensors[key]),
  };
}