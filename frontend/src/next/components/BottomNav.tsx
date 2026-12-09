import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { LayoutGrid, PackagePlus, Plus, RefreshCw, ShoppingCart, UserPlus, type AppIcon } from "@/next/components/icons";
import { NAV_ITEMS, type CreateActionId, type PageId } from "@/next/components/nav-items";
import { useAuth } from "@/contexts/AuthContext";
import { animateLens, lensFrame, type LensBox } from "./navigationLens";
import { cn } from "@/lib/utils";

// Sections pinned to the bar. The rest of the sections live in the avatar menu (AppHeader).
export const BOTTOM_TAB_IDS: PageId[] = ["dashboard", "clients", "products", "validation"];
const TAB_LABELS: Partial<Record<PageId, string>> = { validation: "Acceso" };

// Actions of the "+" button. `action` is handled by App (navigate + open the right form).
export type CreateAction = {
  action: CreateActionId;
  icon: AppIcon;
  label: string;
  description: string;
  roles?: readonly string[];
};

export const CREATE_ACTIONS: CreateAction[] = [
  { action: "sale", icon: ShoppingCart, label: "Nueva venta", description: "Membresía o producto" },
  {
    action: "newClient",
    icon: UserPlus,
    label: "Nuevo cliente",
    description: "Registrar datos del cliente",
    roles: ["SUDO", "ADMIN"],
  },
  {
    action: "newProduct",
    icon: PackagePlus,
    label: "Nuevo producto",
    description: "Agregar al catálogo",
    roles: ["SUDO", "ADMIN"],
  },
  {
    action: "renew",
    icon: RefreshCw,
    label: "Renovar membresía",
    description: "Elige al cliente en la lista",
    roles: ["SUDO", "ADMIN", "USER"],
  },
];

// The bar tucks into a circle after this long without touching the screen.
const IDLE_MS = 5000;
// Scrolling this far down tucks it at once; scrolling up brings it back (like Safari).
const SCROLL_DELTA_PX = 48;
// Below this width the bar must always be on screen (the desktop rail takes over from here).
const BAR_MAX_WIDTH = 1024;

/** Where the visible part of the page is, in layout-viewport coordinates. */
function visibleArea() {
  const vv = window.visualViewport;
  return vv
    ? { left: vv.offsetLeft, top: vv.offsetTop, width: vv.width, height: vv.height }
    : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
}

/**
 * Safety net for odd tablet browsers: if the bar should be showing but is not on screen
 * (hidden by a misread media query, or anchored below the visible area), pin it with
 * plain inline styles to the bottom of what the person actually sees.
 */
function useGuaranteedBar(navRef: RefObject<HTMLElement | null>) {
  const [pin, setPin] = useState<{ left: number; top: number; width: number } | null>(null);
  const forcedRef = useRef(false);

  useEffect(() => {
    const place = () => {
      const area = visibleArea();
      setPin({ left: area.left, top: area.top + area.height, width: area.width });
    };
    const check = () => {
      if (window.innerWidth >= BAR_MAX_WIDTH) {
        forcedRef.current = false;
        setPin(null);
        return;
      }
      if (forcedRef.current) {
        place();
        return;
      }
      const nav = navRef.current;
      if (!nav) return;
      const rect = nav.getBoundingClientRect();
      const shown = window.getComputedStyle(nav).display !== "none" && rect.height > 0;
      let onScreen = rect.top >= -1 && rect.bottom <= window.innerHeight + 2;
      // Below the visible area: only judged at normal zoom and with no keyboard open, so a
      // pinch-zoom or typing on a normal phone never triggers this.
      const vv = window.visualViewport;
      const typing = document.activeElement?.matches("input, textarea, select, [contenteditable='true']");
      if (onScreen && vv && Math.abs(vv.scale - 1) < 0.01 && !typing) {
        onScreen = rect.bottom <= vv.offsetTop + vv.height + 2;
      }
      if (shown && onScreen) return;
      forcedRef.current = true;
      document.documentElement.dataset.barForced = "1";
      place();
    };

    check();
    const late = window.setTimeout(check, 800);
    const vv = window.visualViewport;
    window.addEventListener("resize", check);
    window.addEventListener("orientationchange", check);
    vv?.addEventListener("resize", check);
    vv?.addEventListener("scroll", check);
    return () => {
      window.clearTimeout(late);
      window.removeEventListener("resize", check);
      window.removeEventListener("orientationchange", check);
      vv?.removeEventListener("resize", check);
      vv?.removeEventListener("scroll", check);
    };
  }, [navRef]);

  return pin;
}

