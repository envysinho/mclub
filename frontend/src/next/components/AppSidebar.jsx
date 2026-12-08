import { BarChart3, Boxes, CreditCard, Home, LogOut, Package, PanelLeftClose, PanelLeftOpen, QrCode, Receipt, RotateCcw, ScanLine, ShieldCheck, Users, WalletCards } from "@/next/components/icons";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from "@/next/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/next/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { isClassicRetired, switchUiMode, UI_MODES } from "@/ui-mode";

export const NAV_ITEMS = [
  { id: "dashboard", icon: Home, label: "Inicio" },
  { id: "clients", icon: Users, label: "Clientes" },
  { id: "memberships", icon: CreditCard, label: "Membresías" },
  { id: "validation", icon: ScanLine, label: "Validación" },
  { id: "qrAccess", icon: QrCode, label: "Modo kiosco", roles: ["SUDO", "ACCESS"] },
  { id: "products", icon: Package, label: "Productos" },
  { id: "inventory", icon: Boxes, label: "Inventario" },
  { id: "movements", icon: Receipt, label: "Movimientos" },
  { id: "cash", icon: WalletCards, label: "Caja" },
  { id: "reports", icon: BarChart3, label: "Reportes", roles: ["SUDO", "ADMIN"] },
  { id: "users", icon: ShieldCheck, label: "Usuarios", roles: ["SUDO", "ADMIN"] },
];

function RailButton({ icon: Icon, label, isActive, onClick, tone = "default", showLabel }) {
  const button = (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-2xl text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
        showLabel ? "h-11 w-full px-3" : "size-11 justify-center",
        isActive
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : tone === "danger"
            ? "text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
    >
      <Icon className="size-5 shrink-0" weight={isActive ? "fill" : "regular"} />
      {showLabel && <span className="truncate whitespace-nowrap">{label}</span>}
    </button>
  );

  if (showLabel) return button;

  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent side="right" sideOffset={10}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function AppSidebar({ currentPage, onNavigate }) {
  const { isMobile, setOpenMobile, open, toggleSidebar } = useSidebar();
  const showLabels = isMobile || open;
  const { logout, user } = useAuth();

  const handleNavigation = (page) => {
    onNavigate(page);
    if (isMobile) setOpenMobile(false);
  };

  const handleLogout = () => {
    logout();
    if (isMobile) setOpenMobile(false);
  };

  const items = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user?.role));

  return (
    <Sidebar
      collapsible="none"
      className="lg:inset-y-3 lg:left-3 lg:h-[calc(100svh-1.5rem)] lg:rounded-3xl lg:border lg:border-sidebar-border lg:shadow-soft"
    >
      <SidebarHeader className={cn("p-3", isMobile ? "px-4 pt-5" : showLabels ? "px-4 pt-4" : "items-center pt-4")}>
        <div className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-tone-4 text-base font-semibold tracking-tight text-tone-4-foreground">
            M
          </div>
          {showLabels && (
            <div className="flex min-w-0 flex-col leading-tight whitespace-nowrap">
              <strong className="truncate text-base font-semibold">M Club Gym</strong>
              <span className="truncate text-xs text-muted-foreground">Gestión integral</span>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className={cn("no-scrollbar", showLabels ? "px-3 pt-2" : "items-center pt-4")}>
        <nav className={cn("flex flex-col gap-1.5", showLabels && "w-full")}>
          {items.map(({ id, icon, label }) => (
            <RailButton
              key={id}
              icon={icon}
              label={label}
              isActive={currentPage === id}
              showLabel={showLabels}
              onClick={() => handleNavigation(id)}
            />
          ))}
        </nav>
      </SidebarContent>

      <SidebarFooter
        className={cn(
          "pb-[calc(env(safe-area-inset-bottom)+0.75rem)]",
          showLabels ? "px-3" : "items-center"
        )}
      >
        {!isClassicRetired() && (
          <RailButton
            icon={RotateCcw}
            label="Interfaz clásica"
            showLabel={showLabels}
            onClick={() => switchUiMode(UI_MODES.classic)}
          />
        )}
        {!isMobile && (
          <RailButton
            icon={open ? PanelLeftClose : PanelLeftOpen}
            label={open ? "Contraer menú" : "Expandir menú"}
            showLabel={showLabels}
            onClick={toggleSidebar}
          />
        )}
        <RailButton
          icon={LogOut}
          label="Cerrar sesión"
          tone="danger"
          showLabel={showLabels}
          onClick={handleLogout}
        />
      </SidebarFooter>
    </Sidebar>
  );
}

export default AppSidebar;
