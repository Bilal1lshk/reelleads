"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Bookmark,
  ChevronDown,
  Columns3,
  FileSpreadsheet,
  Inbox,
  LayoutGrid,
  LogOut,
  Mail,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Repeat,
  Search,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";
import { getOverview, getPendingLeads } from "@/lib/api";
import { FEATURE_AUTOPILOT, FEATURE_REVIEW_BEFORE_SAVE } from "@/lib/config";
import { useLeadsStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme-toggle";
import { PendingReviewModal } from "@/components/pending-review-modal";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  badge?: "leads" | "review";
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { href: "/", label: "Overview", icon: LayoutGrid },
      { href: "/leads", label: "Leads", icon: Users, badge: "leads" },
      { href: "/pipeline", label: "Pipeline", icon: Columns3 },
      ...(FEATURE_REVIEW_BEFORE_SAVE
        ? [{ href: "/review", label: "Review", icon: Inbox, badge: "review" as const }]
        : []),
      { href: "/saved", label: "Saved lists", icon: Bookmark },
    ],
  },
  {
    label: "Acquire",
    items: [
      { href: "/search", label: "Find leads", icon: Search },
      ...(FEATURE_AUTOPILOT
        ? [{ href: "/autopilot", label: "Autopilot", icon: Repeat }]
        : []),
      { href: "/demo", label: "Product demo", icon: Sparkles },
    ],
  },
  {
    label: "Engage",
    items: [
      { href: "/campaigns", label: "Campaigns", icon: Mail },
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Data",
    items: [{ href: "/database", label: "Import / export", icon: FileSpreadsheet }],
  },
];

const SETTINGS_NAV_ITEM: NavItem = {
  href: "/settings",
  label: "Settings",
  icon: Settings,
};

