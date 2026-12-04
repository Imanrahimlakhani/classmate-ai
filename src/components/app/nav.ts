import {
  BookOpen,
  Home,
  LineChart,
  NotebookPen,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type AppNavItem = {
  href: string;
  label: string;
  emoji: string;
  icon: LucideIcon;
};

export const APP_NAV: AppNavItem[] = [
  { href: "/app", label: "Home", emoji: "🏠", icon: Home },
  { href: "/learning", label: "My Learning", emoji: "📚", icon: BookOpen },
  { href: "/worksheets", label: "Worksheets", emoji: "📝", icon: NotebookPen },
  { href: "/progress", label: "Progress", emoji: "📈", icon: LineChart },
  { href: "/settings", label: "Settings", emoji: "⚙️", icon: Settings },
];
