"use client";

import { useEffect, useState } from "react";
import { AppSidebar } from "@/components/app/AppSidebar";
import { AppTopBar } from "@/components/app/AppTopBar";
import { MobileTabBar } from "@/components/app/MobileTabBar";
import { CommandSearch } from "@/components/app/CommandSearch";
import { OfflineBanner } from "@/components/app/OfflineBanner";

const COLLAPSE_KEY = "classmate_sidebar_collapsed";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      /* ignore */
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((c) => {
      const next = !c;
      try {
        window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  return (
    <div className="min-h-dvh flex bg-background">
      <AppSidebar collapsed={collapsed} onToggle={toggleCollapsed} />
      <div className="flex min-w-0 flex-1 flex-col">
        <OfflineBanner />
        <AppTopBar onOpenSearch={() => setSearchOpen(true)} />
        <main className="flex-1 pb-20 md:pb-8">{children}</main>
        <MobileTabBar />
      </div>
      <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
