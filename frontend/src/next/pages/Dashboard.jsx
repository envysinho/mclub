import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  Banknote,
  CreditCard,
  Loader2,
  Package,
  ShoppingCart,
  Smartphone,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  WalletCards,
} from "@/next/components/icons";
import {
  ChoiceCard,
  DateField,
  getInitials,
  QuantityStepper,
  SaleSection,
  SearchField,
  Segmented,
} from "@/next/components/sale/SaleFormParts";
import { useIsMobile } from "@/next/hooks/use-mobile";
import DeleteConfirmationDialog from "@/next/components/DeleteConfirmationDialog";
import MembershipQrCard from "@/next/components/MembershipQrCard";
import PageCard from "@/next/components/PageCard";
import { Button } from "@/next/components/ui/button";
import { Input } from "@/next/components/ui/input";
import { Label } from "@/next/components/ui/label";
import {
  Pagination,
  PaginationButton,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/next/components/ui/pagination";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/next/components/ui/sheet";
import { Skeleton } from "@/next/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import {
  assignMembership,
  createMembershipQrDownloadLink,
  createClient,
  deleteMovement,
  getDashboard,
  listClients,
  listMembershipPlans,
  listProducts,
  renewMembership,
  sellProduct,
} from "@/lib/api";
import {
  formatCurrency,
  formatDate,
  formatPaymentMethod,
  fullName,
  MOVEMENT_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import { isDarkTone, TONE_CLASSES } from "@/lib/tones";

const EMPTY_SALE_CLIENT = {
  firstName: "",
  lastName: "",
  phone: "",
  documentId: "",
  active: true,
};

const EMPTY_SALE_FORM = {
  type: "membership",
  clientMode: "new",
  clientId: "",
  planId: "",
  productId: "",
  quantity: "1",
  startDate: "",
  endDate: "",
  paymentMethod: "EFECTIVO",
  yapeAmount: "",
  cashAmount: "",
  client: EMPTY_SALE_CLIENT,
};

const RECENT_MOVEMENTS_PAGE_SIZE = 9;
const SALE_CLIENT_LIST_LIMIT = 30;
const SALE_CLIENT_PREVIEW_LIMIT = 5;
const PAYMENT_METHOD_ICONS = {
  EFECTIVO: Banknote,
  YAPE: Smartphone,
  MIXTO: WalletCards,
};

function normalizeSearch(value) {
  return String(value ?? "")
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
const TEXT_ONLY_INPUT_PATTERN = /[^\p{L}\s]/gu;
const TEXT_ONLY_VALUE_PATTERN = /^[\p{L}\s]+$/u;
const NINE_DIGIT_PHONE_PATTERN = /^\d{9}$/;
const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;

function sanitizeTextInput(value) {
  return value.replace(TEXT_ONLY_INPUT_PATTERN, "");
}

function sanitizePhoneInput(value) {
  return value.replace(/\D/g, "").slice(0, 9);
}

function sanitizePositiveIntegerInput(value) {
  return value.replace(/\D/g, "").replace(/^0+/, "");
}

function preventInvalidQuantityKey(event) {
  if (event.key.length === 1 && !/\d/.test(event.key)) {
    event.preventDefault();
  }
}

function preventInvalidQuantityBeforeInput(event) {
  if (event.data && /\D/.test(event.data)) {
    event.preventDefault();
  }
}

function preventInvalidQuantityPaste(event) {
  const value = event.clipboardData.getData("text");
  if (!POSITIVE_INTEGER_PATTERN.test(value)) {
    event.preventDefault();
  }
}

function formatDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDisplayDate(dateValue) {
  if (!dateValue) return "";
  const [year, month, day] = dateValue.split("-");
  return `${day}/${month}/${year}`;
}

function dateValueToInput(dateValue) {
  if (!dateValue) {
    return "";
  }

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return formatDateInput(date);
}

function addDaysToInputDate(dateValue, days) {
  const [year, month, day] = dateValue.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + Number(days || 0));
  return formatDateInput(date);
}

function getMembershipDates(plan, startDate = formatDateInput(new Date())) {
  if (!plan) {
    return { startDate, endDate: "" };
  }

  return {
    startDate,
    endDate: addDaysToInputDate(startDate, plan.durationDays),
  };
}

function ToneStatCard({ tone, icon: Icon, label, value, hint, progress, actionLabel, onAction }) {
  const darkTone = isDarkTone(tone);

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col justify-between gap-3 rounded-3xl p-4 shadow-soft sm:min-h-44 sm:gap-4 sm:p-5",
        TONE_CLASSES[tone]
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold leading-snug tracking-tight sm:text-lg">{label}</h3>
        <Icon className="size-4 shrink-0 opacity-70 sm:size-5" />
      </div>

      <div className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <p className="truncate text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{value}</p>
          {typeof progress === "number" && (
            <span className="pb-1 text-xs font-medium tabular-nums opacity-80 sm:text-sm">{progress}%</span>
          )}
        </div>
        {typeof progress === "number" ? (
          <div
            className={cn("h-1.5 overflow-hidden rounded-full", darkTone ? "bg-white/20" : "bg-foreground/10")}
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={label}
          >
            <div
              className={cn("h-full rounded-full", darkTone ? "bg-white" : "bg-primary")}
              style={{ width: `${progress}%` }}
            />
          </div>
        ) : (
          hint && <p className="truncate text-xs opacity-70 sm:text-sm">{hint}</p>
        )}
      </div>

      {onAction && (
        <div className="flex sm:justify-end">
          <button
            type="button"
            onClick={onAction}
            className={cn(
              "inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium shadow-xs sm:h-9 sm:w-auto sm:px-4 sm:text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
              darkTone
                ? "bg-white text-neutral-900 hover:bg-white/90"
                : tone === 1
                  ? "bg-primary text-primary-foreground hover:bg-primary/90"
                  : "bg-card text-foreground hover:bg-card/80"
            )}
          >
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}

function ProgressRing({ value, size = 96, stroke = 10 }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.min(100, Math.max(0, value)) / 100);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-muted" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="stroke-primary transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xl font-semibold tabular-nums">
        {value}%
      </span>
    </div>
  );
}

const movementTimeFormatter = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false });
const movementDayFormatter = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short" });

