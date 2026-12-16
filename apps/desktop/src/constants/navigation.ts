import {
  LayoutDashboard,
  Activity,
  HardDrive,
  FolderKanban,
  Gamepad2,
  Wrench,
  Bot,
  Settings,
  ShieldAlert,
  Stethoscope,
  HeartPulse,
  History,
} from "lucide-react";


export const navigation = [
  {
    title: "Dashboard",
    icon: LayoutDashboard,
    href: "/",
  },
  {
    title: "Monitoring",
    icon: Activity,
    href: "/monitoring",
  },
  {
  title: "Storage",
  icon: HardDrive,
  href: "/storage",
  },
  {
    title: "Processes",
    icon: FolderKanban,
    href: "/processes",
  },
  {
    title: "Analysis",
    href: "/analysis",
    icon: ShieldAlert,
  },
  {
    title: "Diagnose",
    icon: HeartPulse,
    href: "/diagnose",
  },
  {
    title: "History",
    icon: History,
    href: "/history",
  },
  {
    title: "Diagnostics (dev)",
    icon: Stethoscope,
    href: "/diagnostics",
  },
  {
    title: "Gaming",
    icon: Gamepad2,
    href: "/gaming",
  },
  {
    title: "Optimizer",
    icon: Wrench,
    href: "/optimizer",
  },
  {
    title: "AI",
    icon: Bot,
    href: "/ai",
  },
  {
    title: "Settings",
    icon: Settings,
    href: "/settings",
  },
];