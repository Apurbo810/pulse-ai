# Pulse AI Roadmap

**Project Started:** July 13, 2026

> Build an intelligent Windows assistant that monitors, diagnoses, and optimizes Windows while staying lightweight during gaming.

---

# Week 1 — Foundation (July 13–19, 2026)

## 🎯 Goal

Build a solid desktop application foundation.

# Week 2 — System Monitoring (Completed) ✅

---


### ✅ Completed

- [x] Create GitHub repository
- [x] Set up npm workspace monorepo
- [x] Initialize Electron + React + TypeScript desktop application
- [x] Configure development environment (Hot Reload)
- [x] Configure Tailwind CSS
- [x] Initialize shadcn/ui
- [x] Build application shell
- [x] Create sidebar navigation
- [x] Configure React Router
- [x] Create dashboard
- [x] Create monitoring page
- [x] Create reusable UI components
- [x] Prepare system monitoring architecture
- [x] Implement Electron ↔ React IPC communication
- [x] Create shared monitoring service
- [x] Display live CPU usage
- [x] Display live RAM usage
- [x] Display live GPU usage
- [x] Display total storage usage
- [x] Display live network upload/download speed
- [X] Improve CPU usage accuracy
- [X] Per-drive storage information (C:, D:, E:, etc.)
- [X] Detect SSD / HDD / USB drives
- [x] Network adapter information
- [x] Display detection
- [x] Input device detection (Keyboard & Mouse)
- [x] CPU history graphs
- [x] RAM history graphs
- [x] GPU history graphs
- [x] Disk usage history graphs

---

### Removed
- [ ] Copy Executable Path

---


# Phase 3 — Process Manager

**Status:** In Progress ✅

> Build a modern and safe Windows Process Manager with real-time monitoring, process management, and AI-powered diagnostics.

---
### ✅ Completed Features

- [x] Display Running Processes
- [x] Live CPU usage per process
- [x] Live Memory usage per process
- [x] Live GPU usage per process
- [x] Live Disk I/O per process
- [x] Process status indicator
- [x] Process details panel
- [x] Executable path display
- [x] Refresh process list
- [x] Expand/collapse process rows
- [x] Search processes
- [x] Sort by Name
- [x] Sort by CPU
- [x] Sort by GPU
- [x] Sort by Memory
- [x] Sort by Disk
- [x] Sort by PID
- [x] Filter Desktop Applications
- [x] Filter Background Processes
- [x] Filter Windows Processes
- [x] Filter Services
- [x] Auto Refresh Interval
- [x] Remember Process Manager preferences
- [x] Open File Location
- [x] Detect application icons

---
## ✅ Phase 3.1 — Core Process Manager

Completed.

---

## ✅ Phase 3.2 — Process Management

Completed.

---

## ✅ Phase 3.3 — Process Actions

- [x] End Task
- [x] Prevent termination of critical Windows processes
- [ ] Confirmation dialog before ending a process (optional)
- [x] Open File Location
- [x] Search Process Online
- [x] Right-click context menu


Completed but only optional left.

---

## 🚧 Phase 3.4 — Process Intelligence

- [X] Expandable process information panel
- [X] Display Process ID (PID)
- [x] Display process priority
- [x] Display process start time
- [x] Display command line arguments
- [x] Display process owner
- [ ] Detect application publisher (Deferred)
- [X] Display executable path


---

## ✅ Phase 3.5 — Pulse AI Analysis

- [x] Analyze high CPU usage
- [x] Analyze high Memory usage
- [x] Analyze GPU bottlenecks
- [x] Analyze Disk bottlenecks
- [x] Detect suspicious processes
- [x] AI optimization recommendations


---



## 🚧 Phase 3.6 - Analysis Improvements

- [X] Reduce false positives
- [X] Group by severity
- [X] Analysis summary cards
- [X] Filter by severity
- [X] Search
- [X] Sort by severity
- [X] Process details dialog
- [X] Timestamp
- [X] Auto refresh improvements

