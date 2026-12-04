"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Coins,
  HelpCircle,
  LogOut,
  Search,
  Settings,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

export function AppTopBar({
  onOpenSearch,
}: {
  onOpenSearch?: () => void;
}) {
  const { profile, user, credits, preferredLanguage, setPreferredLanguageLocal, signOut } =
    useAuth();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const name =
    profile?.profile?.nickname ||
    profile?.displayName ||
    user?.displayName ||
    user?.email?.split("@")[0] ||
    "Learner";

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenSearch?.();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onOpenSearch]);

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-surface/90 backdrop-blur-md">
      <div className="flex h-14 items-center gap-3 px-3 sm:px-5">
        <button
          type="button"
          onClick={() => onOpenSearch?.()}
          className={cn(
            "hidden sm:flex flex-1 max-w-md items-center gap-2 rounded-[var(--radius-control)] border border-border bg-background px-3 py-2 text-sm text-foreground-muted",
            "hover:border-border-strong",
          )}
        >
          <Search className="h-4 w-4" aria-hidden />
          <span className="flex-1 text-left">Search lessons…</span>
          <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-medium">
            ⌘K
          </kbd>
        </button>

        <div className="ml-auto flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="sm:hidden"
            onClick={() => onOpenSearch?.()}
            aria-label="Search"
          >
            <Search className="h-4 w-4" />
          </Button>

          <button
            type="button"
            onClick={() =>
              setPreferredLanguageLocal(
                preferredLanguage === "en" ? "ur" : "en",
              )
            }
            className="rounded-[var(--radius-control)] border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground-muted hover:bg-background"
            aria-label="Toggle language"
          >
            {preferredLanguage === "ur" ? "اردو" : "EN"}
          </button>

          <Link href="/credits" aria-label="Credits">
            <Badge variant="default" className="gap-1.5 py-1.5 px-3 hover:opacity-90">
              <Coins className="h-3.5 w-3.5" aria-hidden />
              {credits}
            </Badge>
          </Link>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface py-1 pl-1 pr-2.5 hover:bg-background"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <Avatar
                name={name}
                src={profile?.photoURL || user?.photoURL}
                size="sm"
              />
              <span className="hidden lg:inline max-w-[100px] truncate text-sm font-medium">
                {name}
              </span>
            </button>
            {menuOpen ? (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-52 rounded-[var(--radius-card)] border border-border bg-surface p-1.5 shadow-[var(--shadow-card)]"
              >
                <MenuItem
                  icon={<UserRound className="h-4 w-4" />}
                  label="Profile"
                  onClick={() => {
                    setMenuOpen(false);
                    router.push("/settings");
                  }}
                />
                <MenuItem
                  icon={<Coins className="h-4 w-4" />}
                  label="Credits"
                  onClick={() => {
                    setMenuOpen(false);
                    router.push("/credits");
                  }}
                />
                <MenuItem
                  icon={<Settings className="h-4 w-4" />}
                  label="Settings"
                  onClick={() => {
                    setMenuOpen(false);
                    router.push("/settings");
                  }}
                />
                <MenuItem
                  icon={<HelpCircle className="h-4 w-4" />}
                  label="Help"
                  onClick={() => {
                    setMenuOpen(false);
                    window.open("mailto:hello@classmate.ai", "_blank");
                  }}
                />
                <MenuItem
                  icon={<LogOut className="h-4 w-4" />}
                  label="Log out"
                  danger
                  onClick={async () => {
                    setMenuOpen(false);
                    await signOut();
                    router.push("/login");
                  }}
                />
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-sm",
        danger
          ? "text-danger hover:bg-danger-soft"
          : "text-foreground hover:bg-background",
      )}
    >
      {icon}
      {label}
    </button>
  );
}
