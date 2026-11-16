import { useEffect, useRef, useState } from "react";
import AppHeader from "@/next/components/AppHeader";
import AppSidebar from "@/next/components/AppSidebar";
import { SidebarInset, SidebarProvider } from "@/next/components/ui/sidebar";
import { TooltipProvider } from "@/next/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/next/hooks/useTheme";
import Dashboard from "@/next/pages/Dashboard";
import CashRegister from "@/next/pages/CashRegister";
import Clients from "@/next/pages/Clients";
import Inventory from "@/next/pages/Inventory";
import MembershipQrContinuous from "@/next/pages/MembershipQrContinuous";
import MembershipValidation from "@/next/pages/MembershipValidation";
import Products from "@/next/pages/Products";
import Reports from "@/next/pages/Reports";
import Users from "@/next/pages/Users";
import { listClients, listProducts } from "@/lib/api";
import { fullName } from "@/lib/constants";

const PAGE_META = {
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
    title: "Acceso QR",
  },
  products: {
    title: "Productos",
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
};

const MIN_SEARCH_LENGTH = 3;
const SIDEBAR_STORAGE_KEY = "gym-sidebar-expanded";

function readSidebarExpanded() {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}


function matchesSearch(values, normalizedSearch) {
  return values
    .filter((value) => value !== null && value !== undefined)
    .some((value) => String(value).toLocaleLowerCase("es").includes(normalizedSearch));
}

function AppContent() {
  const [currentPage, setCurrentPage] = useState("dashboard");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(readSidebarExpanded);

  const handleSidebarOpenChange = (open) => {
    setIsSidebarExpanded(open);
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(open));
    } catch {
      // Ignore storage failures (private mode, etc.).
    }
  };
  const searchCacheRef = useRef({ clients: null, products: null });
  const { isDark, toggleTheme } = useTheme();
  const {
    isAuthenticated,
    user,
    impersonator,
    isImpersonating,
    logout,
    stopImpersonation,
  } = useAuth();

  const handleSearchChange = (value) => {
    setSearchQuery(value);
  };

  const activeSearchQuery =
    searchQuery.trim().length >= MIN_SEARCH_LENGTH ? searchQuery : "";
  const isAccessUser = user?.role === "ACCESS";

  useEffect(() => {
    const normalizedSearch = activeSearchQuery.trim().toLocaleLowerCase("es");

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
        return <Clients key="clients" module="clients" searchQuery={activeSearchQuery} />;
      case "memberships":
        return <Clients key="memberships" module="memberships" />;
      case "validation":
        return <MembershipValidation />;
      case "qrAccess":
        return user?.role === "SUDO" || user?.role === "ACCESS" ? <MembershipQrContinuous /> : <Dashboard onNavigate={setCurrentPage} />;
      case "products":
        return <Products searchQuery={activeSearchQuery} />;
      case "inventory":
        return <Inventory />;
      case "cash":
        return <CashRegister />;
      case "reports":
        return user?.role === "SUDO" || user?.role === "ADMIN" ? <Reports /> : <Dashboard onNavigate={setCurrentPage} />;
      case "users":
        return user?.role === "SUDO" || user?.role === "ADMIN" ? <Users /> : <Dashboard onNavigate={setCurrentPage} />;
      case "dashboard":
      default:
        return <Dashboard onNavigate={setCurrentPage} />;
    }
  };

  // Login is rendered by the root (src/Root.jsx); this tree only mounts once authenticated.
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
        <div className="flex min-h-svh flex-col bg-background">
          <AppHeader
            title={PAGE_META.qrAccess.title}
            isDark={isDark}
            onToggleTheme={toggleTheme}
            showSidebarTrigger={false}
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
      <SidebarProvider
        open={isSidebarExpanded}
        onOpenChange={handleSidebarOpenChange}
        style={{ "--sidebar-width": isSidebarExpanded ? "15rem" : "4.75rem" }}
      >
        <AppSidebar
          currentPage={isAccessUser ? "qrAccess" : currentPage}
          onNavigate={setCurrentPage}
        />
        <SidebarInset className="lg:pl-3">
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
          />
          <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-4 px-4 pt-2 pb-8 sm:gap-5 sm:px-6 lg:px-8">
            {renderPage()}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}

// AuthProvider lives in the root so it survives switching between interfaces.
export default AppContent;
