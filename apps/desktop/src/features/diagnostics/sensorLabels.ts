export const SENSOR_LABEL: Record<string, string> = {
  cpuUsage: "CPU usage",
  cpuPerformance: "CPU clock speed",
  cpuTemperature: "CPU temperature",
  cpuVoltage: "CPU voltage",
  memory: "memory",
  pageFile: "page file",
  gpuUsage: "GPU usage",
  gpuTemperature: "GPU temperature",
  gpuPower: "GPU power",
  gpuClock: "GPU clock",
  diskActivity: "disk activity",
  diskQueue: "disk queue",
  network: "network",
};

export const sensorLabel = (key: string) => SENSOR_LABEL[key] ?? key;
