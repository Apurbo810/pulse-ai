# Changelog

All notable changes to Pulse AI will be documented in this file.

---

## [0.1.0-dev] - 2026-07-13

### Added

#### Project Setup
- Created GitHub repository.
- Set up npm workspace monorepo.
- Initialized Electron + React + TypeScript desktop application.
- Configured Electron development environment.
- Enabled React hot reload.

#### Architecture
- Established initial project architecture (`apps/`, `packages/`, `docs/`).
- Configured TypeScript path aliases (`@/*`).

#### UI Foundation
- Configured Tailwind CSS v4.
- Initialized shadcn/ui with the Nova preset.
- Added the first reusable UI component (`Button`).
- Built the application shell.
- Implemented sidebar navigation.
- Added reusable navigation item component.
- Created the initial dashboard page.
- Added reusable system statistic cards.

### Changed

- Switched from a manual Electron integration to the Electron + Vite template for a more maintainable development environment.


## [0.2.0-dev] - 2026-07-14

### Added

#### System Monitoring
- Integrated the `systeminformation` library.
- Created the Electron monitoring service.
- Added IPC handlers for CPU and memory information.
- Exposed secure monitoring APIs through the preload script.
- Added TypeScript definitions for Electron APIs.
- Connected React to Electron through IPC.
- Implemented live CPU usage monitoring.
- Implemented live RAM usage monitoring.
- Added automatic dashboard refresh every second.

### Architecture

- Separated system monitoring logic from the React renderer.
- Moved operating system access into the Electron main process.
- Established the first Electron → IPC → React communication pipeline.
- Implemented dashboard polling as an initial prototype before extracting a shared monitoring service.

## [0.3.0-dev] - 2026-07-15

### Added

#### System Monitoring

- Implemented live GPU monitoring.
- Displayed GPU utilization.
- Displayed GPU model information.
- Implemented storage monitoring.
- Calculated total system storage across all drives.
- Displayed storage utilization percentage.
- Displayed used and total storage capacity.
- Implemented live network monitoring.
- Displayed real-time download speed.
- Displayed real-time upload speed.

#### Dashboard

- Expanded the dashboard to display five live system metrics:
  - CPU
  - RAM
  - GPU
  - Storage
  - Network

### Improved

- Replaced `setInterval()` polling with a controlled asynchronous polling loop.
- Prevented overlapping monitoring requests.
- Added polling performance logging for debugging.
- Improved dashboard responsiveness and eliminated UI freezing.

### Notes

- CPU usage currently differs from Windows Task Manager and requires further investigation.
- Dashboard polling remains inside the dashboard component and will later be extracted into a shared monitoring service.

## [0.4.0-dev] - 2026-07-16

### Added

#### Routing

- Integrated React Router.
- Added application router configuration.
- Implemented nested layouts using `Outlet`.
- Added route-based navigation.
- Implemented automatic active navigation highlighting using `NavLink`.
- Added placeholder routes for application features.

#### Monitoring

- Created a shared monitoring service (`monitor.ts`).
- Implemented `getSystemSnapshot()` to retrieve all monitoring data through a single API.
- Centralized CPU, Memory, GPU, Storage and Network polling.
- Added a dedicated Monitoring page.
- Displayed detailed CPU information:
  - Overall usage
  - User usage
  - System usage
  - Idle percentage
- Displayed detailed memory information.
- Displayed detailed GPU information.
- Displayed detailed storage information.
- Displayed detailed network upload and download speeds.

#### Type Safety

- Moved monitoring interfaces into a shared `types/system.ts` module.
- Improved type safety across Electron, preload and React.

### Changed

#### Dashboard

- Refactored the dashboard to consume the shared monitoring service.
- Replaced multiple IPC requests with a single `SystemSnapshot`.
- Simplified dashboard state management.

#### Architecture

- Separated monitoring logic from UI components.
- Established a reusable monitoring layer for future features.
- Prepared the application for Process Manager, Gaming Mode and AI integration.

### Improved

- Reduced duplicated monitoring code.
- Improved maintainability of the monitoring system.
- Standardized system data models across the application.

### Known Issues

- CPU usage still differs slightly from Windows Task Manager and requires further investigation.
- Storage currently displays combined system usage; per-drive (C:, D:, E:, SSD/HDD/USB) monitoring is planned.


## [0.5.0-dev] - 2026-07-17

### Added

#### Storage

