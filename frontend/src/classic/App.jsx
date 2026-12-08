import { useEffect, useRef, useState } from "react";
import { normalizeSearch } from "@/lib/search";
import AppHeader from "@/classic/components/AppHeader";
import AppSidebar from "@/classic/components/AppSidebar";
import { SidebarInset, SidebarProvider } from "@/classic/components/ui/sidebar";
import { TooltipProvider } from "@/classic/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/classic/hooks/useTheme";
import Dashboard from "@/classic/pages/Dashboard";
import CashRegister from "@/classic/pages/CashRegister";
import Clients from "@/classic/pages/Clients";
import Inventory from "@/classic/pages/Inventory";
import MembershipQrContinuous from "@/classic/pages/MembershipQrContinuous";
import MembershipValidation from "@/classic/pages/MembershipValidation";
import Products from "@/classic/pages/Products";
import Reports from "@/classic/pages/Reports";
import Users from "@/classic/pages/Users";
import InterfaceChooser from "@/classic/pages/InterfaceChooser";
import NewInterfacePromo from "@/classic/components/NewInterfacePromo";
import { RetirementBanner, RetirementNotice } from "@/classic/components/RetirementBanner";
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
  newInterface: {
    title: "Nueva interfaz",
  },
};

const MIN_SEARCH_LENGTH = 3;

function matchesSearch(values, normalizedSearch) {
  return values
    .filter((value) => value !== null && value !== undefined)
    .some((value) => normalizeSearch(value).includes(normalizedSearch));
}

function AppContent() {
  const [currentPage, setCurrentPage] = useState("dashboard");
  const [searchQuery, setSearchQuery] = useState("");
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
        return <Clients key="clients" module="clients" searchQuery={activeSearchQuery} />;
      case "memberships":
        return <Clients key="memberships" module="memberships" />;
      case "validation":
        return <MembershipValidation />;
      case "qrAccess":
        return user?.role === "SUDO" || user?.role === "ACCESS" ? <MembershipQrContinuous /> : <Dashboard />;
      case "products":
        return <Products searchQuery={activeSearchQuery} />;
      case "inventory":
        return <Inventory />;
      case "cash":
        return <CashRegister />;
      case "reports":
        return user?.role === "SUDO" || user?.role === "ADMIN" ? <Reports /> : <Dashboard />;
      case "users":
        return user?.role === "SUDO" || user?.role === "ADMIN" ? <Users /> : <Dashboard />;
      case "newInterface":
        return <InterfaceChooser />;
      case "dashboard":
      default:
        return <Dashboard />;
    }
  };

  // Login is rendered by the root (src/Root.jsx); this tree only mounts once authenticated.
  if (!isAuthenticated) {
    return null;
  }

  const currentPageMeta = isAccessUser ? PAGE_META.qrAccess : PAGE_META[currentPage] ?? PAGE_META.dashboard;

  if (isAccessUser) {
    return (
      <TooltipProvider>
        <div className="flex min-h-svh flex-col bg-background">
          <RetirementBanner />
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
          <main className="flex flex-1 flex-col gap-3 p-3 sm:gap-4 sm:p-4">
            <MembershipQrContinuous />
          </main>
          <RetirementNotice />
        </div>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar
          currentPage={isAccessUser ? "qrAccess" : currentPage}
          onNavigate={setCurrentPage}
        />
        <SidebarInset>
          <RetirementBanner />
          <AppHeader
            title={currentPageMeta.title}
            isDark={isDark}
            onToggleTheme={toggleTheme}
            showSearch={!isAccessUser}
            searchValue={searchQuery}
            onSearchChange={handleSearchChange}
            user={user}
            impersonator={impersonator}
            isImpersonating={isImpersonating}
            onStopImpersonation={stopImpersonation}
          />
          <div className="flex flex-1 flex-col gap-3 p-3 sm:gap-4 sm:p-4">{renderPage()}</div>
        </SidebarInset>
        <NewInterfacePromo />
        <RetirementNotice />
      </SidebarProvider>
    </TooltipProvider>
  );
}

// AuthProvider lives in the root so it survives switching between interfaces.
export default AppContent;
