import { Fragment, useCallback, useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent, type ReactNode, type SyntheticEvent } from "react";
import type { ClientResponse, DashboardResponse, MembershipPlanResponse, MovementResponse, PaymentMethod, ProductResponse } from "@/types/api";
import type { PageId, PendingAction } from "@/next/components/nav-items";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Hourglass,
  MessageCircle,
  RefreshCw,
  ScanLine,
  Banknote,
  CreditCard,
  Loader2,
  Package,
  QrCode,
  ShoppingCart,
  Smartphone,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  WalletCards,
  type AppIcon,
} from "@/next/components/icons";
import {
  ChoiceCard,
  choiceGroupClass,
  getInitials,
  QuantityStepper,
  SearchField,
} from "@/next/components/sale/SaleFormParts";
import DeleteConfirmationDialog from "@/next/components/DeleteConfirmationDialog";
import { fieldInputClass, FormDate, FormRow, FormSection, SheetIntro } from "@/next/components/ios-form";
import MembershipQrCard from "@/next/components/MembershipQrCard";
import { copyWithToast } from "@/next/components/Toast";
import PageCard from "@/next/components/PageCard";
import { Button } from "@/next/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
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
  updateClient,
} from "@/lib/api";
import {
  formatCurrency,
  formatDate,
  formatPaymentMethod,
  fullName,
  MOVEMENT_TYPE_LABELS,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import { MovementRow, TINTS, type TintName } from "@/next/components/movements";
import type { QrMembership } from "@/next/components/MembershipQrCard";
import { buildWhatsappReminderUrl, getMembershipDaysRemaining } from "@/lib/memberships";
import { blockNonDecimalKey, sanitizeDecimalInput } from "@/lib/inputs";

type SaleType = "membership" | "product";
type ClientMode = "new" | "existing" | "";
type SaleStepId = "type" | "client" | "plan" | "product" | "pay";

type SaleClientForm = {
  firstName: string;
  lastName: string;
  phone: string;
  documentId: string;
  active: boolean;
};

type SaleForm = {
  type: SaleType;
  clientMode: ClientMode;
  clientId: string;
  planId: string;
  productId: string;
  quantity: string;
  startDate: string;
  endDate: string;
  paymentMethod: PaymentMethod;
  yapeAmount: string;
  cashAmount: string;
  client: SaleClientForm;
};

const EMPTY_SALE_CLIENT: SaleClientForm = {
  firstName: "",
  lastName: "",
  phone: "",
  documentId: "",
  active: true,
};

const EMPTY_SALE_FORM: SaleForm = {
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

const RECENT_MOVEMENTS_PAGE_SIZE = 6;
const SALE_CLIENT_LIST_LIMIT = 30;
const SALE_CLIENT_PREVIEW_LIMIT = 5;
// "Cobrar" step: what each payment method means, in plain words.
const SALE_PAYMENT_OPTIONS: { value: PaymentMethod; label: string; description: string; icon: AppIcon; tint: string }[] = [
  { value: "EFECTIVO", label: "Efectivo", description: "Paga todo en efectivo", icon: Banknote, tint: "bg-ios-green/14 text-ios-green" },
  { value: "YAPE", label: "Yape", description: "Paga todo por Yape", icon: Smartphone, tint: "bg-ios-purple/12 text-ios-purple" },
  { value: "MIXTO", label: "Yape + efectivo", description: "Una parte por Yape y el resto en efectivo", icon: WalletCards, tint: "bg-ios-teal/14 text-ios-teal" },
];

// Steps of the sale wizard; one question per screen.
const SALE_STEPS: Record<SaleType, SaleStepId[]> = {
  membership: ["type", "client", "plan", "pay"],
  product: ["type", "product", "client", "pay"],
};
const SALE_STEP_TITLES: Record<SaleStepId, string> = {
  type: "¿Qué vas a vender?",
  client: "¿Para quién es?",
  plan: "Elige el plan",
  product: "Elige el producto",
  pay: "Cobrar",
};

function toCents(value: number | string | null | undefined) {
  return Math.round(Number(value || 0) * 100);
}

function normalizeSearch(value: unknown) {
  return String(value ?? "")
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
const TEXT_ONLY_INPUT_PATTERN = /[^\p{L}\s]/gu;
const TEXT_ONLY_VALUE_PATTERN = /^[\p{L}\s]+$/u;
const NINE_DIGIT_PHONE_PATTERN = /^\d{9}$/;
const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;

function sanitizeTextInput(value: string) {
  return value.replace(TEXT_ONLY_INPUT_PATTERN, "");
}

function sanitizePhoneInput(value: string) {
  return value.replace(/\D/g, "").slice(0, 9);
}

function sanitizePositiveIntegerInput(value: string) {
  return value.replace(/\D/g, "").replace(/^0+/, "");
}

function preventInvalidQuantityKey(event: KeyboardEvent) {
  if (event.key.length === 1 && !/\d/.test(event.key)) {
    event.preventDefault();
  }
}

function preventInvalidQuantityBeforeInput(event: SyntheticEvent & { data?: string | null }) {
  const data = event.data;
  if (data && /\D/.test(data)) {
    event.preventDefault();
  }
}

function preventInvalidQuantityPaste(event: ClipboardEvent) {
  const value = event.clipboardData.getData("text");
  if (!POSITIVE_INTEGER_PATTERN.test(value)) {
    event.preventDefault();
  }
}

function formatDateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDisplayDate(dateValue: string) {
  if (!dateValue) return "";
  const [year, month, day] = dateValue.split("-");
  return `${day}/${month}/${year}`;
}

function dateValueToInput(dateValue: string | null | undefined) {
  if (!dateValue) {
    return "";
  }

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return formatDateInput(date);
}

function addDaysToInputDate(dateValue: string, days: number | string) {
  const [year, month, day] = dateValue.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + Number(days || 0));
  return formatDateInput(date);
}

function getMembershipDates(plan: MembershipPlanResponse | undefined, startDate = formatDateInput(new Date())) {
  if (!plan) {
    return { startDate, endDate: "" };
  }

  return {
    startDate,
    endDate: addDaysToInputDate(startDate, plan.durationDays),
  };
}

const BUSINESS_TIME_ZONE = "America/Lima";
const longDateFormatter = new Intl.DateTimeFormat("es-PE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: BUSINESS_TIME_ZONE,
});
const hourFormatter = new Intl.DateTimeFormat("es-PE", {
  hour: "numeric",
  hour12: false,
  timeZone: BUSINESS_TIME_ZONE,
});

function greetingFor(date: Date) {
  const hour = Number(hourFormatter.format(date));
  if (hour < 12) return "Buenos días";
  if (hour < 19) return "Buenas tardes";
  return "Buenas noches";
}

/** Card in the style of Apple Health: colored icon + title, big value, tappable. */
function HealthCard({
  tint,
  icon: Icon,
  label,
  value,
  detail,
  onClick,
  children,
  className,
}: {
  tint: TintName;
  icon: AppIcon;
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  onClick?: () => void;
  children?: ReactNode;
  className?: string;
}) {
  const colors = TINTS[tint] ?? TINTS.blue;
  const Wrapper = onClick ? "button" : "div";
  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-3xl bg-card p-4 text-left text-card-foreground shadow-soft outline-none sm:p-5",
        onClick && "transition-transform active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      <div className="flex items-center gap-1.5">
        <Icon className={cn("size-4.5 shrink-0", colors.text)} weight="fill" />
        <span className={cn("min-w-0 flex-1 truncate text-sm font-semibold", colors.text)}>{label}</span>
        {onClick && <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" weight="bold" />}
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-3xl font-bold tracking-tight tabular-nums">{value}</p>
          {detail && <p className="mt-0.5 truncate text-sm text-muted-foreground">{detail}</p>}
        </div>
        {children}
      </div>
    </Wrapper>
  );
}

const EXPIRING_WINDOW_DAYS = 7;
const EXPIRING_VISIBLE = 5;

const expiryDateFormatter = new Intl.DateTimeFormat("es-PE", { weekday: "short", day: "numeric", month: "short" });

// The expiry date itself ("Vence el jue 10 dic"), as the gym asked. Date-only values are
// read as local dates: `new Date("2026-12-10")` is UTC midnight, the day before in Peru.
function expiringLabel(endDate: string | null | undefined) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(endDate ?? ""));
  if (!match) return "Por vencer";
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return `Vence el ${expiryDateFormatter.format(date).replace(/\./g, "").replace(",", "")}`;
}