function MovementRow({ movement, canDeleteMovements, canViewAudit, onDelete }) {
  const date = movement.createdAt ? new Date(movement.createdAt) : null;
  const isValidDate = date && !Number.isNaN(date.getTime());
  const meta = [
    MOVEMENT_TYPE_LABELS[movement.type] ?? movement.type,
    movement.clientName ?? "Sin cliente",
    formatPaymentMethod(movement),
    canViewAudit ? `por ${movement.createdByName ?? "—"}` : null,
  ].filter(Boolean);

  return (
    <li className="flex items-center gap-3 border-b border-border/70 py-3.5 last:border-0 sm:gap-4">
      <div
        className="flex w-16 shrink-0 flex-col items-center rounded-xl bg-muted px-2 py-1.5 text-center"
        title={formatDate(movement.createdAt)}
      >
        <span className="text-sm font-medium tabular-nums">
          {isValidDate ? movementTimeFormatter.format(date) : "—"}
        </span>
        <span className="text-[11px] text-muted-foreground">
          {isValidDate ? movementDayFormatter.format(date).replace(".", "") : ""}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{movement.description}</p>
        <p className="truncate text-sm text-muted-foreground">{meta.join(" · ")}</p>
      </div>
      <strong className="shrink-0 text-sm font-semibold tabular-nums sm:text-base">
        {formatCurrency(movement.amount)}
      </strong>
      {canDeleteMovements && (
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          aria-label={`Eliminar ${movement.description}`}
          title="Eliminar movimiento"
          onClick={() => onDelete(movement)}
        >
          <Trash2 className="size-4" />
        </Button>
      )}
    </li>
  );
}