---

## 🔮 Phase 3.7 — AI Insights

**Status:** Planned

> Transform analysis results into intelligent, human-readable insights.

### Features

- [x] Explain detected issues in plain language
- [x] Performance optimization recommendations
- [x] Security recommendations
- [X] Gaming-specific recommendations (needs testing)
- [x] Overall system health score
- [x] AI explanation panel for each analysis
- [x] Suggested actions based on detected issues
- [X] AI-generated optimization priority list (needs testing)

### Known follow-ups

- [X] Add missing names (e.g. LsaIso.exe) to the critical process list
- [x] Path-aware critical process protection and IPC input validation
- [x] Fix priority ordering so severity always outranks bonuses
- [ ] Real game detection for gaming tips (Week 5)
- [ ] Replace rule-based text with LLM output (Week 8)

---

## 🚧 Phase 4 — History & Analytics

**Status:** In Progress

> Record system behaviour during a diagnostic session so Pulse AI can explain why the PC is slow.

### Original goals

- [ ] CPU history
- [ ] Process history
- [ ] Crash history
- [ ] Resource trends
- [ ] Daily reports
- [ ] Export diagnostics

### Diagnostics foundation

- [x] Day 1: data model, JSONL session storage with crash-safe appends, sensor probe script
- [x] Day 2: session recorder (CPU, memory, GPU, disk, network, top processes) with start/stop API
- [x] Day 3: per-process GPU and disk sampling, primary network adapter selection, GPU throttle decoding, CPU throttling signal, interrupted-session recovery, per-sensor timing
- [x] Day 3 real-PC validation (60-second recording under CS2 load)
- [ ] Day 4: process history, crash history from the Windows Event Log, temporary Diagnostics screen
- [ ] Day 5: "Diagnose my PC" UI and history page with charts
- [ ] Day 6: diagnosis engine and report, export, daily summary
- [ ] Day 7: second-PC test, fixes, documentation

### Known limitations

- CPU temperature and voltage are not available without a hardware library (kept as empty fields)
- Per-process GPU and disk counters use English counter names (untested on non-English Windows)
- GPU temperature, power and throttle reasons need an NVIDIA GPU (`nvidia-smi`)
- Dashboard and recorder both call `si.networkStats()`; a central network sampler is planned

---

# Week 5 — Gaming Mode

- [ ] Game Detection
- [ ] Performance Mode
- [ ] Resource Optimization

---

# Week 6 — Advanced System Monitoring 


- [ ] Monitor temperature (CPU/GPU)
- [ ] Monitor fan speeds
- [ ] Battery information (laptops)
- [ ] Real-time FPS monitoring

---


# Week 7 — Optimizer

- [ ] Clean Temporary Files
- [ ] Flush DNS
- [ ] Restart Explorer
- [ ] Startup Manager
- [ ] Windows Services Optimizer
- [ ] Background App Optimizer
- [ ] Gaming Optimization Profile

---

# Week 8 — AI Integration

## 🎯 Goal

Integrate a local Large Language Model (LLM) into Pulse AI to provide intelligent diagnostics and recommendations.

### AI Engine

- [ ] Ollama integration
- [ ] Local model management
- [ ] Model selection
- [ ] Model download manager
- [ ] Prompt pipeline
- [ ] Streaming AI responses

### Chat

- [ ] AI chat interface
- [ ] Follow-up questions
- [ ] Context-aware conversations
- [ ] Analyze selected process
- [ ] Analyze entire system

### Memory

- [ ] Persistent session history
- [ ] AI conversation history
- [ ] Process lifetime statistics
- [ ] System event timeline
- [ ] AI session summaries
- [ ] Natural language diagnostics

### Performance

- [ ] Background model loading
- [ ] Response caching
- [ ] Token usage optimization
- [ ] Low-resource mode

---




---

## 🚀 Version 1.0 Polish

- [ ] Implement dark theme
- [ ] Polish application layout
- [ ] Improve animations
- [ ] UI/UX refinements