function initials(client: Pick<ClientResponse, "firstName" | "lastName">) {
  return `${client.firstName?.[0] ?? ""}${client.lastName?.[0] ?? ""}`.toUpperCase();
}

const NO_MEMBERSHIP_CLIENT_TONE = { avatar: "bg-ios-blue/12 text-ios-blue", text: "text-muted-foreground" };

/**
 * Traffic-light colours for a client in the sale's client list, same rule as the Clients page:
 * green active, orange ≤7 days, red ≤3 days, accent when scheduled, blue (muted text) without membership.
 */
function saleClientTone(client: ClientResponse): { avatar: string; text: string } {
  const membership = client.activeMembership;
  if (client.active === false || !membership) return NO_MEMBERSHIP_CLIENT_TONE;
  if (membership.status === "PENDING") return { avatar: "bg-primary/12 text-primary", text: "text-primary" };
  const days = getMembershipDaysRemaining(client);
  if (days <= 3) return { avatar: "bg-ios-red/12 text-ios-red", text: "text-ios-red" };
  if (days <= 7) return { avatar: "bg-ios-orange/14 text-ios-orange", text: "text-ios-orange" };
  return { avatar: "bg-ios-green/14 text-ios-green", text: "text-ios-green" };
}

/** One client whose membership ends soon: who, when, and the two things reception does about it. */
function ExpiringRow({
  client,
  canRenew,
  onRenew,
  onOpen,
}: {
  client: ClientResponse;
  canRenew: boolean;
  onRenew: (client: ClientResponse) => void;
  onOpen: (client: ClientResponse) => void;
}) {
  const days = getMembershipDaysRemaining(client);
  const urgent = days <= 3;
  const reminderUrl = buildWhatsappReminderUrl(client);

  return (
    <li className="group/row flex items-center gap-3 sm:gap-4">
      <span
        className={cn(
          "flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-sm font-semibold",
          urgent ? TINTS.red.soft : TINTS.orange.soft
        )}
        aria-hidden="true"
        onClick={() => onOpen(client)}
      >
        {initials(client)}
      </span>
      <div className="flex min-w-0 flex-1 items-center gap-3 border-b border-border/70 py-3 group-last/row:border-0">
        {/* Tapping the name opens the client's card; looks exactly like plain text (no chevron). */}
        <button
          type="button"
          onClick={() => onOpen(client)}
          className="min-w-0 flex-1 text-left outline-none focus-visible:underline"
        >
          <span className="block truncate font-medium">{fullName(client)}</span>
          <span className="block truncate text-sm text-muted-foreground">
            <span className={cn("font-medium", urgent ? TINTS.red.text : TINTS.orange.text)}>
              {expiringLabel(client.activeMembership?.endDate)}
            </span>
            {client.activeMembership?.planName ? ` · ${client.activeMembership.planName}` : ""}
          </span>
        </button>
        {reminderUrl && (
          <a
            href={reminderUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={`Enviar recordatorio por WhatsApp a ${fullName(client)}`}
            title="Recordatorio por WhatsApp"
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full transition-transform outline-none active:scale-90 focus-visible:ring-2 focus-visible:ring-ring",
              TINTS.green.soft
            )}
          >
            <MessageCircle className="size-5" weight="fill" />
          </a>
        )}
        {canRenew && (
          <button
            type="button"
            onClick={() => onRenew(client)}
            className="inline-flex h-9 shrink-0 items-center rounded-full bg-primary/12 px-3.5 text-sm font-semibold text-primary transition-transform outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring"
          >
            Renovar
          </button>
        )}
      </div>
    </li>
  );
}

