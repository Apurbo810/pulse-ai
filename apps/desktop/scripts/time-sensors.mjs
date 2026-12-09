// apps/desktop/scripts/time-sensors.mjs

import si from "systeminformation";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const ps = (command) =>
  run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command], {
    timeout: 60_000,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });

const tests = {
  "si.processes": async () => `${(await si.processes()).list.length} processes`,
  "si.networkStats('*')": async () => `${(await si.networkStats("*")).length} adapters`,
  "si.networkInterfaceDefault": async () => await si.networkInterfaceDefault(),
  "si.mem": async () => `${Math.round((await si.mem()).used / 1e6)} MB used`,
  "nvidia-smi": async () =>
    (await run("nvidia-smi", ["--query-gpu=temperature.gpu,utilization.gpu", "--format=csv,noheader"], { timeout: 60_000, windowsHide: true })).stdout.trim(),
  "GPU engine counter": async () =>
    `${(await ps("(Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -ErrorAction Stop).CounterSamples.Count")).stdout.trim()} instances`,
  "Process IO counter": async () =>
    `${(await ps("(Get-Counter '\\Process(*)\\IO Read Bytes/sec' -ErrorAction SilentlyContinue).CounterSamples.Count")).stdout.trim()} instances`,
};

async function time(name, fn) {
  const start = Date.now();
  let note = "";
  try {
    note = await fn();
  } catch (error) {
    note = "FAILED: " + String(error.message).split("\n")[0];
  }
  console.log(`${name.padEnd(28)} ${String(Date.now() - start).padStart(6)} ms  ${note}`);
}

console.log("--- one at a time ---");
for (const [name, fn] of Object.entries(tests)) await time(name, fn);

console.log("--- all at once (like the recorder) ---");
await Promise.all(Object.entries(tests).map(([name, fn]) => time(name, fn)));