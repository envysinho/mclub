import { useEffect, useRef, useState } from "react";
import { ChatDots, ChevronRight, LogOut, Moon, RotateCcw, Search, ShieldCheck, Sun, X } from "@/next/components/icons";
import type { UserResponse } from "@/types/api";
import { NAV_ITEMS, type NavItem, type PageId } from "@/next/components/nav-items";
import { BOTTOM_TAB_IDS } from "@/next/components/BottomNav";
import { cn } from "@/lib/utils";
import { switchUiMode, UI_MODES } from "@/ui-mode";
import { Avatar, AvatarFallback, AvatarImage } from "@/next/components/ui/avatar";

function getInitials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

// Floating glass control (same material as the bottom bar).
const iconButtonClass =
  "glass inline-flex size-11 shrink-0 items-center justify-center rounded-full text-foreground transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

// Menu rows: a plain icon and the label, like the "+" menu of the bottom bar.
const menuItemClass =
  "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] text-foreground transition-[opacity,translate,background-color] duration-300 outline-none focus-visible:bg-black/5 active:bg-black/5 dark:focus-visible:bg-white/10 dark:active:bg-white/10";

/**
 * Avatar button + glass menu that grows out of it (same spring and stagger as the
 * bottom bar's "+" menu). Below lg it also lists the sections that are not in the bar.
 */
type SupportMenu = { unread: number; onOpen: () => void };

type ProfileMenuProps = {
  userName: string;
  subtitle?: string;
  avatar?: string;
  sections: NavItem[];
  currentPage?: PageId;
  onNavigate?: (page: PageId) => void;
  onLogout?: () => void;
  support?: SupportMenu;
};