- Implemented physical storage device detection.
- Added SSD, HDD and removable drive identification.
- Implemented partition discovery for each physical drive.
- Added storage overview statistics.
- Created dedicated Storage feature module.
- Added Storage Overview page.
- Added Drive Details page.
- Implemented reusable `useStorage()` hook.
- Added storage utility helpers for formatting and status calculation.
- Added storage usage status indicators (Healthy, Warning, Critical).
- Implemented color-coded storage progress bars.

#### Network

- Expanded network monitoring with adapter information.
- Added network connection status.
- Added network link speed.
- Added local IPv4 address.
- Continued real-time upload and download monitoring.

#### Monitoring

- Refactored the Monitoring page into reusable feature components:
  - CpuCard
  - MemoryCard
  - GpuCard
  - StorageCard
  - NetworkCard

### Changed

#### Dashboard

- Updated dashboard network statistics to use the shared network model.
- Improved dashboard consistency with the shared monitoring snapshot.

#### Architecture

- Introduced a dedicated Storage feature architecture.
- Expanded the shared monitoring snapshot with network adapter information.
- Improved feature modularization by separating monitoring cards into reusable components.

### Improved

- Reduced duplicated monitoring UI code.
- Improved maintainability through feature-based component organization.
- Standardized storage and network data models across Electron and React.

### Documentation

- Updated `ARCHITECTURE.md`.
- Documented the Storage feature architecture.
- Documented the monitoring pipeline and design principles.


## [0.6.0-dev] - 2026-07-18

### Added

#### Monitoring

- Implemented display detection.
- Displayed monitor model information.
- Displayed display resolution.
- Displayed refresh rate.
- Displayed monitor connection type.
- Implemented keyboard detection.
- Implemented mouse detection.
- Added reusable Devices monitoring card.
- Added performance history charts for CPU, Memory, GPU and Disk usage.

#### Electron

- Added dedicated device detection service (`devices.ts`).
- Added IPC handlers for display and input device information.
- Extended the preload API for device monitoring.

### Changed

#### Monitoring

- Expanded the shared `SystemSnapshot` with:
  - Display information
  - Keyboard information
  - Mouse information

#### Architecture

- Integrated Windows PowerShell–based device detection into the monitoring pipeline.
- Continued consolidating monitoring data through the shared `SystemSnapshot`.

### Improved

- Expanded hardware monitoring beyond core system metrics.
- Improved modularity by separating device detection into its own Electron service.

### Documentation

- Updated `ARCHITECTURE.md`.
- Documented display and device monitoring.
- Updated the project structure documentation.


## [0.7.0-dev] - 2026-07-19

### Added

#### Process Manager

- Implemented the Process Manager feature.
- Displayed all running processes.
- Displayed live CPU usage per process.
- Displayed live memory usage per process.
- Displayed live GPU usage per process.
- Displayed live disk I/O per process.
- Displayed process status.
- Added expandable process details panel.
- Displayed executable path for each process.
- Added manual process list refresh.
- Implemented process search by:
  - Process name
  - Process ID (PID)
  - Executable path

#### Electron

- Added dedicated process monitoring service (`process.ts`).
- Added IPC handlers for process monitoring.
- Extended the preload API with process monitoring methods.

### Changed

#### Monitoring

- Added Windows Performance Counter integration for per-process GPU utilization.
- Added Windows Performance Counter integration for per-process disk I/O monitoring.
- Combined `systeminformation` and Windows Performance Counters into a unified process monitoring pipeline.

#### Architecture

- Introduced the Process Manager feature module.
- Extended the Electron service layer to support process monitoring.
- Maintained feature-first architecture by isolating process monitoring logic from the renderer.

### Improved

- Reduced duplicated process filtering logic through the `useProcesses()` hook.
- Improved process list usability with instant client-side searching.
- Improved modularity by separating process UI into reusable components.

### Documentation

- Updated `ROADMAP.md`.
- Updated `ARCHITECTURE.md`.
- Documented the Process Manager architecture.  



## [0.8.0-dev] - 2026-07-21

### Added

#### Process Manager

- Added process sorting by:
  - Name
  - CPU usage
  - GPU usage
  - Memory usage
  - Disk I/O
  - Process ID (PID)
- Added process filtering:
  - Desktop Applications
  - Background Processes
  - Windows Processes
  - Services
- Added configurable auto-refresh intervals.
- Added persistent Process Manager preferences.
- Added application icon support for running processes.
- Added **Open File Location** action for executable files.

#### Electron

- Added dedicated application icon service (`icon.ts`).
- Added dedicated shell integration service (`shell.ts`).
- Added IPC handlers for application icon retrieval.
- Added IPC handlers for opening executable locations in Windows Explorer.

