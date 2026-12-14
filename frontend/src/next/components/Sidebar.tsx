import { useLayoutEffect, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { CREATE_ACTIONS } from "@/next/components/BottomNav";
import { Barbell, UserCircle } from "@/next/components/icons";
import { NAV_ITEMS, type CreateActionId, type PageId } from "@/next/components/nav-items";
import { cn } from "@/lib/utils";
import { animateLens, lensFrame, type LensBox } from "./navigationLens";

type SidebarProps = {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  onCreate: (action: CreateActionId) => void;
};

const itemClass =
  "relative z-10 flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] transition-[color,scale] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]";

/**
 * Desktop navigation (≥ lg): a fixed column on the left with the brand, the sections,
 * the quick actions and the profile. It is not glass: it does not float over content.
 * The selected section is marked by the same sliding lens as the bottom bar.
 * Tablets in landscape that chose "Barra superior" keep the floating top bar instead.
 */
function Sidebar({ currentPage, onNavigate, onCreate }: SidebarProps) {
  const { user } = useAuth();
  const navRef = useRef<HTMLElement>(null);
  const lensRef = useRef<HTMLSpanElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const lastRef = useRef<LensBox | null>(null);

  const allowed = (roles?: readonly string[]) => !roles || (user != null && roles.includes(user.role));
  const sections = NAV_ITEMS.filter((item) => allowed(item.roles));
  const actions = CREATE_ACTIONS.filter((item) => allowed(item.roles));

  // Glide the lens to the selected section (also for Perfil at the bottom).
  useLayoutEffect(() => {
    const lens = lensRef.current;
    const nav = navRef.current;
    if (!lens || !nav) return undefined;

    function align(animate: boolean) {
      if (!lens || !nav) return;
      const item = activeRef.current;
      if (!item?.offsetWidth) {
        lens.getAnimations().forEach((animation) => animation.cancel());
        lens.style.opacity = "0";
        lastRef.current = null;
        return;
      }
      const navBox = nav.getBoundingClientRect();
      const box = item.getBoundingClientRect();
      const to = { x: box.left - navBox.left, y: box.top - navBox.top + nav.scrollTop, w: box.width };
      const from = lastRef.current;
      if (from && from.x === to.x && from.y === to.y && from.w === to.w) return;
      lens.getAnimations().forEach((animation) => animation.cancel());
      Object.assign(lens.style, lensFrame(to), { opacity: "1", height: `${box.height}px` });
      lastRef.current = to;
      if (animate) animateLens(lens, from, to);
    }

    align(true);
    const observer = new ResizeObserver(() => align(false));
    observer.observe(nav);
    return () => observer.disconnect();
  }, [currentPage, user?.role]);

  const isProfile = currentPage === "profile";

  return (
    <aside
      aria-label="Navegación principal"
      className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-background px-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+1rem)] lg:flex top-nav:hidden"
    >
      <div className="flex h-10 items-center gap-2.5 px-3">
        <span className="flex size-8 items-center justify-center rounded-full bg-primary/12 text-primary" aria-hidden="true">
          <Barbell className="size-5" weight="fill" />
        </span>
        <span className="text-[17px] font-semibold tracking-tight">mClubGym</span>
      </div>

      <nav ref={navRef} className="relative mt-5 flex min-h-0 flex-1 flex-col overflow-y-auto">
        <span
          ref={lensRef}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 rounded-xl bg-foreground/[0.07] opacity-0 dark:bg-white/10"
        />

        <div className="flex flex-col gap-1">
          {sections.map(({ id, icon: Icon, label }) => {
            const active = currentPage === id;
            return (
              <button
                key={id}
                ref={active ? activeRef : undefined}
                type="button"
                onClick={() => onNavigate(id)}
                aria-current={active ? "page" : undefined}
                className={cn(itemClass, active ? "font-semibold text-foreground" : "text-foreground/80 hover:bg-foreground/[0.04]")}
              >
                <Icon className={cn("size-5 shrink-0", active && "text-primary")} weight={active ? "fill" : "regular"} />
                {label}
              </button>
            );
          })}
        </div>

        {actions.length > 0 && (
          <div className="mt-7 flex flex-col gap-1">
            <p className="px-3 pb-1 text-[13px] font-medium tracking-wide text-muted-foreground uppercase">Acciones</p>
            {actions.map(({ action, icon: Icon, label }) => (
              <button
                key={action}
                type="button"
                onClick={() => onCreate(action)}
                className={cn(itemClass, "text-foreground/80 hover:bg-foreground/[0.04]")}
              >
                <Icon className="size-5 shrink-0" />
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="mt-auto pt-6">
          <button
            ref={isProfile ? activeRef : undefined}
            type="button"
            onClick={() => onNavigate("profile")}
            aria-current={isProfile ? "page" : undefined}
            className={cn(itemClass, isProfile ? "font-semibold text-foreground" : "text-foreground/80 hover:bg-foreground/[0.04]")}
          >
            <UserCircle className={cn("size-5 shrink-0", isProfile && "text-primary")} weight={isProfile ? "fill" : "regular"} />
            Perfil
          </button>
        </div>
      </nav>
    </aside>
  );
}

export default Sidebar;