const PUBLIC_SHELL_PATHS = new Set([
  "/login",
  "/forgot-password",
  "/reset-password",
  "/unsubscribe",
]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isPublicPage = PUBLIC_SHELL_PATHS.has(pathname);
  const {
    workspaceId,
    setWorkspaceId,
    sidebarCollapsed,
    toggleSidebar,
    filters,
    setSearch,
    openReviewModal,
  } = useLeadsStore();

  const { data: meData } = useQuery<{
    user: {
      id: string;
      email: string;
      name: string;
      company?: string;
      isOwner?: boolean;
      isDemo?: boolean;
      leadLimit?: number | null;
    } | null;
  }>({
    queryKey: ["auth-me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.status === 401) {
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        router.push("/login");
        return { user: null };
      }
      if (!res.ok) return { user: null };
      return res.json();
    },
    enabled: !isPublicPage,
    staleTime: 60_000,
    retry: false,
  });

  const currentUser = meData?.user ?? null;

  React.useEffect(() => {
    if (currentUser?.id && currentUser.id !== workspaceId) {
      setWorkspaceId(currentUser.id);
    }
  }, [currentUser?.id, setWorkspaceId, workspaceId]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    queryClient.clear();
    router.push("/login");
    router.refresh();
  };

  const { data: pendingData } = useQuery({
    queryKey: ["pending-leads", workspaceId, "all"],
    queryFn: () => getPendingLeads(workspaceId),
    enabled: FEATURE_REVIEW_BEFORE_SAVE && !isPublicPage && Boolean(currentUser),
    staleTime: 15_000,
  });

  const { data: overviewData } = useQuery({
    queryKey: ["overview", workspaceId],
    queryFn: () => getOverview(workspaceId),
    enabled: !isPublicPage && Boolean(currentUser),
    staleTime: 30_000,
  });

  const pendingCount = pendingData?.total ?? 0;
  const leadsTotalCount = overviewData?.stats?.total ?? 0;

  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  React.useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pathname.startsWith("/leads")) {
      router.push("/leads");
    }
  };

  if (isPublicPage) {
    return <>{children}</>;
  }

  const initials = currentUser?.name
    ? currentUser.name
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || "")
        .join("")
    : "NL";

  const allItems = [
    ...NAV_GROUPS.flatMap((g) => g.items),
    SETTINGS_NAV_ITEM,
  ];
  const currentItem = [...allItems]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    );

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const getBadge = (item: NavItem) => {
    if (item.badge === "review") return pendingCount;
    if (item.badge === "leads") return leadsTotalCount;
    return 0;
  };

  const renderNav = (collapsed: boolean, onNavigate?: () => void) => (
    <div className="flex-1 overflow-y-auto px-3 py-4 scrollbar-thin">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="mb-5 last:mb-0">
          {!collapsed && (
            <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground/80">
              {group.label}
            </p>
          )}
          <nav className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              const count = getBadge(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    "group flex h-8 items-center gap-2.5 rounded-lg px-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                    active
                      ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[0_1px_2px_rgba(28,25,23,0.05)] ring-1 ring-sidebar-border"
                      : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-foreground",
                    collapsed && "justify-center px-0"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active
                        ? "text-foreground"
                        : "text-muted-foreground group-hover:text-foreground"
                    )}
                    strokeWidth={1.7}
                  />
                  {!collapsed && (
                    <>
                      <span className="truncate">{item.label}</span>
                      {count > 0 && (
                        <span
                          className={cn(
                            "ml-auto inline-flex min-w-[20px] items-center justify-center rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums",
                            item.badge === "review"
                              ? "bg-brand-soft text-brand"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {count}
                        </span>
                      )}
                    </>
                  )}
                  {collapsed && count > 0 && (
                    <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-brand" />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside
        aria-label="Sidebar navigation"
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:flex",
          sidebarCollapsed ? "w-[64px]" : "w-[248px]"
        )}
      >
        <div
          className={cn(
            "flex h-14 shrink-0 items-center border-b border-sidebar-border px-3",
            sidebarCollapsed ? "justify-center" : "justify-between"
          )}
        >
          {!sidebarCollapsed && (
            <Link
              href="/"
              className="flex min-w-0 items-center gap-2.5 rounded-lg px-1 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-foreground text-[12px] font-semibold text-background">
                N
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border-2 border-sidebar bg-brand" />
              </span>
              <span className="truncate text-[14px] font-semibold tracking-[-0.02em] text-foreground">
                NicheLeads
              </span>
            </Link>
          )}
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" strokeWidth={1.7} />
            ) : (
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.7} />
            )}
          </button>
        </div>

        {renderNav(sidebarCollapsed)}

        <div className="border-t border-sidebar-border p-3">
          <Link
            href={SETTINGS_NAV_ITEM.href}
            title={sidebarCollapsed ? "Settings" : undefined}
            className={cn(
              "flex h-8 items-center gap-2.5 rounded-lg px-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
              isActive(SETTINGS_NAV_ITEM.href)
                ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[0_1px_2px_rgba(28,25,23,0.05)] ring-1 ring-sidebar-border"
                : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-foreground",
              sidebarCollapsed && "justify-center px-0"
            )}
          >
            <Settings
              className={cn(
                "h-4 w-4 shrink-0",
                isActive(SETTINGS_NAV_ITEM.href)
                  ? "text-foreground"
                  : "text-muted-foreground"
              )}
              strokeWidth={1.7}
            />
            {!sidebarCollapsed && <span>Settings</span>}
          </Link>
        </div>
      </aside>

      {/* Mobile navigation */}
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="w-[270px] bg-sidebar p-0">
          <SheetHeader className="border-sidebar-border px-4">
            <SheetTitle className="flex items-center gap-2.5 text-left">
              <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-foreground text-[12px] font-semibold text-background">
                N
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border-2 border-sidebar bg-brand" />
              </span>
              NicheLeads
            </SheetTitle>
          </SheetHeader>
          <div className="flex flex-1 flex-col overflow-hidden">
            {renderNav(false, () => setMobileNavOpen(false))}
            <div className="border-t border-sidebar-border p-3">
              <Link
                href={SETTINGS_NAV_ITEM.href}
                className="flex h-9 items-center gap-2.5 rounded-lg px-2 text-[13px] font-medium text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-foreground"
              >
                <Settings className="h-4 w-4 text-muted-foreground" strokeWidth={1.7} />
                Settings
              </Link>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-md supports-[backdrop-filter]:bg-background/70 md:px-8">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground md:hidden cursor-pointer"
          >
            <Menu className="h-4.5 w-4.5" strokeWidth={1.7} />
          </button>

          <div className="hidden min-w-0 items-center gap-1.5 text-[12px] text-muted-foreground lg:flex">
            <span className="truncate">Workspace</span>
            <span className="text-border">/</span>
            <span className="truncate font-medium text-foreground">
              {currentItem?.label ?? "Overview"}
            </span>
          </div>

          <form
            onSubmit={handleGlobalSearchSubmit}
            className="relative ml-auto w-full max-w-[340px] flex-1 lg:ml-4"
          >
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.8}
            />
            <input
              ref={searchInputRef}
              type="search"
              aria-label="Global lead search"
              placeholder="Search leads..."
              value={filters.search ?? ""}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-full rounded-lg border border-border bg-card pl-8 pr-16 text-[12.5px] text-foreground shadow-[0_1px_1px_rgba(28,25,23,0.02)] placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
            />
            <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 items-center rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted-foreground sm:inline-flex">
              ⌘K
            </kbd>
          </form>

          <div className="flex shrink-0 items-center gap-1.5">
            {currentUser?.isDemo && (
              <span
                title="Demo workspace lead quota"
                className={cn(
                  "hidden sm:inline-flex items-center rounded-md border px-2 py-1 text-[11px] font-medium tabular-nums",
                  leadsTotalCount >= (currentUser.leadLimit ?? 100)
                    ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                    : "border-border bg-muted/60 text-muted-foreground"
                )}
              >
                Demo: {leadsTotalCount} / {currentUser.leadLimit ?? 100} leads
              </span>
            )}
            {pendingCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => openReviewModal(null)}
                className="hidden md:inline-flex"
              >
                <Inbox className="h-3.5 w-3.5 text-brand" strokeWidth={1.8} />
                Review
                <span className="ml-0.5 rounded bg-brand-soft px-1 py-0.5 text-[10px] font-semibold tabular-nums text-brand">
                  {pendingCount}
                </span>
              </Button>
            )}
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Account menu"
                  className="flex h-8 items-center gap-1.5 rounded-full border border-border bg-card p-0.5 pr-1.5 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer"
                >
                  <Avatar className="h-7 w-7">
                    <AvatarFallback className="bg-foreground text-[10.5px] text-background">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <ChevronDown className="h-3 w-3 text-muted-foreground" strokeWidth={2} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="normal-case tracking-normal">
                  <span className="block truncate text-[13px] font-semibold text-foreground">
                    {currentUser?.name || "Workspace"}
                  </span>
                  <span className="block truncate text-[11.5px] font-normal text-muted-foreground">
                    {currentUser?.email || "Not signed in"}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings">
                    <Settings />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/database">
                    <FileSpreadsheet />
                    Import / export
                  </Link>
                </DropdownMenuItem>
                {currentUser && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={handleLogout}
                      className="text-destructive focus:bg-destructive/10 focus:text-destructive [&_svg]:text-destructive"
                    >
                      <LogOut />
                      Sign out
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
      <PendingReviewModal />
    </div>
  );
}