function ProfileMenu({ userName, subtitle, avatar, sections, currentPage, onNavigate, onLogout, support }: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    menuRef.current?.querySelector("button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const run = (action?: () => void) => {
    setOpen(false);
    action?.();
  };

  let itemIndex = 0;
  // Each row enters a little after the previous one.
  const itemProps = () => {
    const index = itemIndex++;
    return {
      role: "menuitem" as const,
      tabIndex: open ? 0 : -1,
      style: { transitionDelay: open ? `${60 + index * 30}ms` : "0ms" },
    };
  };
  const itemState = open ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label="Menú de usuario"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "relative z-50 flex shrink-0 items-center rounded-full transition-transform duration-300 ease-[cubic-bezier(0.34,1.45,0.5,1)] outline-none active:scale-90 focus-visible:ring-2 focus-visible:ring-ring",
          open && "scale-95"
        )}
      >
        <Avatar className="size-11">
          {avatar && <AvatarImage src={avatar} alt="" />}
          <AvatarFallback className="bg-tone-2 text-sm font-medium text-tone-2-foreground">
            {getInitials(userName)}
          </AvatarFallback>
        </Avatar>
        {(support?.unread ?? 0) > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 size-3.5 rounded-full bg-ios-red ring-2 ring-background"
          />
        )}
      </button>

      {/* Kept mounted so it can animate in and out. */}
      <div
        aria-hidden={!open}
        onClick={() => setOpen(false)}
        className={cn(
          "fixed inset-0 z-40 bg-black/10 backdrop-blur-[2px] transition-opacity duration-200 dark:bg-black/30",
          open ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      />
      <div
        ref={menuRef}
        role="menu"
        aria-label="Menú de usuario"
        aria-hidden={!open}
        className={cn(
          "glass fixed top-[4.25rem] right-4 z-50 max-h-[calc(100dvh-5.5rem)] w-64 max-w-[calc(100vw-2rem)] origin-top-right overflow-y-auto overscroll-contain rounded-[1.6rem] p-1.5 transition-[scale,opacity,translate] sm:top-[4.75rem] sm:right-6 lg:right-8",
          open
            ? "translate-y-0 scale-100 opacity-100 duration-[420ms] ease-[cubic-bezier(0.34,1.3,0.5,1)]"
            : "pointer-events-none -translate-y-3 scale-[0.4] opacity-0 duration-200 ease-in"
        )}
      >
        <button
          type="button"
          role="menuitem"
          tabIndex={open ? 0 : -1}
          disabled={!onNavigate}
          onClick={() => run(() => onNavigate?.("profile"))}
          aria-label={`Ver perfil de ${userName}`}
          className={cn(
            "flex w-full items-center gap-3 rounded-xl px-2.5 pt-1.5 pb-2 text-left transition-[opacity,translate,background-color] duration-300 outline-none focus-visible:bg-black/5 active:bg-black/5 disabled:cursor-default dark:focus-visible:bg-white/10 dark:active:bg-white/10",
            itemState
          )}
          style={{ transitionDelay: open ? "40ms" : "0ms" }}
        >
          <Avatar className="size-10">
            {avatar && <AvatarImage src={avatar} alt="" />}
            <AvatarFallback className="bg-tone-2 text-sm font-medium text-tone-2-foreground">
              {getInitials(userName)}
            </AvatarFallback>
          </Avatar>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[15px] font-semibold text-foreground">{userName}</span>
            {subtitle && <span className="truncate text-xs text-muted-foreground">{subtitle}</span>}
          </span>
          {onNavigate && <ChevronRight className="ml-auto size-4 shrink-0 text-muted-foreground/70" weight="bold" />}
        </button>

        {sections.length > 0 && (
          // On computers the Sidebar already lists every section.
          <div className="border-t border-foreground/10 pt-1 lg:hidden top-nav:block">
            {sections.map(({ id, icon: Icon, label }) => {
              const isCurrent = currentPage === id;
              return (
                <button
                  key={id}
                  type="button"
                  {...itemProps()}
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={() => run(() => onNavigate?.(id))}
                  className={cn(menuItemClass, itemState, isCurrent && "font-semibold text-primary")}
                >
                  <Icon className="size-5 shrink-0" weight={isCurrent ? "fill" : "regular"} />
                  {label}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-1 border-t border-foreground/10 pt-1">
          <button
            type="button"
            {...itemProps()}
            onClick={() => run(() => switchUiMode(UI_MODES.classic))}
            className={cn(menuItemClass, itemState)}
          >
            <RotateCcw className="size-5 shrink-0" />
            Interfaz clásica
          </button>
        </div>

        {support && (
          <div className="mt-1 border-t border-foreground/10 pt-1">
            <button
              type="button"
              {...itemProps()}
              onClick={() => run(support.onOpen)}
              className={cn(menuItemClass, itemState)}
            >
              <ChatDots className="size-5 shrink-0" />
              Soporte
              {support.unread > 0 && (
                <span
                  aria-label={`${support.unread} sin leer`}
                  className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-ios-red px-1.5 text-[11px] font-semibold text-white tabular-nums"
                >
                  {support.unread}
                </span>
              )}
            </button>
          </div>
        )}

        {onLogout && (
          <div className="mt-1 border-t border-foreground/10 pt-1">
            <button
              type="button"
              {...itemProps()}
              onClick={() => run(onLogout)}
              className={cn(menuItemClass, itemState, "text-ios-red")}
            >
              <LogOut className="size-5 shrink-0" />
              Cerrar sesión
            </button>
          </div>
        )}
      </div>
    </>
  );
}

type AppHeaderProps = {
  title: string;
  isDark: boolean;
  onToggleTheme: () => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  showSearch?: boolean;
  isImpersonating?: boolean;
  impersonator?: UserResponse | null;
  user?: UserResponse | null;
  onLogout?: () => void;
  onStopImpersonation?: () => void;
  currentPage?: PageId;
  onNavigate?: (page: PageId) => void;
  support?: SupportMenu;
};

function AppHeader({
  title,
  isDark,
  onToggleTheme,
  searchValue = "",
  onSearchChange,
  showSearch = false,
  isImpersonating = false,
  impersonator,
  user,
  onLogout,
  onStopImpersonation,
  currentPage,
  onNavigate,
  support,
}: AppHeaderProps) {
  const impersonatorName = impersonator?.name || impersonator?.username || "sudo";
  const userName = user?.name || user?.username || "usuario";
  // Below lg the sidebar is replaced by the bottom bar; the sections that don't fit
  // in the bar are reachable from this menu.
  const menuSections = onNavigate
    ? NAV_ITEMS.filter(
        (item) => !BOTTOM_TAB_IDS.includes(item.id) && (!item.roles || (user != null && item.roles.includes(user.role)))
      )
    : [];

  return (
    <header className="flex shrink-0 items-center gap-2 px-4 pt-4 pb-2 sm:gap-3 sm:px-6 sm:pt-6 lg:px-8">
      {/* No visible page title (product decision): keep it for screen readers. */}
      <h1 className="sr-only">{title}</h1>

      {showSearch && (
        // iOS-style search field: takes the row; theme + profile sit at its right.
        // text-base (16px) on purpose: smaller text makes iOS Safari zoom in on focus.
        <div role="search" className="desktop-search-alignment relative min-w-0 flex-1 lg:ml-[max(0px,calc((100%+4rem-1400px)/2))] lg:max-w-[calc(min(50%,668px)-15rem)]">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={searchValue}
            onChange={(event) => onSearchChange?.(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") onSearchChange?.("");
            }}
            placeholder="Buscar cliente o producto"
            aria-label="Buscar cliente o producto"
            enterKeyHint="search"
            className="h-11 w-full rounded-2xl bg-foreground/[0.06] pr-11 pl-11 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:bg-foreground/[0.08] focus-visible:ring-2 focus-visible:ring-ring/50 [&::-webkit-search-cancel-button]:hidden"
          />
          {searchValue && (
            <button
              type="button"
              aria-label="Limpiar búsqueda"
              onClick={() => onSearchChange?.("")}
              className="absolute top-1/2 right-3 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-full bg-muted-foreground/40 text-background transition-transform active:scale-90"
            >
              <X className="size-3.5" weight="bold" />
            </button>
          )}
        </div>
      )}
      {!showSearch && <div className="flex-1" />}

      <div className="ml-auto flex shrink-0 items-center gap-2">

        {isImpersonating && (
          <div className="glass flex h-11 shrink-0 items-center gap-2 rounded-full pr-1 pl-3 text-xs text-amber-700 dark:text-amber-200">
            <ShieldCheck className="size-4 shrink-0" />
            <span className="hidden max-w-48 truncate sm:inline">
              {impersonatorName} como {userName}
            </span>
            <button
              type="button"
              onClick={onStopImpersonation}
              aria-label="Volver a sudo"
              title="Volver a sudo"
              className="inline-flex size-8 items-center justify-center rounded-full transition-colors hover:bg-amber-500/20"
            >
              <LogOut className="size-3.5" />
            </button>
          </div>
        )}

        <button
          type="button"
          aria-label={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
          title={isDark ? "Modo claro" : "Modo oscuro"}
          onClick={onToggleTheme}
          className={iconButtonClass}
        >
          {isDark ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>

        {user && (
          <ProfileMenu
            userName={userName}
            subtitle={user.username ? `@${user.username}` : ""}
            avatar={user.avatar}
            sections={menuSections}
            currentPage={currentPage}
            onNavigate={onNavigate}
            onLogout={onLogout}
            support={support}
          />
        )}
      </div>

    </header>
  );
}

export default AppHeader;