### Changed

#### Process Manager

- Refactored the Process Manager into reusable components.
- Improved filtering, sorting, and refresh workflow.
- Enhanced the process details panel.

#### Architecture

- Expanded the Electron service layer with icon and shell services.
- Continued modularizing the Process Manager feature.

### Improved

- Improved Process Manager usability with application icons.
- Improved navigation to executable locations.
- Improved maintainability through reusable toolbar, filter, and sorting components.

### Documentation

- Updated `ROADMAP.md`.
- Updated `ARCHITECTURE.md`.

## [0.9.0-dev] - 2026-07-22

### Added

#### Process Manager

- Added custom Windows-style right-click context menu.
- Added **End Task** action.
- Added **Search Process Online** action.
- Added dedicated Process Properties panel.
- Displayed Process ID (PID) in the properties panel.
- Displayed executable path in the properties panel.
- Added backend protection for critical Windows processes.
- Added frontend detection of protected processes.
- Disabled process termination for protected Windows processes.

#### Electron

- Added Windows critical process detection service (`criticalProcesses.ts`).
- Added backend validation to prevent termination of protected system processes.

### Changed

#### Process Manager

- Improved the Process Properties experience with dedicated process actions.
- Refactored process actions into reusable UI components.
- Updated the context menu to support process-specific actions.
- Improved Process Manager safety by preventing accidental termination of critical Windows processes.

### Improved

- Added an additional safety layer by validating protected processes in both the frontend and backend.
- Improved reliability of process termination.
- Improved modularity by separating process protection logic into a dedicated service.

### Documentation

- Updated `ROADMAP.md`.
- Updated `ARCHITECTURE.md`.
- Documented the Process Actions architecture.

## [0.10.0-dev] - 2026-07-27


# Changelog

## [Unreleased]

### Added
- Added centralized CPU monitoring service in the Electron main process.
- Added CPU monitoring lifecycle (`startCpuMonitoring` / `stopCpuMonitoring`).
- Added cached CPU snapshot to prevent repeated `systeminformation.currentLoad()` calls.
- Added GPU information caching with a configurable cache lifetime (10 seconds).
- Added protection against overlapping CPU sampling.
- Added CPU warm-up sequence for more accurate initial readings.
- Added CPU process analysis engine with severity classification:
  - Medium
  - High
  - Critical
- Added application-specific CPU optimization recommendations for:
  - Chrome
  - Microsoft Edge
  - Firefox
  - Discord
  - Visual Studio Code
  - OBS Studio
  - Steam

### Changed
- Refactored CPU monitoring to use a single sampling source instead of sampling from renderer requests.
- Updated IPC `system:cpu` handler to return cached CPU values.
- Refactored Dashboard monitoring into separate polling loops:
  - Live system metrics every 2 seconds.
  - Storage statistics every 15 seconds.
- Reduced expensive hardware polling frequency.
- Refactored GPU monitoring to reuse cached graphics information.
- Updated display information retrieval to reuse the same cached graphics snapshot.
- Improved monitoring architecture to reduce unnecessary PowerShell/WMI executions.
- Improved CPU reading stability by preventing sampling interference from concurrent requests.
- Simplified renderer-side monitoring logic.

### Improved
- Reduced CPU overhead caused by repeated `currentLoad()` sampling.
- Reduced unnecessary GPU hardware discovery.
- Reduced storage polling frequency.
- Improved consistency between Pulse AI CPU readings and Windows Task Manager.
- Improved overall responsiveness of the monitoring subsystem.
- Improved maintainability by centralizing monitoring responsibilities.

### Removed
- Removed temporary CPU debugging logs.
- Removed experimental CPU investigation code used during performance analysis.
- Removed redundant renderer-driven CPU sampling.

## [Unreleased]

### Added

#### Monitoring
- Added centralized CPU monitoring service in the Electron main process.
- Added CPU monitoring lifecycle (`startCpuMonitoring` / `stopCpuMonitoring`).
- Added cached CPU snapshot to prevent repeated `systeminformation.currentLoad()` calls.
- Added GPU information caching with a configurable cache lifetime (10 seconds).
- Added protection against overlapping CPU sampling.
- Added CPU warm-up sequence for more accurate initial readings.

#### Process Analysis
- Added CPU analyzer with severity classification.
- Added Memory analyzer with severity classification.
- Added GPU analyzer with severity classification.
- Added Disk analyzer with severity classification.
- Added Suspicious Process analyzer.
- Added centralized Process Analysis Engine.
- Added Analysis page.
- Added reusable Analysis Card component.
- Added reusable Severity Badge component.
- Added Empty State component.
- Added Analysis page routing.
- Added Analysis navigation item.
- Extended `SystemSnapshot` with running process information.
- Integrated the analysis pipeline with process monitoring.

