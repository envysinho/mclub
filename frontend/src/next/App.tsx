import { useEffect, useRef, useState } from "react";
import AppHeader from "@/next/components/AppHeader";
import BottomNav from "@/next/components/BottomNav";
import Sidebar from "@/next/components/Sidebar";
import SideRail from "@/next/components/SideRail";
import SupportSheet from "@/next/components/SupportSheet";
import { showToast, ToastHost } from "@/next/components/Toast";
import { TooltipProvider } from "@/next/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import type { ClientResponse, ProductResponse } from "@/types/api";
import type { CreateActionId, PageId, PendingAction } from "@/next/components/nav-items";
import { useAccent } from "@/next/hooks/useAccent";
import { useMotionPreference } from "@/next/hooks/useMotion";
import { useSupportUnread } from "@/next/hooks/useSupport";
import { useTheme } from "@/next/hooks/useTheme";
import Dashboard from "@/next/pages/Dashboard";
import CashRegister from "@/next/pages/CashRegister";
import Clients from "@/next/pages/Clients";
import Inventory from "@/next/pages/Inventory";
import MembershipQrContinuous from "@/next/pages/MembershipQrContinuous";
import MembershipValidation from "@/next/pages/MembershipValidation";
import Movements from "@/next/pages/Movements";
import Products from "@/next/pages/Products";
import Profile from "@/next/pages/Profile";
import Reports from "@/next/pages/Reports";
import Users from "@/next/pages/Users";
import { listClients, listProducts } from "@/lib/api";
import { fullName } from "@/lib/constants";
import { normalizeSearch } from "@/lib/search";

const PAGE_META: Record<PageId, { title: string }> = {
  dashboard: {
    title: "Dashboard",
  },
  clients: {
    title: "Clientes",
  },
  memberships: {
    title: "Membresías",
  },
  validation: {
    title: "Validación",
  },
  qrAccess: {
    title: "Modo kiosco",
  },
  products: {
    title: "Productos",
  },
  movements: {
    title: "Movimientos",
  },
  inventory: {
    title: "Inventario",
  },
  cash: {
    title: "Caja",
  },
  reports: {
    title: "Reportes",
  },
  users: {
    title: "Usuarios",
  },
  profile: {
    title: "Perfil",
  },
};

const MIN_SEARCH_LENGTH = 3;

function matchesSearch(values: unknown[], normalizedSearch: string): boolean {
  return values
    .filter((value) => value !== null && value !== undefined)
    .some((value) => normalizeSearch(value).includes(normalizedSearch));
}