/**
 * Floating bottom navigation for phones and tablets in portrait (< lg).
 * A glass pill with the main sections plus a detached round "+" (create) button,
 * in the style of the iOS 26 tab bar: a single glass "lens" marks the active tab,
 * glides (and stretches) between tabs, and follows the finger when dragged across
 * the bar; releasing selects the tab under the finger. Desktop keeps the sidebar.
 */
type BottomNavProps = {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  onCreate: (action: CreateActionId) => void;
};

function BottomNav({ currentPage, onNavigate, onCreate }: BottomNavProps) {
  const { user } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const pillRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const pin = useGuaranteedBar(navRef);
  // Only used by the safety net above; normally both stay undefined and nothing changes.
  const pinnedStyle: CSSProperties | undefined = pin
    ? {
        display: "flex",
        position: "fixed",
        left: `${pin.left}px`,
        top: `${pin.top}px`,
        right: "auto",
        bottom: "auto",
        width: `${pin.width}px`,
        transform: "translateY(-100%)",
        zIndex: 40,
      }
    : undefined;
  const pinnedMenuStyle: CSSProperties | undefined = pin
    ? {
        display: "block",
        top: `${pin.top}px`,
        bottom: "auto",
        right: `${Math.max(0, window.innerWidth - pin.left - pin.width) + 12}px`,
        transform: `translateY(calc(-100% - ${window.innerWidth >= 640 ? "5.75rem" : "4.5rem"}))`,
      }
    : undefined;
  const lensRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastRectRef = useRef<LensBox | null>(null); // where the lens is drawn right now
  const dragRef = useRef<{ pointerId: number; startX: number; moved: boolean; index: number } | null>(null); // while dragging

  const items = NAV_ITEMS.filter((item) => !item.roles || (user != null && item.roles.includes(user.role)));
  const tabs = BOTTOM_TAB_IDS.map((id) => items.find((item) => item.id === id))
    .filter((item): item is NonNullable<typeof item> => item !== undefined)
    .map((item) => ({ ...item, label: TAB_LABELS[item.id] ?? item.label }));
  const createActions = CREATE_ACTIONS.filter((item) => !item.roles || (user != null && item.roles.includes(user.role)));
  // When the current page is not one of the tabs (e.g. Caja, opened from the avatar menu) the lens hides.
  const activeIndex = tabs.findIndex((tab) => tab.id === currentPage);
  const highlightedIndex = dragIndex ?? activeIndex;

  const activate = (index: number) => {
    const tab = tabs[index];
    if (!tab) return;
    setCreateOpen(false);
    onNavigate(tab.id);
  };

  const expand = () => setCollapsed(false);

  // Tuck the bar away after a while without activity, and when scrolling down.
  useEffect(() => {
    if (createOpen) {
      clearTimeout(idleTimerRef.current);
      return undefined;
    }

    const restartIdle = () => {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        if (!dragRef.current) setCollapsed(true);
      }, IDLE_MS);
    };

    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y - lastY > SCROLL_DELTA_PX) {
        setCollapsed(true);
        lastY = y;
      } else if (lastY - y > SCROLL_DELTA_PX || y <= 0) {
        setCollapsed(false);
        lastY = y;
      }
      restartIdle();
    };

    if (!collapsed) restartIdle();
    window.addEventListener("pointerdown", restartIdle, { passive: true });
    window.addEventListener("keydown", restartIdle);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(idleTimerRef.current);
      window.removeEventListener("pointerdown", restartIdle);
      window.removeEventListener("keydown", restartIdle);
      window.removeEventListener("scroll", onScroll);
    };
  }, [collapsed, createOpen]);

  const runCreate = (action: CreateActionId) => {
    setCreateOpen(false);
    onCreate(action);
  };

  // Close the "+" menu with Escape and move focus into it when it opens.
  const createMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!createOpen) return undefined;
    createMenuRef.current?.querySelector("button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCreateOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [createOpen]);

  const tabRect = (index: number): LensBox | null => {
    const el = tabRefs.current[index];
    return el ? { x: el.offsetLeft, w: el.offsetWidth } : null;
  };

  const drawLens = (rect: LensBox | null) => {
    const lens = lensRef.current;
    if (!lens || !rect) return;
    Object.assign(lens.style, lensFrame(rect));
    lastRectRef.current = rect;
  };

  // Glide the lens from where it is to `to`, stretching in the middle of the trip.
  const settle = useCallback((to: LensBox | null) => {
    const lens = lensRef.current;
    const from = lastRectRef.current;
    if (!lens || !to) return;
    lens.getAnimations().forEach((animation) => animation.cancel());
    lens.style.opacity = "1";
    drawLens(to);
    animateLens(lens, from, to);
  }, []);

  // Move the lens whenever the active tab changes.
  useLayoutEffect(() => {
    if (dragRef.current) return;
    if (activeIndex < 0) {
      if (lensRef.current) lensRef.current.style.opacity = "0";
      lastRectRef.current = null;
      return;
    }
    settle(tabRect(activeIndex));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, tabs.length, settle]);

  // Keep the lens aligned when the bar really changes size (rotation, resize).
  // Registered once: ResizeObserver fires on observe(), and re-registering on every
  // tab change used to cancel the glide animation and snap the lens into place.
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;

  useEffect(() => {
    const pill = pillRef.current;
    if (!pill || typeof ResizeObserver === "undefined") return undefined;
    let lastWidth = pill.offsetWidth;
    const observer = new ResizeObserver(() => {
      const width = pill.offsetWidth;
      if (width === lastWidth) return;
      lastWidth = width;
      const index = activeIndexRef.current;
      if (dragRef.current || index < 0) return;
      const running = lensRef.current?.getAnimations() ?? [];
      if (running.length > 0) {
        // Don't cut a glide short: realign once it finishes.
        Promise.all(running.map((animation) => animation.finished))
          .then(() => drawLens(tabRect(activeIndexRef.current)))
          .catch(() => {});
        return;
      }
      drawLens(tabRect(index));
    });
    observer.observe(pill);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Drag the lens with the finger (or mouse) ---------------------------------

  const nearestIndex = (lensCenter: number) => {
    let best = 0;
    let bestDistance = Infinity;
    tabs.forEach((_, index) => {
      const rect = tabRect(index);
      if (!rect) return;
      const distance = Math.abs(rect.x + rect.w / 2 - lensCenter);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    return best;
  };

  const followPointer = (clientX: number) => {
    const pill = pillRef.current;
    const first = tabRect(0);
    const last = tabRect(tabs.length - 1);
    if (!pill || !first || !last) return;
    const width = lastRectRef.current?.w ?? first.w;
    const left = clientX - pill.getBoundingClientRect().left - width / 2;
    const x = Math.min(Math.max(left, first.x), last.x + last.w - width);
    drawLens({ x, w: width });
    const index = nearestIndex(x + width / 2);
    if (dragRef.current && dragRef.current.index !== index) {
      dragRef.current.index = index;
      setDragIndex(index);
    }
  };

  const DRAG_THRESHOLD_PX = 6;

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (collapsed || event.button !== 0 || !tabs.length || !pillRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const relativeX = event.clientX - pillRef.current.getBoundingClientRect().left;
    const index = nearestIndex(relativeX);
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, moved: false, index };
    setDragIndex(index);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved) {
      if (Math.abs(event.clientX - drag.startX) < DRAG_THRESHOLD_PX) return;
      // Start dragging: the lens grows and follows the finger.
      drag.moved = true;
      const lens = lensRef.current;
      if (lens) {
        lens.getAnimations().forEach((animation) => animation.cancel());
        lens.style.opacity = "1";
        lens.classList.add("is-pressed");
      }
    }
    followPointer(event.clientX);
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragIndex(null);
    lensRef.current?.classList.remove("is-pressed");
    const index = drag.index;
    if (commit && index !== null && index !== activeIndex) {
      activate(index); // the layout effect glides the lens to the new tab
      return;
    }
    if (activeIndex >= 0) settle(tabRect(activeIndex));
    else if (lensRef.current) lensRef.current.style.opacity = "0";
  };

  // Rendered straight into <body> so no ancestor can change what "fixed" is relative to.
  return createPortal(
    <>
      <nav
        ref={navRef}
        style={pinnedStyle}
        aria-label="Navegación principal"
        className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-2.5 px-4 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] sm:gap-3 sm:px-3 sm:pb-[calc(env(safe-area-inset-bottom)+0.75rem)] lg:hidden"
      >
        <div
          ref={pillRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => endDrag(event, true)}
          onPointerCancel={(event) => endDrag(event, false)}
          className={cn(
            "glass relative flex h-(--bar-h) min-w-0 shrink-0 touch-none items-center gap-0.5 overflow-hidden rounded-full p-1 select-none [--bar-h:3.5rem] sm:gap-1 sm:p-1.5 sm:[--bar-h:4.25rem]",
            "transition-[width] duration-[560ms] ease-[cubic-bezier(0.34,1.2,0.5,1)] motion-reduce:duration-0",
            collapsed && "cursor-pointer"
          )}
          // Width as a length on both ends so the browser can animate between them.
          style={{ width: collapsed ? "var(--bar-h)" : "calc(100% - var(--bar-h) - 0.625rem)" }}
        >
          {/* Collapsed: a circle with the current section; tap to bring the bar back. */}
          {(() => {
            const CollapsedIcon = tabs[activeIndex]?.icon ?? LayoutGrid;
            return (
              <button
                type="button"
                onClick={expand}
                tabIndex={collapsed ? 0 : -1}
                aria-hidden={!collapsed}
                aria-label="Mostrar navegación"
                className={cn(
                  "absolute inset-0 z-20 flex items-center justify-center rounded-full text-primary transition-[opacity,scale] duration-300 outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-90",
                  collapsed ? "scale-100 opacity-100 delay-150" : "pointer-events-none scale-50 opacity-0"
                )}
              >
                <CollapsedIcon className="size-6 sm:size-7" weight="fill" />
              </button>
            );
          })()}
          <span
            ref={lensRef}
            aria-hidden="true"
            className={cn(
              "glass-lens pointer-events-none absolute top-1 bottom-1 left-0 rounded-full sm:top-1.5 sm:bottom-1.5",
              collapsed && "invisible"
            )}
            style={{ opacity: 0 }}
          />
          {tabs.map(({ id, icon: Icon, label }, index) => {
            const isHighlighted = index === highlightedIndex;
            return (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                // Pointer taps are handled by the pill; this only serves the keyboard.
                onClick={(event) => {
                  if (event.detail === 0) activate(index);
                }}
                aria-label={label}
                aria-current={index === activeIndex ? "page" : undefined}
                tabIndex={collapsed ? -1 : 0}
                aria-hidden={collapsed}
                className={cn(
                  "relative z-10 flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[10px] font-medium sm:min-h-14 sm:text-[11px] transition-[color,opacity,scale] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isHighlighted ? "text-primary" : "text-foreground",
                  collapsed ? "pointer-events-none scale-75 opacity-0" : "scale-100 opacity-100 delay-150"
                )}
              >
                <Icon className="size-[1.35rem] shrink-0 sm:size-6" weight={isHighlighted ? "fill" : "regular"} />
                <span className="max-w-full truncate">{label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen((open) => !open)}
          aria-label={createOpen ? "Cerrar menú de crear" : "Crear"}
          title="Crear"
          aria-haspopup="menu"
          aria-expanded={createOpen}
          className="glass-tint flex size-14 shrink-0 items-center justify-center rounded-full sm:size-[4.25rem] transition-transform duration-300 ease-[cubic-bezier(0.34,1.45,0.5,1)] outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-90"
        >
          <Plus
            className={cn(
              "size-6 transition-transform duration-300 sm:size-7 ease-[cubic-bezier(0.34,1.45,0.5,1)]",
              createOpen && "rotate-45"
            )}
            weight="bold"
          />
        </button>
      </nav>

      {/* "+" menu: grows up out of the button (iOS context-menu style). Kept mounted to animate. */}
      <div
        aria-hidden={!createOpen}
        onClick={() => setCreateOpen(false)}
        style={pin ? { display: "block" } : undefined}
        className={cn(
          "fixed inset-0 z-30 bg-black/10 backdrop-blur-[2px] transition-opacity duration-200 lg:hidden dark:bg-black/30",
          createOpen ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      />
      <div
        ref={createMenuRef}
        role="menu"
        aria-label="Crear"
        style={pinnedMenuStyle}
        aria-hidden={!createOpen}
        className={cn(
          "glass fixed right-3 bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] sm:bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] z-50 w-72 max-w-[calc(100vw-1.5rem)] origin-bottom-right rounded-3xl p-2 transition-[scale,opacity,translate] lg:hidden",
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
            onClick={() => runCreate(action)}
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
    </>,
    document.body
  );
}

export default BottomNav;