### Changed

#### Monitoring
- Refactored CPU monitoring to use a single sampling source instead of renderer requests.
- Updated IPC `system:cpu` handler to return cached CPU values.
- Refactored Dashboard monitoring into separate polling loops:
  - Live system metrics every 2 seconds.
  - Storage statistics every 15 seconds.
- Reduced expensive hardware polling frequency.
- Refactored GPU monitoring to reuse cached graphics information.
- Updated display information retrieval to reuse the cached graphics snapshot.

#### Process Analysis
- Separated analysis logic into dedicated analyzers.
- Standardized severity levels across all analyzers.
- Simplified `ProcessAnalysis` model by removing recommendation fields.
- Centralized process analysis through a reusable analysis engine.

### Improved

- Reduced CPU overhead caused by repeated `currentLoad()` sampling.
- Reduced unnecessary GPU hardware discovery.
- Reduced storage polling frequency.
- Improved consistency between Pulse AI CPU readings and Windows Task Manager.
- Improved monitoring responsiveness.
- Improved maintainability by centralizing monitoring responsibilities.
- Established the first version of the Pulse AI analysis system.
- Improved modularity by separating analysis UI from analysis logic.

### Removed

- Removed temporary CPU debugging logs.
- Removed experimental CPU investigation code.
- Removed redundant renderer-driven CPU sampling.


<!-- pulse-ai/docs/CHANGELOG.md  (add at the end of the file) -->

## [0.11.0-dev] - 2026-11-09

### Added

#### Analysis Improvements (Phase 3.6)

- Added analysis summary cards showing the number of issues per severity.
- Added filtering by severity (click a summary card to filter).
- Added search by process name, PID, issue title or reason.
- Added sorting by severity, process name and longest-running issue.
- Added grouping of results by severity.
- Added a process details dialog for each analysis result.
- Added detection timestamps on analysis cards and a "last updated" time on the page.
- Added a manual Refresh button.
- Added shared analysis helpers (`shared.ts`) for severity classification and the ignored-process list.
- Added `id`, `category` and `detectedAt` fields to `ProcessAnalysis`.
- Added sustained-sample tracking so an issue is only reported after it persists for several samples (3 for CPU, GPU and disk; 2 for memory).

#### AI Insights (Phase 3.7)

- Added a rule-based insights engine in `features/analysis/insights/`.
- Added plain-language explanations for every analysis category.
- Added performance recommendations, including application-specific tips for Chrome, Edge, Firefox, Discord, VS Code, OBS and Steam.
- Added security recommendations for suspicious-process findings.
- Added gaming recommendations for common background applications.
- Added suggested actions: Open File Location and End Task (with a confirmation click; protected processes cannot be ended).
- Added an overall system health score (0–100) with a status label.
- Added a priority list ("Fix these first") ranked by severity, issue duration and security risk.
- Added the `useInsights()` hook.
- Added `HealthScoreCard`, `PriorityList` and `InsightPanel` components.

### Changed

#### Analysis

- Rewrote the CPU, GPU, Disk, Memory and Suspicious analyzers to use the shared helpers and return a `category`.
- Memory analysis now judges each process by its share of total RAM and only reports when the whole system is under memory pressure.
- The analysis engine now sorts results by severity and returns stable result IDs.
- Rewrote `useAnalysis()`. It now fetches processes and memory directly, skips a refresh if the previous one is still running, and pauses while the window is hidden.
- The Analysis page no longer depends on `getSystemSnapshot()`, which removes eight IPC calls per refresh.
- Analysis cards choose their icon by category instead of matching title text.
- The details dialog now includes the AI Insights panel.

#### Architecture

- Analysis results now flow through a separate insights layer (`buildInsights()`), which adds explanations, recommendations, actions and priority without changing the analyzers.
- Recommendations live in the insights layer rather than in `ProcessAnalysis`, which keeps the analysis model simple.

### Fixed

- Fixed the Disk analyzer comparing bytes per second against MB/s thresholds.
- Fixed the Memory analyzer flagging every process whenever system memory was high.
- Fixed `explorer.exe` being reported as a possible process impersonation.
- Reduced false positives from the random-name check on legitimate long Windows process names.
- Stopped reporting "Missing Executable Path" for system-owned processes and for processes where Windows hides all details because the app is not running as administrator.
- Capped the health-score penalty for each severity so many minor notices cannot reduce the score to zero.