function AppContent() {
  const [currentPage, setCurrentPage] = useState<PageId>("dashboard");
  const [searchQuery, setSearchQuery] = useState("");
  // Set by the "+" menu ("sale" | "newClient" | "newProduct") or the Inicio
  // ({ type: "renew", clientId }); the target page opens its form and clears it.
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const clearPendingAction = () => setPendingAction(null);

  const handleCreate = (action: CreateActionId) => {
    if (action === "sale") {
      setCurrentPage("dashboard");
      setPendingAction("sale");
    } else if (action === "newClient") {
      setCurrentPage("clients");
      setPendingAction("newClient");
    } else if (action === "newProduct") {
      setCurrentPage("products");
      setPendingAction("newProduct");
    } else if (action === "renew") {
      // Renewal starts from a specific client: take the user to the list.
      setCurrentPage("clients");
    }
  };
  const searchCacheRef = useRef<{ clients: ClientResponse[] | null; products: ProductResponse[] | null }>({ clients: null, products: null });
  const { isDark, toggleTheme } = useTheme();
  useAccent();
  useMotionPreference();
  const {
    isAuthenticated,
    user,
    impersonator,
    isImpersonating,
    logout,
    stopImpersonation,
  } = useAuth();

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
  };

  const activeSearchQuery =
    searchQuery.trim().length >= MIN_SEARCH_LENGTH ? searchQuery : "";
  const isAccessUser = user?.role === "ACCESS";

  // Support chat: badge in the profile menu + the sheet. Not while acting as someone else
  // (the server refuses it) and not for kiosk accounts.
  const [supportOpen, setSupportOpen] = useState(false);
  const supportOpenRef = useRef(false);
  supportOpenRef.current = supportOpen;
  const isImpersonatingRef = useRef(false);
  isImpersonatingRef.current = isImpersonating;
  const supportPossible = isAuthenticated && !isAccessUser;
  const support = useSupportUnread({
    enabled: supportPossible,
    userKey: user?.id,
    onIncrease: ({ agent }) => {
      if (supportOpenRef.current || isImpersonatingRef.current) return;
      showToast(agent ? "Nuevo mensaje de tu equipo" : "Soporte te respondió");
    },
  });
  // While acting as someone else ("Entrar como") the chat works as that person, but only for the
  // support account (the server says so with `proxy`); for any other sudo it stays hidden.
  const supportEnabled = supportPossible && (!isImpersonating || support.proxy);

  useEffect(() => {
    const normalizedSearch = normalizeSearch(activeSearchQuery.trim());

    if (!normalizedSearch || !isAuthenticated || isAccessUser) {
      return undefined;
    }

    let isCanceled = false;

    async function routeSearch() {
      try {
        const cache = searchCacheRef.current;
        const [clientsData, productsData] = await Promise.all([
          cache.clients ?? listClients(logout),
          cache.products ?? listProducts(logout),
        ]);

        cache.clients = clientsData;
        cache.products = productsData;

        if (isCanceled) {
          return;
        }

        const hasClientMatch = clientsData.some((client) =>
          matchesSearch(
            [
              fullName(client),
              client.firstName,
              client.lastName,
              client.phone,
              client.documentId,
              client.activeMembership?.planName,
            ],
            normalizedSearch
          )
        );
        const hasProductMatch = productsData.some((product) =>
          matchesSearch(
            [product.name, product.description, product.price, product.stock],
            normalizedSearch
          )
        );

        setCurrentPage((page) => {
          if (hasProductMatch && !hasClientMatch) {
            return "products";
          }

          if (hasClientMatch && !hasProductMatch) {
            return "clients";
          }

          if (page === "clients" || page === "products") {
            return page;
          }

          return "clients";
        });
      } catch {
        // Auth failures are handled by apiFetch; keep the current page for other errors.
      }
    }

    routeSearch();

    return () => {
      isCanceled = true;
    };
  }, [activeSearchQuery, isAccessUser, isAuthenticated, logout]);

  const renderPage = () => {
    if (isAccessUser) {
      return <MembershipQrContinuous />;
    }

    switch (currentPage) {
      case "clients":
        return (
          <Clients
            key="clients"
            module="clients"
            searchQuery={activeSearchQuery}
            pendingAction={pendingAction}
            onActionHandled={clearPendingAction}
          />
        );
      case "memberships":
        return <Clients key="memberships" module="memberships" />;
      case "validation":
        return <MembershipValidation />;
      case "qrAccess":
        return user?.role === "SUDO" || user?.role === "ACCESS" ? <MembershipQrContinuous /> : <Dashboard onNavigate={setCurrentPage} />;
      case "products":
        return (
          <Products
            searchQuery={activeSearchQuery}
            pendingAction={pendingAction}
            onActionHandled={clearPendingAction}
          />
        );
      case "movements":
        return <Movements />;
      case "inventory":
        return <Inventory />;
      case "cash":
        return <CashRegister />;
      case "reports":
        return user?.role === "SUDO" || user?.role === "ADMIN" ? <Reports /> : <Dashboard onNavigate={setCurrentPage} />;
      case "users":
        return user?.role === "SUDO" || user?.role === "ADMIN" ? <Users canSeePresence={support.agent} canImpersonate={support.agent} /> : <Dashboard onNavigate={setCurrentPage} />;
      case "profile":
        return <Profile isDark={isDark} onToggleTheme={toggleTheme} />;
      case "dashboard":
      default:
        return (
          <Dashboard
            onNavigate={setCurrentPage}
            onRenew={(clientId) => {
              setCurrentPage("clients");
              setPendingAction({ type: "renew", clientId });
            }}
            pendingAction={pendingAction}
            onActionHandled={clearPendingAction}
          />
        );
    }
  };

  // Login is rendered by the root (src/Root.tsx); this tree only mounts once authenticated.
  if (!isAuthenticated) {
    return null;
  }

  const currentPageMeta = isAccessUser ? PAGE_META.qrAccess : PAGE_META[currentPage] ?? PAGE_META.dashboard;
  const isHome = !isAccessUser && (currentPage === "dashboard" || !PAGE_META[currentPage]);
  const headerTitle = isHome
    ? "Inicio"
    : currentPageMeta.title;

  if (isAccessUser) {
    return (
      <TooltipProvider>
      <ToastHost />
        <div className="flex min-h-svh flex-col bg-background">
          <AppHeader
            title={PAGE_META.qrAccess.title}
            isDark={isDark}
            onToggleTheme={toggleTheme}
            showSearch={false}
            user={user}
            impersonator={impersonator}
            isImpersonating={isImpersonating}
            onLogout={logout}
            onStopImpersonation={stopImpersonation}
          />
          <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-4 px-4 pt-2 pb-6 sm:gap-5 sm:px-6 lg:px-8">
            <MembershipQrContinuous />
          </main>
        </div>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider>
      <ToastHost />
      <div className="flex min-h-svh flex-col bg-background">
        <Sidebar currentPage={currentPage} onNavigate={setCurrentPage} onCreate={handleCreate} />
        <main className="flex min-w-0 flex-1 flex-col lg:pl-64 top-nav:pl-0">
          <AppHeader
            title={headerTitle}
            isDark={isDark}
            onToggleTheme={toggleTheme}
            showSearch={!isAccessUser}
            searchValue={searchQuery}
            onSearchChange={handleSearchChange}
            user={user}
            impersonator={impersonator}
            isImpersonating={isImpersonating}
            onLogout={logout}
            onStopImpersonation={stopImpersonation}
            currentPage={currentPage}
            onNavigate={setCurrentPage}
            support={supportEnabled ? { unread: support.unread, onOpen: () => setSupportOpen(true) } : undefined}
          />
          <div className="mx-auto flex w-full min-w-0 max-w-[1400px] flex-1 flex-col gap-4 overflow-x-clip px-4 pt-2 pb-24 sm:gap-5 sm:px-6 sm:pb-32 lg:px-8 lg:pb-8">
            {renderPage()}
          </div>
        </main>
        <BottomNav
          currentPage={currentPage}
          onNavigate={setCurrentPage}
          onCreate={handleCreate}
        />
        <SideRail currentPage={currentPage} onNavigate={setCurrentPage} onCreate={handleCreate} />
        {supportEnabled && (
          <SupportSheet
            open={supportOpen}
            onOpenChange={setSupportOpen}
            agent={support.agent}
            onRead={support.refresh}
          />
        )}
      </div>
    </TooltipProvider>
  );
}

// AuthProvider lives in the root so it survives switching between interfaces.
export default AppContent;
