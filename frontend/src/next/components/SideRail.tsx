import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Plus } from "@/next/components/icons";
import { NAV_ITEMS, type CreateActionId, type PageId } from "@/next/components/nav-items";
import { BOTTOM_TAB_IDS, CREATE_ACTIONS } from "@/next/components/BottomNav";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { animateLens, lensFrame, type LensBox } from "./navigationLens";

type SideRailProps = {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  onCreate: (action: CreateActionId) => void;
};

/**
 * Desktop "+" button (bottom right) and its menu. The floating rail of sections only shows on
 * tablets in landscape that chose "Barra superior" in Perfil; otherwise the Sidebar navigates.
 */
function SideRail({ currentPage, onNavigate, onCreate }: SideRailProps) {
  const { user } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const railRef = useRef<HTMLElement>(null);
  const lensRef = useRef<HTMLSpanElement>(null);
  const activeTabRef = useRef<HTMLButtonElement>(null);
  const lastRectRef = useRef<LensBox | null>(null);

  useLayoutEffect(() => {
    const lens = lensRef.current;
    const tab = activeTabRef.current;
    if (!lens) return undefined;

    function align(animate: boolean) {
      if (!lens) return;
      if (!tab?.offsetWidth) {
        lens.getAnimations().forEach((animation) => animation.cancel());
        lens.style.opacity = "0";
        lastRectRef.current = null;
        return;
      }
      const to = { x: tab.offsetLeft, y: tab.offsetTop, w: tab.offsetWidth };
      const from = lastRectRef.current;
      if (from && from.x === to.x && from.y === to.y && from.w === to.w) return;
      lens.getAnimations().forEach((animation) => animation.cancel());
      Object.assign(lens.style, lensFrame(to), { opacity: "1" });
      lens.style.height = `${tab.offsetHeight}px`;
      lastRectRef.current = to;
      if (animate) animateLens(lens, from, to);
    }

    align(true);
    const observer = new ResizeObserver(() => align(false));
    if (railRef.current) observer.observe(railRef.current);
    if (tab) observer.observe(tab);
    return () => observer.disconnect();
  }, [currentPage, user?.role]);

  const allowed = NAV_ITEMS.filter((item) => !item.roles || (user != null && item.roles.includes(user.role)));
  const items = BOTTOM_TAB_IDS.map((id) => allowed.find((item) => item.id === id)).filter((item): item is NonNullable<typeof item> => item !== undefined);
  const createActions = CREATE_ACTIONS.filter((item) => !item.roles || (user != null && item.roles.includes(user.role)));

  useEffect(() => {
    if (!createOpen) return undefined;
    menuRef.current?.querySelector("button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCreateOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [createOpen]);

  return (
    <>
      <nav
        ref={railRef}
        aria-label="Navegación principal"
        className="glass fixed right-6 bottom-[calc(env(safe-area-inset-bottom)+6rem)] z-30 hidden flex-col items-center gap-1 rounded-full p-1.5 top-nav:flex top-nav:top-6 top-nav:right-auto top-nav:bottom-auto top-nav:left-1/2 top-nav:-translate-x-1/2 top-nav:flex-row"
      >
        <span ref={lensRef} aria-hidden="true" className="glass-lens pointer-events-none absolute top-0 left-0 rounded-full opacity-0" />
        {items.map(({ id, icon: Icon, label }) => {
          const isActive = currentPage === id;
          return (
            <button
              ref={isActive ? activeTabRef : undefined}
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-label={label}
              title={label}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative flex size-11 items-center justify-center rounded-full top-nav:w-20 top-nav:flex-col top-nav:gap-0.5 text-[11px] font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive ? "text-primary" : "text-foreground"
              )}
            >
              <Icon className="size-5 shrink-0" weight={isActive ? "fill" : "regular"} />
              <span className="hidden top-nav:inline">{label}</span>
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={() => setCreateOpen((open) => !open)}
        aria-label={createOpen ? "Cerrar menú de crear" : "Crear"}
        aria-haspopup="menu"
        aria-expanded={createOpen}
        className="glass-tint fixed right-6 bottom-[calc(env(safe-area-inset-bottom)+1.5rem)] z-40 hidden size-14 items-center justify-center rounded-full transition-transform duration-300 ease-[cubic-bezier(0.34,1.45,0.5,1)] outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-90 lg:flex"
      >
        <Plus
          className={cn("size-7 transition-transform duration-300 ease-[cubic-bezier(0.34,1.45,0.5,1)]", createOpen && "rotate-45")}
          weight="bold"
        />
      </button>

      {/* "+" menu: grows up out of the button. */}
      <div
        aria-hidden={!createOpen}
        onClick={() => setCreateOpen(false)}
        className={cn(
          "fixed inset-0 z-30 hidden bg-black/10 backdrop-blur-[2px] transition-opacity duration-200 lg:block dark:bg-black/30",
          createOpen ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      />
      <div
        ref={menuRef}
        role="menu"
        aria-label="Crear"
        aria-hidden={!createOpen}
        className={cn(
          "glass fixed right-6 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] max-h-[calc(100vh-7.5rem)] overflow-y-auto overscroll-contain supports-[height:100svh]:max-h-[calc(100svh-7.5rem)] z-50 hidden w-72 origin-bottom-right rounded-3xl p-2 transition-[scale,opacity,translate] lg:block",
          createOpen
            ? "translate-y-0 scale-100 opacity-100 duration-[420ms] ease-[cubic-bezier(0.34,1.3,0.5,1)]"
            : "pointer-events-none translate-y-3 scale-[0.4] opacity-0 duration-200 ease-in"
        )}
      >
        {createActions.map(({ action, icon: Icon, label, description }, index) => (
          <button
            key={action}
            type="button"
            role="menuitem"
            tabIndex={createOpen ? 0 : -1}
            onClick={() => {
              setCreateOpen(false);
              onCreate(action);
            }}
            style={{ transitionDelay: createOpen ? `${60 + index * 35}ms` : "0ms" }}
            className={cn(
              "flex min-h-14 w-full items-center gap-3 rounded-2xl px-2.5 text-left transition-[opacity,translate,background-color] duration-300 outline-none focus-visible:bg-black/5 active:bg-black/5 dark:focus-visible:bg-white/10 dark:active:bg-white/10",
              createOpen ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
            )}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-black/5 text-foreground dark:bg-white/10">
              <Icon className="size-5" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-[15px] font-medium text-foreground">{label}</span>
              <span className="truncate text-xs text-muted-foreground">{description}</span>
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

export default SideRail;