### Removed

- Removed the manual `analysis/test.ts` script.

### Known Issues

- Gaming recommendations use a fixed list of applications until Game Detection is built.
- Insight text is rule-based. Local LLM explanations are planned for Week 8.
- Without administrator rights, Windows hides the path and owner of some processes, so some security checks cannot run.
- The page header still shows "Dashboard" on every route.

### Documentation

- Updated `ROADMAP.md` for Phases 3.6 and 3.7.

<!-- pulse-ai/docs/CHANGELOG.md  (add at the end of the file) -->

## [0.12.0-dev] - 2026-11-20

### Added

- Added a crash history reader (`diagnostics/crashes.ts`): unexpected shutdowns, blue screens with stop code names, hardware errors and app crashes from the Windows event log. Events that are not real crashes are skipped.
- Added per-session process history (`processHistory.ts`): processes ranked by CPU, GPU and disk load.
- Added a temporary Diagnostics screen (`/diagnostics`) with recorder controls, live readings, saved sessions, sensor timings, process ranking and crash history.
- Added `window.diagnostics.crashes(days)`.
- Added the Diagnose page: start a recording with a progress bar and live readings, then see charts for CPU, CPU clock, memory, GPU, GPU temperature, disk and network.
- Added the History page: open a saved session or compare two, with a statistics table and overlay charts.
- Added a "Developer details" section on Diagnose (latest reading, session details, crash history).
- Changed the page header to show the current page title.
- Fixed disk active time above 100 % in charts and fixed "-0" in comparison changes.
- Added a diagnosis engine (`diagnosis.ts`): rules for memory pressure, CPU and GPU at their limit, disk saturation, CPU and GPU throttling, GPU heat and system instability from the Windows crash log. Each finding has evidence, confidence and suggested actions, and sensors the PC does not report are listed instead of guessed.
- Added the diagnosis report on the Diagnose page.
- Added export of the report (Markdown) and the data (JSON) through a Save dialog; the renderer never chooses the file path.

#### Diagnostics

- Added a diagnostics data model (`types/diagnostics.ts`). Unavailable sensors are `null`, never `0`.
- Added a JSONL session store with crash-safe appends, session id validation, retry on short Windows file locks and pruning (50 sessions or 30 days).
- Added a session recorder in the Electron main process:
  - Samples CPU (total and per core, clock performance), memory, page file, GPU, disk, network and top processes.
  - One sampler with a fixed schedule; each slow sensor reads in its own background loop and never delays a sample.
  - Readings older than three intervals are stored as missing instead of repeated.
  - Auto-stops after a maximum duration and saves the recording when the app quits.
- Added per-process GPU and disk usage to the top-process samples.
- Added primary network adapter selection (default route first, then the busiest non-virtual adapter) and recorded the adapter used for each sample.
- Added interrupted-session recovery at startup, with a session `state` (`recording`, `completed`, `interrupted`).
- Added per-sensor timing, skipped slot and tick lag counts to the session file, so a slow sensor can be identified.
- Added GPU throttle-reason decoding and a CPU throttling signal (`features/diagnostics/signals.ts`).
- Added the `window.diagnostics` preload API (`start`, `stop`, `status`, `list`, `getSamples`, `remove`).
- Added `scripts/probe-sensors.mjs` to check which sensors a PC exposes.
- Added Vitest tests for parsers, storage, recovery, recorder and signals.


### Changed

- Critical process protection now depends on the executable path as well as the name, so impersonators running outside the Windows folder can be ended.
- Priority score: the duration and security bonuses are capped so severity always outranks them.
- The recorder reads memory through Node's `os` module (instant, no process started).

### Fixed

- Added `lsaiso.exe`, `svchost.exe` and other core Windows names to the critical process list.
- `endProcess` now rejects invalid PIDs, PID 0 and 4, and Pulse AI's own processes.
- IPC handlers validate their inputs (process id type, absolute existing file paths).
- Renamed the shadowed `process` variable in `process.ts`.
- Session metadata no longer stays at `sampleCount: 0` and `endedAt: null` when a recording is interrupted.
- Fixed the Dashboard storage value showing a long decimal number.
- CPU sampling errors are caught instead of becoming unhandled in the main process.

### Known Issues

- CPU temperature and voltage are not collected.
- Known games such as `cs2.exe` still appear as "High CPU Usage" in the analysis.
- The Content Security Policy warning in development has not been addressed.
- The preload still exposes a generic `ipcRenderer`.