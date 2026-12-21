// apps/desktop/src/app/router.tsx

import { createHashRouter } from "react-router-dom";

import AppLayout from "@/components/layout/AppLayout";

import DashboardPage from "@/features/dashboard/DashboardPage";
import MonitoringPage from "@/features/monitoring/pages/MonitoringPage";
import StoragePage from "@/features/storage/pages/StoragePage";
import ProcessesPage from "@/features/processes/ProcessesPage";
import AnalysisPage from "@/features/analysis/AnalysisPage";
import DiagnosePage from "@/features/diagnostics/DiagnosePage";
import HistoryPage from "@/features/diagnostics/HistoryPage";
import GamesPage from "@/features/games/GamesPage";
import ComingSoonPage from "@/features/shared/ComingSoonPage";

// A hash router works when the app is loaded from a file (packaged build),
// where normal URL paths like /monitoring would fail after a reload.
export const router = createHashRouter([
  {
    path: "/",
    element: <AppLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "monitoring", element: <MonitoringPage /> },
      { path: "storage", element: <StoragePage /> },
      { path: "processes", element: <ProcessesPage /> },
      { path: "analysis", element: <AnalysisPage /> },
      { path: "diagnose", element: <DiagnosePage /> },
      { path: "history", element: <HistoryPage /> },
      { path: "gaming", element: <GamesPage /> },
      { path: "optimizer", element: <ComingSoonPage title="Optimizer" /> },
      { path: "ai", element: <ComingSoonPage title="AI" /> },
      { path: "settings", element: <ComingSoonPage title="Settings" /> },
      { path: "*", element: <ComingSoonPage title="Page not found" /> },
    ],
  },
]);