const clientDateFormatter = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", year: "numeric" });

function formatLongDate(dateValue: string | null | undefined) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateValue ?? ""));
  const date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(dateValue ?? "");
  return Number.isNaN(date.getTime()) ? "—" : clientDateFormatter.format(date);
}

function daysLeftText(days: number) {
  if (!Number.isFinite(days)) return null;
  if (days < 0) return "Ya venció";
  if (days === 0) return "Vence hoy";
  if (days === 1) return "Queda 1 día";
  return `Quedan ${days} días`;
}

function DetailRow({ label, value, note, noteClass }: { label: string; value: ReactNode; note?: ReactNode; noteClass?: string }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
      <span className="shrink-0 text-base">{label}</span>
      <span className="min-w-0 text-right">
        <span className="block text-base tabular-nums text-muted-foreground">{value}</span>
        {note && <span className={cn("block text-[13px]", noteClass)}>{note}</span>}
      </span>
    </div>
  );
}

/** The client's card from "Por vencer esta semana": who, their membership, and the two quick actions. */
function ExpiringClientSheet({
  client,
  canRenew,
  onRenew,
  onClose,
}: {
  client: ClientResponse | null;
  canRenew: boolean;
  onRenew: (client: ClientResponse) => void;
  onClose: () => void;
}) {
  const membership = client?.activeMembership;
  const days = client ? getMembershipDaysRemaining(client) : Number.POSITIVE_INFINITY;
  const urgent = days <= 3;
  const tint = urgent ? TINTS.red : TINTS.orange;
  const reminderUrl = client ? buildWhatsappReminderUrl(client) : null;
  const actionClass =
    "flex flex-col items-center gap-1.5 rounded-2xl bg-card px-2 py-3 text-xs font-medium text-primary shadow-soft transition-transform outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <Sheet open={Boolean(client)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent presentation="card">
        {client && (
          <>
            <div className="flex flex-col items-center gap-2 px-12 pt-2 text-center">
              <span
                className={cn("flex size-20 items-center justify-center rounded-full text-2xl font-semibold", tint.soft)}
                aria-hidden="true"
              >
                {initials(client)}
              </span>
              <SheetTitle className="text-xl font-semibold tracking-tight">{fullName(client)}</SheetTitle>
              <SheetDescription>
                {[client.phone || "Sin teléfono", client.documentId].filter(Boolean).join(" · ")}
              </SheetDescription>
              <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium", tint.soft)}>
                <span className={cn("size-1.5 rounded-full", urgent ? "bg-ios-red" : "bg-ios-orange")} aria-hidden="true" />
                {expiringLabel(membership?.endDate)}
              </span>
            </div>

            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
              {(reminderUrl || canRenew) && (
                <div className={cn("grid gap-2", reminderUrl && canRenew ? "grid-cols-2" : "grid-cols-1")}>
                  {reminderUrl && (
                    <a href={reminderUrl} target="_blank" rel="noreferrer" className={actionClass}>
                      <MessageCircle className="size-6" weight="fill" />
                      WhatsApp
                    </a>
                  )}
                  {canRenew && (
                    <button type="button" className={actionClass} onClick={() => onRenew(client)}>
                      <RefreshCw className="size-6" weight="fill" />
                      Renovar
                    </button>
                  )}
                </div>
              )}

              <FormSection title="Membresía">
                <DetailRow label="Plan" value={membership?.planName ?? "—"} />
                <DetailRow label="Empezó" value={formatLongDate(membership?.startDate)} />
                <DetailRow
                  label="Vence"
                  value={formatLongDate(membership?.endDate)}
                  note={daysLeftText(days)}
                  noteClass={tint.text}
                />
                <DetailRow label="Cliente desde" value={formatLongDate(client.createdAt)} />
              </FormSection>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function ProgressRing({
  value,
  size = 96,
  stroke = 10,
  tint = "blue",
  showLabel = true,
}: {
  value: number;
  size?: number;
  stroke?: number;
  tint?: TintName;
  showLabel?: boolean;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.min(100, Math.max(0, value)) / 100);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-foreground/8" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={cn("transition-[stroke-dashoffset] duration-700", (TINTS[tint] ?? TINTS.blue).stroke)}
        />
      </svg>
      {showLabel && (
        <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums">
          {value}%
        </span>
      )}
    </div>
  );
}

type DashboardProps = {
  onNavigate: (page: PageId) => void;
  onRenew?: (clientId: number) => void;
  pendingAction?: PendingAction | null;
  onActionHandled?: () => void;
};

function Dashboard({ onNavigate, onRenew, pendingAction = null, onActionHandled }: DashboardProps) {
  const { logout, user } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [clients, setClients] = useState<ClientResponse[]>([]);
  const [expiringClients, setExpiringClients] = useState<ClientResponse[]>([]);
  const [isExpiringLoading, setIsExpiringLoading] = useState(true);
  const [plans, setPlans] = useState<MembershipPlanResponse[]>([]);
  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSaleSheet, setShowSaleSheet] = useState(false);
  const [saleForm, setSaleForm] = useState<SaleForm>(EMPTY_SALE_FORM);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [isSaleOptionsLoading, setIsSaleOptionsLoading] = useState(false);
  const [saleOptionsLoaded, setSaleOptionsLoaded] = useState(false);
  const [isSaleSubmitting, setIsSaleSubmitting] = useState(false);
  const [membershipQr, setMembershipQr] = useState<QrMembership | null>(null);
  const [expiringDetailClient, setExpiringDetailClient] = useState<ClientResponse | null>(null);
  const [showMembershipQrSheet, setShowMembershipQrSheet] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MovementResponse | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaleFabVisible, setIsSaleFabVisible] = useState(true);
  const [saleClientSearch, setSaleClientSearch] = useState("");
  const [saleProductSearch, setSaleProductSearch] = useState("");
  const [saleStep, setSaleStep] = useState(0);
  const [saleStepDirection, setSaleStepDirection] = useState(1);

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

  // Clients whose active membership ends within the next week, soonest first.
  const loadExpiringClients = useCallback(async () => {
    setIsExpiringLoading(true);
    try {
      const clientsData = await listClients(handleUnauthorized);
      const expiring = clientsData
        .filter((client) => client.active !== false && client.activeMembership?.status === "ACTIVE")
        .map((client) => ({ client, days: getMembershipDaysRemaining(client) }))
        .filter(({ days }) => days >= 0 && days <= EXPIRING_WINDOW_DAYS)
        .sort((a, b) => a.days - b.days)
        .map(({ client }) => client);
      setExpiringClients(expiring);
    } catch {
      setExpiringClients([]);
    } finally {
      setIsExpiringLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    loadDashboard();
    loadExpiringClients();
  }, [loadDashboard, loadExpiringClients]);

  const recentMovements = data?.recentMovements ?? [];
  const firstName = (user?.name || user?.username || "").trim().split(/\s+/)[0] ?? "";
  const canRenewMemberships = user?.role === "SUDO" || user?.role === "ADMIN" || user?.role === "USER";

  const activeMembershipRate = data?.totalClients
    ? Math.round(((data?.activeMemberships ?? 0) / data.totalClients) * 100)
    : 0;

  useEffect(() => {
    if (isLoading) {
      hasUserScrolledDashboardRef.current = false;
      setIsSaleFabVisible(true);
    }
  }, [isLoading]);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 768px)");
    let animationFrame: number | null = null;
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
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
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
    setSaleStep(0);
    setShowSaleSheet(true);

    if (!saleOptionsLoaded && !isSaleOptionsLoading) {
      loadSaleOptions();
    }
  };

  // "Nueva venta" from the bottom bar's "+" menu (see BottomNav): open the sheet once, then consume it.
  useEffect(() => {
    if (pendingAction === "sale") {
      openSaleSheet();
      onActionHandled?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAction]);

  const resetSaleForm = () => {
    setSaleForm({
      ...EMPTY_SALE_FORM,
      client: { ...EMPTY_SALE_CLIENT },
    });
    setSaleError(null);
    setSaleStep(0);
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
        ? Number(selectedProduct.price) * Number(saleForm.quantity || 0)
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

  const saleSteps = SALE_STEPS[saleForm.type] ?? SALE_STEPS.membership;
  const currentSaleStep = saleSteps[saleStep] ?? "type";
  const isLastSaleStep = saleStep === saleSteps.length - 1;
  const isSaleClientFormValid =
    TEXT_ONLY_VALUE_PATTERN.test(saleForm.client.firstName.trim()) &&
    TEXT_ONLY_VALUE_PATTERN.test(saleForm.client.lastName.trim());
  const isMixedPaymentValid =
    saleForm.paymentMethod !== "MIXTO" ||
    (saleForm.yapeAmount !== "" &&
      saleForm.cashAmount !== "" &&
      Number(saleForm.yapeAmount) >= 0 &&
      Number(saleForm.cashAmount) >= 0 &&
      toCents(saleForm.yapeAmount) + toCents(saleForm.cashAmount) === toCents(saleAmount));
  const saleStepReady = {
    type: true,
    client:
      saleForm.clientMode === "new"
        ? isSaleClientFormValid
        : selectedClient
          ? isSaleClientFormValid
          : saleForm.type === "product",
    plan: Boolean(selectedPlan) && Boolean(saleForm.startDate) && Boolean(saleForm.endDate),
    product: Boolean(selectedProduct) && POSITIVE_INTEGER_PATTERN.test(saleForm.quantity),
    pay: isSaleReady && isMixedPaymentValid,
  };
  const saleClientSummary =
    saleForm.clientMode === "new"
      ? `${saleForm.client.firstName} ${saleForm.client.lastName}`.trim() + " (nuevo)"
      : selectedClient
        ? fullName(selectedClient)
        : "Venta general";

  const goToSaleStep = (index: number) => {
    setSaleStepDirection(index > saleStep ? 1 : -1);
    setSaleError(null);
    setSaleStep(index);
  };

  const chooseSaleType = (type: SaleType) => {
    setSaleForm({
      ...EMPTY_SALE_FORM,
      client: { ...EMPTY_SALE_CLIENT },
      type,
      // Products can be a general sale (no client); memberships always need someone.
      clientMode: type === "product" ? "existing" : "",
    });
    setSaleClientSearch("");
    setSaleProductSearch("");
    setSaleStepDirection(1);
    setSaleError(null);
    setSaleStep(1);
  };

  const chooseNewSaleClient = () => {
    const dates = buildMembershipDatesForClient(null);
    setSaleForm({
      ...saleForm,
      clientMode: "new",
      clientId: "",
      client: { ...EMPTY_SALE_CLIENT },
      startDate: saleForm.type === "membership" ? dates.startDate : saleForm.startDate,
      endDate: saleForm.type === "membership" ? dates.endDate : saleForm.endDate,
    });
  };

  const handleSaleMixedYapeChange = (value: string) => {
    const remaining = Math.max(0, toCents(saleAmount) - toCents(value)) / 100;
    setSaleForm({ ...saleForm, yapeAmount: value, cashAmount: value === "" ? "" : remaining.toFixed(2) });
  };

  const handleSaleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isLastSaleStep) {
      if (saleStepReady[currentSaleStep]) goToSaleStep(saleStep + 1);
      return;
    }
    setSaleError(null);
    setIsSaleSubmitting(true);

    try {
      let clientId = saleForm.clientId ? Number(saleForm.clientId) : null;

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
        if (toCents(yape) + toCents(cash) !== toCents(saleAmount)) {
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
      } else if (selectedClient) {
        const firstName = saleForm.client.firstName.trim();
        const lastName = saleForm.client.lastName.trim();
        const phone = saleForm.client.phone.trim();
        const changed =
          firstName !== (selectedClient.firstName ?? "") ||
          lastName !== (selectedClient.lastName ?? "") ||
          phone !== (selectedClient.phone ?? "");

        if (changed) {
          if (!firstName || !TEXT_ONLY_VALUE_PATTERN.test(firstName)) {
            throw new Error("Ingresa nombres solo con letras y espacios");
          }
          if (!lastName || !TEXT_ONLY_VALUE_PATTERN.test(lastName)) {
            throw new Error("Ingresa apellidos solo con letras y espacios");
          }
          if (phone && !NINE_DIGIT_PHONE_PATTERN.test(phone)) {
            throw new Error("El teléfono debe tener exactamente 9 dígitos");
          }
          await updateClient(
            selectedClient.id,
            {
              firstName,
              lastName,
              phone: phone || null,
              documentId: selectedClient.documentId ?? null,
              active: selectedClient.active ?? true,
            },
            handleUnauthorized
          );
        }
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
            quantity: Number(saleForm.quantity),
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

  const copyMembershipToken = async (value: string) => {
    await copyWithToast(value, "Token copiado");
  };

  const handleMembershipPlanChange = (planId: string) => {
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

  const handleMembershipStartDateChange = (startDate: string) => {
    setSaleForm({
      ...saleForm,
      startDate,
      endDate: selectedPlan && startDate ? addDaysToInputDate(startDate, selectedPlan.durationDays) : "",
    });
  };

  const buildMembershipDatesForClient = (client: ClientResponse | null | undefined, plan = selectedPlan) => {
    const currentEndDate = dateValueToInput(client?.activeMembership?.endDate);
    const startDate = currentEndDate
      ? addDaysToInputDate(currentEndDate, 1)
      : saleForm.startDate || formatDateInput(new Date());

    return {
      startDate,
      endDate: plan && startDate ? addDaysToInputDate(startDate, plan.durationDays) : "",
    };
  };

  const handleExistingSaleClientChange = (clientId: string) => {
    const client = clients.find((currentClient) => currentClient.id === Number(clientId));
    const dates = buildMembershipDatesForClient(client);

    setSaleForm({
      ...saleForm,
      clientMode: "existing",
      clientId,
      // Pre-filled so reception can fix the name or update the phone right here.
      client: client
        ? {
            firstName: client.firstName ?? "",
            lastName: client.lastName ?? "",
            phone: client.phone ?? "",
            documentId: client.documentId ?? "",
            active: client.active !== false,
          }
        : { ...EMPTY_SALE_CLIENT },
      startDate: saleForm.type === "membership" ? dates.startDate : saleForm.startDate,
      endDate: saleForm.type === "membership" ? dates.endDate : saleForm.endDate,
    });
  };

  // Names and phone of whoever the sale is for: a new client, or the selected one (editable).
  const renderSaleClientFields = (autoFocus: boolean) => (
    <div className="divide-y divide-border/60 bg-foreground/[0.02]">
      <FormRow label="Nombres" htmlFor="saleFirstName">
        <input
          id="saleFirstName"
          className={fieldInputClass}
          placeholder="Obligatorio"
          autoComplete="off"
          autoFocus={autoFocus}
          value={saleForm.client.firstName}
          onChange={(event) =>
            setSaleForm({
              ...saleForm,
              client: { ...saleForm.client, firstName: sanitizeTextInput(event.target.value) },
            })
          }
        />
      </FormRow>
      <FormRow label="Apellidos" htmlFor="saleLastName">
        <input
          id="saleLastName"
          className={fieldInputClass}
          placeholder="Obligatorio"
          autoComplete="off"
          value={saleForm.client.lastName}
          onChange={(event) =>
            setSaleForm({
              ...saleForm,
              client: { ...saleForm.client, lastName: sanitizeTextInput(event.target.value) },
            })
          }
        />
      </FormRow>
      <FormRow label="Teléfono" htmlFor="salePhone">
        <input
          id="salePhone"
          type="tel"
          inputMode="numeric"
          maxLength={9}
          className={cn(fieldInputClass, "tabular-nums")}
          placeholder="Opcional"
          value={saleForm.client.phone}
          onChange={(event) =>
            setSaleForm({
              ...saleForm,
              client: { ...saleForm.client, phone: sanitizePhoneInput(event.target.value) },
            })
          }
        />
      </FormRow>
    </div>
  );

  const handleDeleteMovement = async (movement: MovementResponse | null) => {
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
      <ExpiringClientSheet
        client={expiringDetailClient}
        canRenew={canRenewMemberships}
        onRenew={(target) => {
          setExpiringDetailClient(null);
          onRenew?.(target.id);
        }}
        onClose={() => setExpiringDetailClient(null)}
      />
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
        <SheetContent presentation="card">
          <SheetIntro
            icon={QrCode}
            tintClass="bg-ios-indigo/12 text-ios-indigo"
            title="QR de membresía"
            description="Compártelo con el cliente para validar su acceso en la puerta."
          />
          <div className="px-4 pb-6">
            <MembershipQrCard
              membership={membershipQr}
              onCreateQrLink={(membershipId, data) =>
                createMembershipQrDownloadLink(membershipId, data, handleUnauthorized)
              }
              onCopyToken={copyMembershipToken}
            />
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
        <SheetContent presentation="card" className="h-[92dvh] gap-0 overflow-hidden pb-0">
          {/* Navigation bar: back, step title, progress */}
          <div className="shrink-0 px-4 pt-2 pb-3">
            <div className="flex h-11 items-center gap-2 pr-10">
              {saleStep > 0 ? (
                <button
                  type="button"
                  onClick={() => goToSaleStep(saleStep - 1)}
                  className="-ml-2 flex h-10 items-center gap-0.5 rounded-full pr-3 pl-1 text-base text-primary outline-none active:opacity-60 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ChevronLeft className="size-5" weight="bold" />
                  Atrás
                </button>
              ) : (
                <span className="text-[13px] font-medium uppercase tracking-wide text-muted-foreground">
                  Nueva venta
                </span>
              )}
            </div>
            <SheetTitle className="mt-1 text-2xl font-bold tracking-tight">
              {SALE_STEP_TITLES[currentSaleStep]}
            </SheetTitle>
            <SheetDescription className="sr-only">
              Paso {saleStep + 1} de {saleSteps.length}
            </SheetDescription>
            <div className="mt-3 flex gap-1.5" aria-hidden="true">
              {saleSteps.map((step, index) => (
                <span
                  key={step}
                  className={cn(
                    "h-1 flex-1 rounded-full transition-colors duration-300",
                    index <= saleStep ? "bg-primary" : "bg-foreground/10"
                  )}
                />
              ))}
            </div>
          </div>

          <form onSubmit={handleSaleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div
              key={currentSaleStep}
              className={cn(
                "flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pt-2 pb-6 animate-in fade-in-0 duration-300",
                saleStepDirection > 0 ? "slide-in-from-right-8" : "slide-in-from-left-8"
              )}
            >
              {isSaleOptionsLoading && (
                <div className="flex items-center gap-2 rounded-2xl bg-card px-4 py-3 text-sm text-muted-foreground shadow-soft">
                  <Loader2 className="size-4 animate-spin" />
                  Cargando clientes, planes y productos...
                </div>
              )}

              {currentSaleStep === "type" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {([
                    {
                      type: "membership",
                      icon: CreditCard,
                      tint: "bg-ios-orange/14 text-ios-orange",
                      title: "Membresía",
                      text: "Inscribir o renovar a un cliente",
                    },
                    {
                      type: "product",
                      icon: Package,
                      tint: "bg-ios-pink/12 text-ios-pink",
                      title: "Producto",
                      text: "Bebidas, suplementos y más",
                    },
                  ] as { type: SaleType; icon: AppIcon; tint: string; title: string; text: string }[]).map(({ type, icon: Icon, tint, title, text }) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => chooseSaleType(type)}
                      className="flex items-center gap-4 rounded-3xl bg-card p-5 text-left shadow-soft transition-transform outline-none active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring sm:flex-col sm:items-start"
                    >
                      <span className={cn("flex size-14 shrink-0 items-center justify-center rounded-full", tint)}>
                        <Icon className="size-7" weight="fill" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-lg font-semibold tracking-tight">{title}</span>
                        <span className="block text-sm text-muted-foreground">{text}</span>
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-muted-foreground/60 sm:hidden" weight="bold" />
                    </button>
                  ))}
                </div>
              )}

              {currentSaleStep === "client" && (
                <>
                  <SearchField
                    id="saleClientSearch"
                    value={saleClientSearch}
                    onChange={setSaleClientSearch}
                    placeholder="Buscar por nombre, teléfono o DNI"
                  />
                  <div role="radiogroup" aria-label="Cliente" className={choiceGroupClass}>
                    {saleForm.type === "product" && !saleClientSearch && (
                      <ChoiceCard
                        selected={saleForm.clientMode === "existing" && !saleForm.clientId}
                        onSelect={() => handleExistingSaleClientChange("")}
                        title="Venta general"
                        subtitle="Sin asociar a un cliente"
                        leading={
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-foreground/6 text-muted-foreground">
                            <ShoppingCart className="size-4" />
                          </span>
                        }
                      />
                    )}
                    {!saleClientSearch && (
                      <ChoiceCard
                        selected={saleForm.clientMode === "new"}
                        onSelect={chooseNewSaleClient}
                        title="Cliente nuevo"
                        subtitle="Registrarlo ahora"
                        leading={
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
                            <UserPlus className="size-4.5" weight="bold" />
                          </span>
                        }
                      />
                    )}
                    {saleForm.clientMode === "new" && !saleClientSearch && renderSaleClientFields(true)}
                    {visibleSaleClients.map((client) => {
                      const membership = client.activeMembership;
                      const subtitle =
                        client.active === false
                          ? "Inactivo"
                          : membership
                            ? `${membership.planName ?? "Membresía"} · hasta ${formatDisplayDate(dateValueToInput(membership.endDate))}`
                            : "Sin membresía activa";
                      const tone = saleClientTone(client);
                      const isSelected =
                        saleForm.clientMode === "existing" && saleForm.clientId === String(client.id);
                      return (
                        <Fragment key={client.id}>
                          <ChoiceCard
                            selected={isSelected}
                            onSelect={() => handleExistingSaleClientChange(String(client.id))}
                            title={fullName(client)}
                            subtitle={<span className={tone.text}>{subtitle}</span>}
                            leading={
                              <span
                                className={cn(
                                  "flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                                  tone.avatar
                                )}
                              >
                                {getInitials(fullName(client))}
                              </span>
                            }
                          />
                          {isSelected && renderSaleClientFields(false)}
                        </Fragment>
                      );
                    })}
                  </div>
                  {!isSaleOptionsLoading && saleClientSearch && visibleSaleClients.length === 0 && (
                    <p className="px-4 text-[13px] text-muted-foreground">
                      Ningún cliente coincide. Borra la búsqueda para registrar uno nuevo.
                    </p>
                  )}
                  {hiddenSaleClientCount > 0 && (
                    <p className="px-4 text-[13px] text-muted-foreground">
                      Hay {hiddenSaleClientCount} clientes más: escribe su nombre para encontrarlo.
                    </p>
                  )}
                </>
              )}

              {currentSaleStep === "plan" && (
                <>
                  {selectedClientActiveMembership && (
                    <p className="rounded-2xl bg-ios-orange/14 px-4 py-3 text-sm text-ios-orange">
                      <strong className="font-semibold">Es una renovación.</strong> {selectedClientMembershipNotice} hasta{" "}
                      {formatDisplayDate(selectedClientActiveMembershipEndDate)}; la nueva empezará el{" "}
                      {formatDisplayDate(addDaysToInputDate(selectedClientActiveMembershipEndDate, 1))}.
                    </p>
                  )}
                  {plans.length > 0 && (
                    <div role="radiogroup" aria-label="Plan de membresía" className={choiceGroupClass}>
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
                    </div>
                  )}
                  {!isSaleOptionsLoading && plans.length === 0 && (
                    <p className="px-4 text-[13px] text-muted-foreground">No hay planes registrados.</p>
                  )}
                  {selectedPlan && (
                    <FormSection title="Fechas" footer="Se calculan solas según el plan. Cámbialas solo si hace falta.">
                      <FormRow label="Empieza" htmlFor="saleStartDate">
                        <FormDate
                          id="saleStartDate"
                          value={saleForm.startDate}
                          onChange={(event) => handleMembershipStartDateChange(event.target.value)}
                        />
                      </FormRow>
                      <FormRow label="Termina" htmlFor="saleEndDate">
                        <FormDate
                          id="saleEndDate"
                          value={saleForm.endDate}
                          onChange={(event) => setSaleForm({ ...saleForm, endDate: event.target.value })}
                        />
                      </FormRow>
                    </FormSection>
                  )}
                </>
              )}

              {currentSaleStep === "product" && (
                <>
                  <SearchField
                    id="saleProductSearch"
                    value={saleProductSearch}
                    onChange={setSaleProductSearch}
                    placeholder="Buscar producto"
                  />
                  {visibleSaleProducts.length > 0 && (
                    <div role="radiogroup" aria-label="Producto" className={choiceGroupClass}>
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
                            subtitle={outOfStock ? "Agotado" : `${product.stock} en stock`}
                            aside={formatCurrency(product.price)}
                            leading={
                              <span
                                className={cn(
                                  "flex size-9 shrink-0 items-center justify-center rounded-full",
                                  outOfStock ? "bg-foreground/6 text-muted-foreground" : "bg-ios-pink/12 text-ios-pink"
                                )}
                              >
                                <Package className="size-4.5" weight="fill" />
                              </span>
                            }
                          />
                        );
                      })}
                    </div>
                  )}
                  {!isSaleOptionsLoading && visibleSaleProducts.length === 0 && (
                    <p className="px-4 text-[13px] text-muted-foreground">
                      {saleProductSearch ? "Ningún producto coincide." : "No hay productos."}
                    </p>
                  )}
                  {selectedProduct && (
                    <FormSection title="Cantidad">
                      <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-1.5">
                        <span className="truncate text-base">{selectedProduct.name}</span>
                        <QuantityStepper
                          value={saleForm.quantity}
                          max={Number(selectedProduct.stock) || undefined}
                          onChange={(quantity) => setSaleForm({ ...saleForm, quantity })}
                        />
                      </div>
                    </FormSection>
                  )}
                </>
              )}

              {currentSaleStep === "pay" && (
                <>
                  <FormSection title="Resumen">
                    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
                      <span className="text-base">Cliente</span>
                      <span className="min-w-0 truncate text-right text-base text-muted-foreground">
                        {saleClientSummary}
                      </span>
                    </div>
                    {saleForm.type === "membership" && selectedPlan && (
                      <>
                        <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
                          <span className="text-base">{isMembershipRenewal ? "Renueva" : "Plan"}</span>
                          <span className="min-w-0 truncate text-right text-base text-muted-foreground">
                            {selectedPlan.name}
                          </span>
                        </div>
                        <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
                          <span className="text-base">Vigencia</span>
                          <span className="text-right text-base text-muted-foreground tabular-nums">
                            {formatDisplayDate(saleForm.startDate)} – {formatDisplayDate(saleForm.endDate)}
                          </span>
                        </div>
                      </>
                    )}
                    {saleForm.type === "product" && selectedProduct && (
                      <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
                        <span className="min-w-0 truncate text-base">{selectedProduct.name}</span>
                        <span className="text-base text-muted-foreground tabular-nums">× {saleForm.quantity}</span>
                      </div>
                    )}
                  </FormSection>

                  <section className="space-y-1.5">
                    <h3 className="px-4 text-[13px] font-medium uppercase tracking-wide text-muted-foreground">
                      ¿Cómo paga?
                    </h3>
                    <div role="radiogroup" aria-label="Forma de pago" className={choiceGroupClass}>
                      {SALE_PAYMENT_OPTIONS.map((option) => {
                        const Icon = option.icon;
                        return (
                          <ChoiceCard
                            key={option.value}
                            selected={saleForm.paymentMethod === option.value}
                            onSelect={() =>
                              setSaleForm({ ...saleForm, paymentMethod: option.value, yapeAmount: "", cashAmount: "" })
                            }
                            title={option.label}
                            subtitle={option.description}
                            leading={
                              <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", option.tint)}>
                                <Icon className="size-4.5" weight="fill" />
                              </span>
                            }
                          />
                        );
                      })}
                    </div>
                  </section>

                  {saleForm.paymentMethod === "MIXTO" && (
                    <FormSection
                      title="Cuánto por cada uno"
                      footer="Escribe lo que paga por Yape; el efectivo se calcula solo."
                    >
                      <FormRow label="Por Yape" htmlFor="saleYapeAmount">
                        <span className="text-base text-muted-foreground">S/</span>
                        <input
                          id="saleYapeAmount"
                          type="text"
                          inputMode="decimal"
                          onKeyDown={blockNonDecimalKey}
                          placeholder="0.00"
                          autoFocus
                          className={cn(fieldInputClass, "tabular-nums")}
                          value={saleForm.yapeAmount}
                          onChange={(event) => handleSaleMixedYapeChange(sanitizeDecimalInput(event.target.value))}
                        />
                      </FormRow>
                      <div className="flex min-h-12 items-center justify-between gap-3 px-4">
                        <span className="text-base">En efectivo</span>
                        <span className="text-base text-muted-foreground tabular-nums">
                          {formatCurrency(saleForm.cashAmount || 0)}
                        </span>
                      </div>
                    </FormSection>
                  )}
                </>
              )}
            </div>

            {currentSaleStep !== "type" && (
              <div className="shrink-0 space-y-3 border-t border-border/60 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
                {saleError && (
                  <p className="px-1 text-sm text-destructive" role="alert">
                    {saleError}
                  </p>
                )}
                <div className="flex items-center gap-4">
                  <div className="min-w-0 flex-1 pl-1">
                    <p className="text-[13px] text-muted-foreground">Total</p>
                    <p className="truncate text-2xl font-bold tracking-tight tabular-nums">
                      {formatCurrency(saleAmount ?? 0)}
                    </p>
                  </div>
                  {isLastSaleStep ? (
                    <Button
                      type="submit"
                      className="h-12 rounded-2xl px-6 text-base"
                      disabled={isSaleSubmitting || isSaleOptionsLoading || !saleStepReady.pay}
                    >
                      {isSaleSubmitting ? <Loader2 className="size-5 animate-spin" /> : <CheckCircle2 className="size-5" weight="fill" />}
                      {isSaleSubmitting ? "Registrando..." : "Registrar venta"}
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      className="h-12 rounded-2xl px-6 text-base"
                      disabled={!saleStepReady[currentSaleStep]}
                    >
                      Continuar
                      <ChevronRight className="size-5" weight="bold" />
                    </Button>
                  )}
                </div>
              </div>
            )}
          </form>
        </SheetContent>
      </Sheet>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <section aria-labelledby="dashboard-greeting" className="space-y-1">
        <p className="text-sm font-semibold text-muted-foreground uppercase">
          {longDateFormatter.format(new Date())}
        </p>
        <h2 id="dashboard-greeting" className="text-2xl font-bold tracking-tight sm:text-3xl">
          {greetingFor(new Date())}
          {firstName ? `, ${firstName}` : ""}
        </h2>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        <button
          type="button"
          onClick={onNavigate ? () => onNavigate("movements") : undefined}
          className="hero-today flex min-h-44 min-w-0 flex-col justify-between gap-5 rounded-3xl p-5 text-left transition-transform outline-none active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring sm:p-6"
        >
          <div className="flex w-full items-center gap-2 text-sm font-semibold text-white/85">
            <TrendingUp className="size-4.5" weight="bold" />
            <span className="flex-1">Ingresos</span>
            <ChevronRight className="size-4 text-white/70" weight="bold" />
          </div>
          <div className="min-w-0">
            {isLoading ? (
              <Skeleton className="h-12 w-48 rounded-xl bg-white/20" />
            ) : (
              <p className="truncate text-4xl font-bold tracking-tight tabular-nums xl:text-5xl">
                {formatCurrency(data?.todayRevenue ?? 0)}
              </p>
            )}
            <p className="mt-1 text-sm text-white/75">Ventas y membresías de hoy</p>
          </div>
        </button>

        {isLoading ? (
          <Skeleton className="h-44 rounded-3xl" />
        ) : (
          <HealthCard
            className="min-h-44 justify-between"
            tint="orange"
            icon={Activity}
            label="Membresías activas"
            value={data?.activeMemberships ?? 0}
            detail={`de ${data?.totalClients ?? 0} clientes`}
            onClick={onNavigate ? () => onNavigate("memberships") : undefined}
          >
            <ProgressRing value={activeMembershipRate} size={80} stroke={10} tint="orange" />
          </HealthCard>
        )}
      </div>

      <section aria-labelledby="dashboard-expiring" className="space-y-2">
        <div className="flex items-center justify-between gap-3 px-4">
          <h2
            id="dashboard-expiring"
            className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            <Hourglass className="size-3.5" weight="fill" />
            Por vencer esta semana
            {expiringClients.length > 0 && (
              <span className="rounded-full bg-ios-red/12 px-1.5 text-[11px] text-ios-red tabular-nums">
                {expiringClients.length}
              </span>
            )}
          </h2>
          {onNavigate && expiringClients.length > EXPIRING_VISIBLE && (
            <button
              type="button"
              onClick={() => onNavigate("clients")}
              className="text-sm font-medium text-primary outline-none focus-visible:underline"
            >
              Ver todos
            </button>
          )}
        </div>
        <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
          {isExpiringLoading ? (
            <div className="space-y-3 py-2">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : expiringClients.length ? (
            <ul>
              {expiringClients.slice(0, EXPIRING_VISIBLE).map((client) => (
                <ExpiringRow
                  key={client.id}
                  client={client}
                  canRenew={canRenewMemberships}
                  onRenew={(target) => onRenew?.(target.id)}
                  onOpen={setExpiringDetailClient}
                />
              ))}
            </ul>
          ) : (
            <p className="py-4 text-sm text-muted-foreground">
              Ninguna membresía vence en los próximos {EXPIRING_WINDOW_DAYS} días.
            </p>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {isLoading ? (
          Array.from({ length: 2 }).map((_, index) => (
            <Skeleton key={index} className="h-32 rounded-3xl" />
          ))
        ) : (
          <>
            <HealthCard
              tint="blue"
              icon={Users}
              label="Clientes"
              value={data?.totalClients ?? 0}
              detail="Registrados"
              onClick={onNavigate ? () => onNavigate("clients") : undefined}
            />
            <HealthCard
              tint="pink"
              icon={Package}
              label="Productos"
              value={data?.totalProducts ?? 0}
              detail="En catálogo"
              onClick={onNavigate ? () => onNavigate("products") : undefined}
            />
          </>
        )}
      </div>

      <section aria-labelledby="dashboard-movements" className="space-y-2">
        <div className="flex items-center justify-between gap-3 px-4">
          <h2
            id="dashboard-movements"
            className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            Movimientos recientes
          </h2>
          {onNavigate && recentMovements.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate("movements")}
              className="text-sm font-medium text-primary outline-none focus-visible:underline"
            >
              Ver todos
            </button>
          )}
        </div>
        <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : data?.recentMovements?.length ? (
            <>
              <ul className="-my-1">
                {recentMovements.slice(0, RECENT_MOVEMENTS_PAGE_SIZE).map((movement) => (
                  <MovementRow
                    compact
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
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Aún no hay movimientos registrados.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

export default Dashboard;
