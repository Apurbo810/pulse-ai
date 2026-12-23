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

- [x] CPU history
- [ ] Process history
- [ ] Crash history
- [x] Resource trends
- [ ] Daily reports
- [ ] Export diagnostics

### Diagnostics foundation

- [x] Day 1: data model, JSONL session storage with crash-safe appends, sensor probe script
- [x] Day 2: session recorder (CPU, memory, GPU, disk, network, top processes) with start/stop API
- [x] Day 3: per-process GPU and disk sampling, primary network adapter selection, GPU throttle decoding, CPU throttling signal, interrupted-session recovery, per-sensor timing
- [x] Day 3 real-PC validation (60-second recording under CS2 load)
- [x] Day 4: process history, crash history from the Windows Event Log, temporary Diagnostics screen
- [x] Day 5: "Diagnose my PC" UI and history page with charts
- [x] Day 6: diagnosis engine and report, export, daily summary
- [x] Day 7: second-PC test, fixes, documentation

### Known limitations

- CPU temperature and voltage are not available without a hardware library (kept as empty fields)
- Per-process GPU and disk counters use English counter names (untested on non-English Windows)
- GPU temperature, power and throttle reasons need an NVIDIA GPU (`nvidia-smi`)
- Dashboard and recorder both call `si.networkStats()`; a central network sampler is planned

<!-- pulse-ai/docs/ROADMAP.md  (replaces the whole "# Week 5 — Gaming Mode" block) -->

## 🔮 Phase 5 — Gaming

**Status:** Planned

> Help gamers get the best result for their goal (competitive, streaming, story) with measurable, reversible changes.

### Principles

- Measure first, then change. Every tweak can be checked with a before/after recording.
- Every change has a backup and an undo button.
- Pulse AI never touches game memory, injects into games, or hooks into them (anti-cheat safe).
- Games that keep settings in the cloud or in protected files are guided, not edited.

### Out of scope

- A Pulse AI overlay drawn inside games. FPS is shown in the Pulse AI window only.
- Automatic key bindings for every game.

### 5.1 Game detection and library

- [x] Detect running games (known list, game launcher folders, fullscreen app with high GPU use)
- [x] Game library with per-game notes and settings
- [x] Stop reporting a running game as "High CPU Usage" in Analysis (known `cs2.exe` false positive)
- [x] Detect when a game starts and stops

### 5.2 FPS and frame time

- [x] FPS CSV parser, histogram and per-second aggregator (tested on real CS2 and DBD captures)
- [ ] Capture frame data without hooking the game (PresentMon-style)
- [ ] Average FPS, 1% lows, frame-time graph
- [ ] Stutter detection with a likely cause (background scan, memory pressure, throttling)
- [ ] FPS added to diagnostic sessions, charts and History compare
- [ ] Ping and packet-loss monitor

### 5.3 Goal profiles

- [ ] Profiles: Competitive, Streaming, Story
- [ ] Recommendations per profile (graphics, power plan, Game Mode, background apps)
- [ ] Apply and undo for Windows settings
- [ ] Per-game profiles that switch when the game starts

### 5.4 Display matching

- [ ] Read the monitor's supported refresh rates and resolutions
- [ ] Set the best supported refresh rate
- [ ] Recommend an FPS cap just under the refresh rate
- [ ] Graphics suggestions that fit the goal and the hardware (for example 60 Hz monitor, no wasted FPS)

### 5.5 Sensitivity and controls

- [ ] Sensitivity converter between games (DPI and cm per 360°), unit tested
- [ ] Keybind guide: show a CS2 setup and where to set the same keys in other games
- [ ] CS2 config read (backup before any write)

### 5.6 Overlay manager

- [ ] Detect running overlays (Xbox Game Bar, NVIDIA, Steam, Discord, AMD, Microsoft)
- [ ] Show each overlay as on or off
- [ ] Switch off what Windows allows (Game Bar); for the rest, show where to turn it off
- [ ] Add direct switches one overlay at a time when it is safe

### 5.7 Benchmark mode

- [ ] Record the same game run twice and compare (builds on History compare)
- [ ] "Did this tweak help?" result with FPS, 1% lows and temperatures
- [ ] Export the result

### 5.8 Gaming health

- [ ] Windows and driver checks (Game Mode, power plan, GPU scheduling, driver age)
- [ ] Gaming diagnosis in plain language ("GPU is the limit in this game")
- [ ] Background app closer for game time (links to Optimizer, Week 7)

### Known risks

- FPS capture needs a bundled capture tool. Its license and size have to be checked before we ship it.
- Without administrator rights, some settings cannot be read or changed.
- Game settings formats differ per game and can change in updates.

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