function Dashboard({ onNavigate }) {
  const { logout, user } = useAuth();
  const [data, setData] = useState(null);
  const [clients, setClients] = useState([]);
  const [plans, setPlans] = useState([]);
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showSaleSheet, setShowSaleSheet] = useState(false);
  const [saleForm, setSaleForm] = useState(EMPTY_SALE_FORM);
  const [saleError, setSaleError] = useState(null);
  const [isSaleOptionsLoading, setIsSaleOptionsLoading] = useState(false);
  const [saleOptionsLoaded, setSaleOptionsLoaded] = useState(false);
  const [isSaleSubmitting, setIsSaleSubmitting] = useState(false);
  const [membershipQr, setMembershipQr] = useState(null);
  const [showMembershipQrSheet, setShowMembershipQrSheet] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [movementPage, setMovementPage] = useState(1);
  const [isSaleFabVisible, setIsSaleFabVisible] = useState(true);
  const [saleClientSearch, setSaleClientSearch] = useState("");
  const [saleProductSearch, setSaleProductSearch] = useState("");
  const isMobileViewport = useIsMobile();

  const canDeleteMovements = user?.role === "SUDO" || user?.role === "ADMIN";
  const canViewAudit = user?.role === "SUDO" || user?.role === "ADMIN";

  const hasUserScrolledDashboardRef = useRef(false);

  const handleUnauthorized = useCallback(() => {
    logout();
  }, [logout]);

  const loadDashboard = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      const response = await getDashboard(handleUnauthorized);
      setData(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar el dashboard");
    } finally {
      setIsLoading(false);
    }
  }, [handleUnauthorized]);

  const loadSaleOptions = useCallback(async () => {
    setIsSaleOptionsLoading(true);
    try {
      const [clientsData, plansData, productsData] = await Promise.all([
        listClients(handleUnauthorized),
        listMembershipPlans(handleUnauthorized),
        listProducts(handleUnauthorized),
      ]);
      setClients(clientsData);
      setPlans(plansData);
      setProducts(productsData);
      setSaleOptionsLoaded(true);
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : "Error al cargar opciones de venta");
    } finally {
      setIsSaleOptionsLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const recentMovements = data?.recentMovements ?? [];
  const activeMembershipRate = data?.totalClients
    ? Math.round(((data?.activeMemberships ?? 0) / data.totalClients) * 100)
    : 0;
  const totalMovementPages = Math.max(
    1,
    Math.ceil(recentMovements.length / RECENT_MOVEMENTS_PAGE_SIZE)
  );
  const movementPageStart = (movementPage - 1) * RECENT_MOVEMENTS_PAGE_SIZE;
  const paginatedRecentMovements = recentMovements.slice(
    movementPageStart,
    movementPageStart + RECENT_MOVEMENTS_PAGE_SIZE
  );
  const movementPageNumbers = Array.from(
    { length: totalMovementPages },
    (_, index) => index + 1
  );
  const visibleMovementStart = recentMovements.length ? movementPageStart + 1 : 0;
  const visibleMovementEnd = Math.min(
    movementPageStart + RECENT_MOVEMENTS_PAGE_SIZE,
    recentMovements.length
  );

  useEffect(() => {
    setMovementPage((currentPage) => Math.min(currentPage, totalMovementPages));
  }, [totalMovementPages]);

  useEffect(() => {
    setMovementPage(1);
  }, [data?.recentMovements?.[0]?.id]);

  useEffect(() => {
    if (isLoading) {
      hasUserScrolledDashboardRef.current = false;
      setIsSaleFabVisible(true);
    }
  }, [isLoading]);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 768px)");
    let animationFrame = null;
    let lastScrollY = window.scrollY;

    const updateFabVisibility = () => {
      const currentScrollY = window.scrollY;
      const isScrollingUp = currentScrollY < lastScrollY - 4;
      const isScrollingDown = currentScrollY > lastScrollY + 4;
      lastScrollY = currentScrollY;

      if (!desktopQuery.matches || !hasUserScrolledDashboardRef.current) {
        setIsSaleFabVisible(true);
        return;
      }

      if (isScrollingUp) {
        setIsSaleFabVisible(true);
        return;
      }

      if (isScrollingDown) {
        setIsSaleFabVisible(false);
      }
    };

    const scheduleUpdate = (shouldMarkUserScroll = false) => {
      if (shouldMarkUserScroll && desktopQuery.matches) {
        hasUserScrolledDashboardRef.current = true;
      }

      if (animationFrame) {
        return;
      }

      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = null;
        updateFabVisibility();
      });
    };

    const handleScroll = () => scheduleUpdate(false);
    const handleWheel = () => scheduleUpdate(true);
    const handleKeyDown = (event) => {
      if (
        ["ArrowDown", "ArrowUp", "End", "Home", "PageDown", "PageUp", " "].includes(event.key)
      ) {
        scheduleUpdate(true);
      }
    };

    setIsSaleFabVisible(true);
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("wheel", handleWheel, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleScroll);
    desktopQuery.addEventListener("change", updateFabVisibility);

    return () => {
      if (animationFrame) {
        window.cancelAnimationFrame(animationFrame);
      }
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleScroll);
      desktopQuery.removeEventListener("change", updateFabVisibility);
    };
  }, []);

  const openSaleSheet = () => {
    setSaleForm({
      ...EMPTY_SALE_FORM,
      client: { ...EMPTY_SALE_CLIENT },
    });
    setSaleError(null);
    setSaleClientSearch("");
    setSaleProductSearch("");
    setShowSaleSheet(true);

    if (!saleOptionsLoaded && !isSaleOptionsLoading) {
      loadSaleOptions();
    }
  };

  const resetSaleForm = () => {
    setSaleForm({
      ...EMPTY_SALE_FORM,
      client: { ...EMPTY_SALE_CLIENT },
    });
    setSaleError(null);
    setShowSaleSheet(false);
  };

  const selectedPlan = plans.find((plan) => plan.id === Number(saleForm.planId));
  const selectedProduct = products.find((product) => product.id === Number(saleForm.productId));
  const selectedClient = clients.find((client) => client.id === Number(saleForm.clientId));
  const selectedClientActiveMembership =
    saleForm.type === "membership" && saleForm.clientMode === "existing"
      ? selectedClient?.activeMembership
      : null;
  const selectedClientActiveMembershipEndDate = dateValueToInput(
    selectedClientActiveMembership?.endDate
  );
  const isMembershipRenewal = Boolean(selectedClientActiveMembershipEndDate);
  const selectedClientMembershipNotice =
    selectedClientActiveMembership?.status === "PENDING"
      ? "El cliente tiene una membresía programada"
      : "El cliente tiene una membresía activa";
  const saleAmount =
    saleForm.type === "membership"
      ? selectedPlan?.price
      : selectedProduct
        ? selectedProduct.price * Number(saleForm.quantity || 0)
        : null;

  const normalizedClientSearch = normalizeSearch(saleClientSearch.trim());
  const matchingSaleClients = normalizedClientSearch
    ? clients.filter((client) =>
        [fullName(client), client.phone, client.documentId].some((value) =>
          normalizeSearch(value).includes(normalizedClientSearch)
        )
      )
    : clients;
  const saleClientLimit = normalizedClientSearch ? SALE_CLIENT_LIST_LIMIT : SALE_CLIENT_PREVIEW_LIMIT;
  const visibleSaleClients = matchingSaleClients.slice(0, saleClientLimit);
  if (selectedClient && !visibleSaleClients.includes(selectedClient)) {
    visibleSaleClients.unshift(selectedClient);
  }
  const hiddenSaleClientCount = Math.max(0, matchingSaleClients.length - saleClientLimit);

  const normalizedProductSearch = normalizeSearch(saleProductSearch.trim());
  const visibleSaleProducts = normalizedProductSearch
    ? products.filter((product) => normalizeSearch(product.name).includes(normalizedProductSearch))
    : products;

  const isSaleReady =
    saleForm.type === "membership"
      ? Boolean(selectedPlan) && (saleForm.clientMode === "new" || Boolean(selectedClient))
      : Boolean(selectedProduct) && POSITIVE_INTEGER_PATTERN.test(saleForm.quantity);

  const paymentMethodOptions = Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({
    value,
    label,
  }));
  const selectedPaymentMethodOption =
    paymentMethodOptions.find((option) => option.value === saleForm.paymentMethod) ??
    paymentMethodOptions[0] ??
    null;

  const handleSaleSubmit = async (event) => {
    event.preventDefault();
    setSaleError(null);
    setIsSaleSubmitting(true);

    try {
      let clientId = saleForm.clientId ? Number(saleForm.clientId) : null;
      let productQuantity = null;

      if (saleForm.type === "membership" && !selectedPlan) {
        throw new Error("Selecciona un plan de membresía");
      }
      if (saleForm.type === "product" && !selectedProduct) {
        throw new Error("Selecciona un producto");
      }

      if (saleForm.type === "product") {
        if (!POSITIVE_INTEGER_PATTERN.test(saleForm.quantity)) {
          throw new Error("La cantidad debe ser un número entero positivo");
        }
        productQuantity = Number(saleForm.quantity);
      }

      let mixedPayment = {};
      if (saleForm.paymentMethod === "MIXTO") {
        const yape = Number(saleForm.yapeAmount);
        const cash = Number(saleForm.cashAmount);
        if (
          saleForm.yapeAmount === "" ||
          saleForm.cashAmount === "" ||
          !Number.isFinite(yape) ||
          !Number.isFinite(cash) ||
          yape < 0 ||
          cash < 0
        ) {
          throw new Error("Ingresa el monto en Yape y en efectivo");
        }
        if (yape + cash !== saleAmount) {
          throw new Error("La suma de Yape y efectivo debe ser igual al total");
        }
        mixedPayment = { yapeAmount: yape, cashAmount: cash };
      }

      if (saleForm.clientMode === "new") {
        const firstName = saleForm.client.firstName.trim();
        const lastName = saleForm.client.lastName.trim();
        const phone = saleForm.client.phone.trim();

        if (!firstName || !TEXT_ONLY_VALUE_PATTERN.test(firstName)) {
          throw new Error("Ingresa nombres solo con letras y espacios");
        }
        if (!lastName || !TEXT_ONLY_VALUE_PATTERN.test(lastName)) {
          throw new Error("Ingresa apellidos solo con letras y espacios");
        }
        if (phone && !NINE_DIGIT_PHONE_PATTERN.test(phone)) {
          throw new Error("El teléfono debe tener exactamente 9 dígitos");
        }

        const createdClient = await createClient(
          {
            firstName,
            lastName,
            phone: phone || null,
            documentId: "",
            active: true,
          },
          handleUnauthorized
        );
        clientId = createdClient.id;
      }

      if (saleForm.type === "membership") {
        if (!clientId) {
          throw new Error("Selecciona o crea un cliente para vender una membresía");
        }
        const saveMembership = isMembershipRenewal ? renewMembership : assignMembership;
        const assignedMembership = await saveMembership(
          {
            clientId,
            planId: Number(saleForm.planId),
            startDate: saleForm.startDate || null,
            endDate: saleForm.endDate || null,
            paymentMethod: saleForm.paymentMethod,
            ...mixedPayment,
          },
          handleUnauthorized
        );
        const membershipQrData = {
          ...assignedMembership,
          accessToken: assignedMembership?.accessToken ?? "",
          qrPayload: assignedMembership?.qrPayload || assignedMembership?.accessToken || "",
          valid: assignedMembership?.valid ?? true,
        };
        if (!membershipQrData.qrPayload) {
          throw new Error("La membresía se registró, pero no se recibió el token para generar el QR");
        }
        setMembershipQr(membershipQrData);
        setShowMembershipQrSheet(true);
      } else {
        await sellProduct(
          {
            productId: Number(saleForm.productId),
            quantity: productQuantity,
            clientId,
            paymentMethod: saleForm.paymentMethod,
            ...mixedPayment,
          },
          handleUnauthorized
        );
      }

      resetSaleForm();
      await loadDashboard();
      loadSaleOptions();
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : "Error al registrar venta");
    } finally {
      setIsSaleSubmitting(false);
    }
  };

  const copyMembershipToken = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // ignore clipboard failures
    }
  };

  const handleMembershipPlanChange = (planId) => {
    const plan = plans.find((currentPlan) => currentPlan.id === Number(planId));
    const renewalStartDate = selectedClientActiveMembershipEndDate
      ? addDaysToInputDate(selectedClientActiveMembershipEndDate, 1)
      : "";
    const startDate = renewalStartDate || saleForm.startDate || undefined;
    const dates = plan ? getMembershipDates(plan, startDate) : {
      startDate: "",
      endDate: "",
    };

    setSaleForm({
      ...saleForm,
      planId,
      startDate: dates.startDate,
      endDate: dates.endDate,
    });
  };

  const handleMembershipStartDateChange = (startDate) => {
    setSaleForm({
      ...saleForm,
      startDate,
      endDate: selectedPlan && startDate ? addDaysToInputDate(startDate, selectedPlan.durationDays) : "",
    });
  };

  const buildMembershipDatesForClient = (client, plan = selectedPlan) => {
    const currentEndDate = dateValueToInput(client?.activeMembership?.endDate);
    const startDate = currentEndDate
      ? addDaysToInputDate(currentEndDate, 1)
      : saleForm.startDate || formatDateInput(new Date());

    return {
      startDate,
      endDate: plan && startDate ? addDaysToInputDate(startDate, plan.durationDays) : "",
    };
  };

  const handleSaleTypeChange = (type) => {
    if (type === "membership") {
      const dates = buildMembershipDatesForClient(selectedClient);
      setSaleForm({
        ...saleForm,
        type,
        productId: "",
        startDate: dates.startDate,
        endDate: dates.endDate,
      });
      return;
    }

    setSaleForm({
      ...saleForm,
      type,
      planId: "",
      startDate: "",
      endDate: "",
    });
  };

  const handleExistingSaleClientChange = (clientId) => {
    const client = clients.find((currentClient) => currentClient.id === Number(clientId));
    const dates = buildMembershipDatesForClient(client);

    setSaleForm({
      ...saleForm,
      clientId,
      startDate: saleForm.type === "membership" ? dates.startDate : saleForm.startDate,
      endDate: saleForm.type === "membership" ? dates.endDate : saleForm.endDate,
    });
  };

  const handleDeleteMovement = async (movement) => {
    if (!movement) return;

    setDeleteError(null);
    setIsDeleting(true);
    try {
      await deleteMovement(movement.id, handleUnauthorized);
      setDeleteTarget(null);
      await loadDashboard();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Error al eliminar movimiento");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <DeleteConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Eliminar movimiento"
        description={`Esta acción eliminará "${deleteTarget?.description ?? "este movimiento"}".`}
        error={deleteError}
        isSubmitting={isDeleting}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => handleDeleteMovement(deleteTarget)}
      />

      <Sheet
        open={showMembershipQrSheet}
        onOpenChange={(open) => {
          if (!open) {
            setShowMembershipQrSheet(false);
            setMembershipQr(null);
          }
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader className="border-b pr-12">
            <SheetTitle>QR de membresía</SheetTitle>
            <SheetDescription>
              Comparte este QR con el usuario para validar su acceso en la puerta.
            </SheetDescription>
          </SheetHeader>

          <div className="px-4 pb-4 pt-1">
            <MembershipQrCard
              membership={membershipQr}
              onCreateQrLink={(membershipId, data) =>
                createMembershipQrDownloadLink(membershipId, data, handleUnauthorized)
              }
              onCopyToken={copyMembershipToken}
            />

            <div className="mt-4 flex justify-end">
              <Button type="button" variant="outline" onClick={() => setShowMembershipQrSheet(false)}>
                Cerrar
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet
        open={showSaleSheet}
        onOpenChange={(open) => {
          if (!open) {
            resetSaleForm();
          } else {
            openSaleSheet();
          }
        }}
      >
        <SheetContent
          side={isMobileViewport ? "bottom" : "right"}
          className={cn(
            "gap-0 overflow-hidden p-0",
            isMobileViewport
              ? "h-[100dvh] max-h-[100dvh] border-t-0 data-[side=bottom]:data-starting-style:translate-y-full data-[side=bottom]:data-ending-style:translate-y-full"
              : "data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
          )}
        >
          <SheetHeader className="shrink-0 border-b px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-4 pr-14">
            <SheetTitle className="text-xl font-semibold tracking-tight">Nueva venta</SheetTitle>
            <SheetDescription>Membresía o producto, en pocos pasos.</SheetDescription>
          </SheetHeader>

          <form onSubmit={handleSaleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-7 overflow-y-auto px-5 py-5">
              {isSaleOptionsLoading && (
                <div className="flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Cargando opciones de venta...
                </div>
              )}

              <Segmented
                size="lg"
                ariaLabel="Tipo de venta"
                value={saleForm.type}
                onChange={handleSaleTypeChange}
                options={[
                  { value: "membership", label: "Membresía", icon: CreditCard },
                  { value: "product", label: "Producto", icon: Package },
                ]}
              />

              <SaleSection
                step={1}
                title="Cliente"
                hint={saleForm.type === "product" ? "Opcional" : undefined}
              >
                <Segmented
                  ariaLabel="Tipo de cliente"
                  value={saleForm.clientMode}
                  onChange={(mode) =>
                    setSaleForm(
                      mode === "new"
                        ? { ...saleForm, clientMode: "new", clientId: "" }
                        : { ...saleForm, clientMode: "existing", client: { ...EMPTY_SALE_CLIENT } }
                    )
                  }
                  options={[
                    { value: "new", label: "Nuevo", icon: UserPlus },
                    { value: "existing", label: "Existente", icon: Users },
                  ]}
                />

                {saleForm.clientMode === "existing" ? (
                  <div className="space-y-2.5">
                    <SearchField
                      id="saleClientSearch"
                      value={saleClientSearch}
                      onChange={setSaleClientSearch}
                      placeholder="Buscar por nombre, teléfono o DNI"
                    />
                    <div role="radiogroup" aria-label="Cliente" className="space-y-2">
                      {saleForm.type === "product" && !saleClientSearch && (
                        <ChoiceCard
                          selected={!saleForm.clientId}
                          onSelect={() => handleExistingSaleClientChange("")}
                          title="Venta general"
                          subtitle="Sin cliente asociado"
                          leading={
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                              <ShoppingCart className="size-4" />
                            </span>
                          }
                        />
                      )}
                      {visibleSaleClients.map((client) => {
                        const membership = client.activeMembership;
                        const subtitle =
                          client.active === false
                            ? "Inactivo"
                            : membership
                              ? `${membership.planName ?? "Membresía"} · hasta ${formatDisplayDate(dateValueToInput(membership.endDate))}`
                              : "Sin membresía activa";
                        return (
                          <ChoiceCard
                            key={client.id}
                            selected={saleForm.clientId === String(client.id)}
                            onSelect={() => handleExistingSaleClientChange(String(client.id))}
                            title={fullName(client)}
                            subtitle={subtitle}
                            leading={
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-tone-2 text-xs font-semibold text-tone-2-foreground">
                                {getInitials(fullName(client))}
                              </span>
                            }
                          />
                        );
                      })}
                      {!isSaleOptionsLoading && visibleSaleClients.length === 0 && (
                        <p className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                          {saleClientSearch ? "Ningún cliente coincide." : "Aún no hay clientes."}
                        </p>
                      )}
                      {hiddenSaleClientCount > 0 && (
                        <p className="px-1 text-xs text-muted-foreground">
                          +{hiddenSaleClientCount} clientes más · escribe para filtrar
                        </p>
                      )}
                    </div>
                    {selectedClientActiveMembership && (
                      <p className="rounded-2xl bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
                        {selectedClientMembershipNotice} hasta{" "}
                        {formatDisplayDate(selectedClientActiveMembershipEndDate)}. La nueva
                        membresía iniciará el{" "}
                        {formatDisplayDate(addDaysToInputDate(selectedClientActiveMembershipEndDate, 1))}.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="saleFirstName" className="text-xs text-muted-foreground">Nombres</Label>
                      <Input
                        id="saleFirstName"
                        className="h-11 rounded-2xl"
                        autoComplete="off"
                        value={saleForm.client.firstName}
                        onChange={(event) =>
                          setSaleForm({
                            ...saleForm,
                            client: { ...saleForm.client, firstName: sanitizeTextInput(event.target.value) },
                          })
                        }
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="saleLastName" className="text-xs text-muted-foreground">Apellidos</Label>
                      <Input
                        id="saleLastName"
                        className="h-11 rounded-2xl"
                        autoComplete="off"
                        value={saleForm.client.lastName}
                        onChange={(event) =>
                          setSaleForm({
                            ...saleForm,
                            client: { ...saleForm.client, lastName: sanitizeTextInput(event.target.value) },
                          })
                        }
                        required
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="salePhone" className="text-xs text-muted-foreground">
                        Teléfono <span className="font-normal">(opcional)</span>
                      </Label>
                      <Input
                        id="salePhone"
                        className="h-11 rounded-2xl"
                        type="tel"
                        inputMode="numeric"
                        maxLength={9}
                        pattern="[0-9]{9}"
                        title="Ingresa exactamente 9 dígitos"
                        placeholder="9 dígitos"
                        value={saleForm.client.phone}
                        onChange={(event) =>
                          setSaleForm({
                            ...saleForm,
                            client: { ...saleForm.client, phone: sanitizePhoneInput(event.target.value) },
                          })
                        }
                      />
                    </div>
                  </div>
                )}
              </SaleSection>

              {saleForm.type === "membership" ? (
                <SaleSection step={2} title="Plan">
                  <div role="radiogroup" aria-label="Plan de membresía" className="grid gap-2 sm:grid-cols-2">
                    {plans.map((plan) => (
                      <ChoiceCard
                        key={plan.id}
                        selected={saleForm.planId === String(plan.id)}
                        onSelect={() => handleMembershipPlanChange(String(plan.id))}
                        title={plan.name}
                        subtitle={`${plan.durationDays} días`}
                        aside={formatCurrency(plan.price)}
                      />
                    ))}
                    {!isSaleOptionsLoading && plans.length === 0 && (
                      <p className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground sm:col-span-2">
                        No hay planes registrados.
                      </p>
                    )}
                  </div>
                  {selectedPlan && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <DateField
                        id="saleStartDate"
                        label="Inicio"
                        value={saleForm.startDate}
                        onChange={handleMembershipStartDateChange}
                      />
                      <DateField
                        id="saleEndDate"
                        label="Fin"
                        value={saleForm.endDate}
                        onChange={(endDate) => setSaleForm({ ...saleForm, endDate })}
                      />
                    </div>
                  )}
                </SaleSection>
              ) : (
                <SaleSection step={2} title="Producto">
                  <SearchField
                    id="saleProductSearch"
                    value={saleProductSearch}
                    onChange={setSaleProductSearch}
                    placeholder="Buscar producto"
                  />
                  <div role="radiogroup" aria-label="Producto" className="space-y-2">
                    {visibleSaleProducts.map((product) => {
                      const outOfStock = Number(product.stock) <= 0;
                      return (
                        <ChoiceCard
                          key={product.id}
                          selected={saleForm.productId === String(product.id)}
                          disabled={outOfStock}
                          onSelect={() =>
                            setSaleForm({ ...saleForm, productId: String(product.id), quantity: "1" })
                          }
                          title={product.name}
                          subtitle={outOfStock ? "Sin stock" : `Stock: ${product.stock}`}
                          aside={formatCurrency(product.price)}
                        />
                      );
                    })}
                    {!isSaleOptionsLoading && visibleSaleProducts.length === 0 && (
                      <p className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                        {saleProductSearch ? "Ningún producto coincide." : "No hay productos."}
                      </p>
                    )}
                  </div>
                  {selectedProduct && (
                    <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/60 px-4 py-2.5">
                      <span className="text-sm font-medium">Cantidad</span>
                      <QuantityStepper
                        value={saleForm.quantity}
                        max={Number(selectedProduct.stock) || undefined}
                        onChange={(quantity) => setSaleForm({ ...saleForm, quantity })}
                      />
                    </div>
                  )}
                </SaleSection>
              )}

              <SaleSection step={3} title="Pago">
                <Segmented
                  ariaLabel="Método de pago"
                  value={saleForm.paymentMethod}
                  onChange={(paymentMethod) => setSaleForm({ ...saleForm, paymentMethod })}
                  options={paymentMethodOptions.map((option) => ({
                    ...option,
                    icon: PAYMENT_METHOD_ICONS[option.value],
                  }))}
                />
                {saleForm.paymentMethod === "MIXTO" && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="saleYapeAmount" className="text-xs text-muted-foreground">En Yape</Label>
                      <Input
                        id="saleYapeAmount"
                        className="h-11 rounded-2xl"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={saleForm.yapeAmount}
                        onChange={(event) => setSaleForm({ ...saleForm, yapeAmount: event.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="saleCashAmount" className="text-xs text-muted-foreground">En efectivo</Label>
                      <Input
                        id="saleCashAmount"
                        className="h-11 rounded-2xl"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={saleForm.cashAmount}
                        onChange={(event) => setSaleForm({ ...saleForm, cashAmount: event.target.value })}
                        required
                      />
                    </div>
                  </div>
                )}
              </SaleSection>
            </div>

            <div className="shrink-0 space-y-3 border-t bg-popover px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
              {saleError && (
                <p className="text-sm text-destructive" role="alert">
                  {saleError}
                </p>
              )}
              <div className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">Total</p>
                  <p className="truncate text-2xl font-semibold tracking-tight tabular-nums">
                    {formatCurrency(saleAmount ?? 0)}
                  </p>
                </div>
                <Button
                  type="submit"
                  size="lg"
                  className="h-12 rounded-full px-6 text-[15px]"
                  disabled={isSaleSubmitting || isSaleOptionsLoading || !isSaleReady}
                >
                  {isSaleSubmitting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ShoppingCart className="size-4" />
                  )}
                  {isSaleSubmitting ? "Registrando..." : "Registrar venta"}
                </Button>
              </div>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <section aria-labelledby="dashboard-summary" className="space-y-3">
        <h2 id="dashboard-summary" className="text-xl font-semibold tracking-tight">
          Resumen de hoy
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {isLoading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-36 rounded-3xl sm:h-44" />
            ))
          ) : (
            <>
              <ToneStatCard
                tone={1}
                icon={Users}
                label="Clientes"
                value={data?.totalClients ?? 0}
                hint="Registrados en el gimnasio"
                actionLabel="Ver clientes"
                onAction={onNavigate ? () => onNavigate("clients") : undefined}
              />
              <ToneStatCard
                tone={2}
                icon={Activity}
                label="Membresías activas"
                value={data?.activeMemberships ?? 0}
                progress={activeMembershipRate}
                actionLabel="Ver membresías"
                onAction={onNavigate ? () => onNavigate("memberships") : undefined}
              />
              <ToneStatCard
                tone={3}
                icon={Package}
                label="Productos"
                value={data?.totalProducts ?? 0}
                hint="En catálogo"
                actionLabel="Ver productos"
                onAction={onNavigate ? () => onNavigate("products") : undefined}
              />
              <ToneStatCard
                tone={4}
                icon={TrendingUp}
                label="Ingresos de hoy"
                value={formatCurrency(data?.todayRevenue ?? 0)}
                hint="Ventas y membresías"
                actionLabel="Nueva venta"
                onAction={openSaleSheet}
              />
            </>
          )}
        </div>
      </section>

      <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-3">
        <PageCard title="Movimientos recientes" className="lg:col-span-2">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : data?.recentMovements?.length ? (
            <>
              <ul className="-mt-1">
                {paginatedRecentMovements.map((movement) => (
                  <MovementRow
                    key={movement.id}
                    movement={movement}
                    canDeleteMovements={canDeleteMovements}
                    canViewAudit={canViewAudit}
                    onDelete={(target) => {
                      setDeleteTarget(target);
                      setDeleteError(null);
                    }}
                  />
                ))}
              </ul>
            {totalMovementPages > 1 && (
              <div className="mt-4 flex flex-col items-start gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-start sm:gap-3">
                <Pagination className="mx-0 w-auto">
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious
                        disabled={movementPage === 1}
                        onClick={() => setMovementPage((page) => Math.max(1, page - 1))}
                      />
                    </PaginationItem>
                    {movementPageNumbers.map((page) => (
                      <PaginationItem key={page}>
                        <PaginationButton
                          isActive={movementPage === page}
                          aria-label={`Ir a pagina ${page}`}
                          onClick={() => setMovementPage(page)}
                        >
                          {page}
                        </PaginationButton>
                      </PaginationItem>
                    ))}
                    <PaginationItem>
                      <PaginationNext
                        disabled={movementPage === totalMovementPages}
                        onClick={() =>
                          setMovementPage((page) => Math.min(totalMovementPages, page + 1))
                        }
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
                <p className="text-sm text-muted-foreground">
                  Mostrando {visibleMovementStart}-{visibleMovementEnd} de{" "}
                  {recentMovements.length}
                </p>
              </div>
            )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Aún no hay movimientos registrados.
            </p>
          )}
        </PageCard>

        <div className="flex flex-col gap-4 sm:gap-5">
          <PageCard title="Clientes activos">
            {isLoading ? (
              <Skeleton className="h-24 w-full rounded-xl" />
            ) : (
              <div className="flex items-center gap-5">
                <ProgressRing value={activeMembershipRate} />
                <p className="border-l pl-5 text-sm text-muted-foreground">
                  {data?.activeMemberships ?? 0} de {data?.totalClients ?? 0} clientes tienen una
                  membresía vigente.
                </p>
              </div>
            )}
          </PageCard>

          <div className="flex items-center gap-4 rounded-3xl border border-border/70 bg-card p-5 shadow-soft">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <ShoppingCart className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold tracking-tight">Nueva venta</p>
              <p className="text-sm text-muted-foreground">Membresías o productos.</p>
            </div>
            <Button type="button" className="rounded-full px-4" onClick={openSaleSheet}>
              Registrar
              <ArrowRight />
            </Button>
          </div>
        </div>
      </div>

      <Button
        type="button"
        aria-label="Nueva venta"
        title="Nueva venta"
        className={cn(
          "fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-4 z-40 h-14 rounded-full px-4 shadow-lg transition-all duration-200 sm:px-5 md:bottom-6 md:right-6 lg:hidden",
          isSaleFabVisible
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-2 opacity-0"
        )}
        onClick={openSaleSheet}
      >
        <ShoppingCart className="size-5" />
        <span className="hidden sm:inline">Nueva venta</span>
      </Button>
    </div>
  );
}

export default Dashboard;
