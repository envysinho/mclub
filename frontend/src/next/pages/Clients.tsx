import { useCallback, useEffect, useMemo, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent, type ReactNode, type SyntheticEvent } from "react";
import type { ActiveMembershipResponse, ClientAttendanceResponse, ClientResponse, MembershipPlanResponse, PaymentMethod } from "@/types/api";
import type { PendingAction } from "@/next/components/nav-items";
import type { QrMembership } from "@/next/components/MembershipQrCard";
import {
  QrCode,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Copy,
  CreditCard,
  KeyRound,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
  type AppIcon,
} from "@/next/components/icons";
import DeleteConfirmationDialog from "@/next/components/DeleteConfirmationDialog";
import FilterTabs from "@/next/components/FilterTabs";
import MembershipQrCard from "@/next/components/MembershipQrCard";
import { copyWithToast } from "@/next/components/Toast";
import {
  FormDate,
  fieldInputClass,
  FormRow,
  FormSection,
  FormSelect,
  groupRowClass,
  IosSwitch,
  SheetBackButton,
  SheetIntro,
  SheetSubmit,
} from "@/next/components/ios-form";
import { Button } from "@/next/components/ui/button";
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
  createClient,
  createMembershipPlan,
  createMembershipQrDownloadLink,
  deleteClient,
  deleteMembershipPlan,
  listClientAttendances,
  listClients,
  listMembershipPlans,
  registerClientAttendance,
  renewMembership,
  updateClient,
  updateClientMembership,
  updateMembershipPlan,
} from "@/lib/api";
import {
  formatCurrency,
  formatDate,
  fullName,
  PAYMENT_METHOD_LABELS,
} from "@/lib/constants";
import { normalizeSearch } from "@/lib/search";
import { cn } from "@/lib/utils";
import { buildWhatsappReminderUrl, getMembershipDaysRemaining } from "@/lib/memberships";
import { getInitials } from "@/next/components/sale/SaleFormParts";
import { blockNonDecimalKey, blockNonIntegerKey, sanitizeDecimalInput, sanitizeIntegerInput } from "@/lib/inputs";

type ClientForm = {
  firstName: string;
  lastName: string;
  phone: string;
  documentId: string;
  active: boolean;
};

type PlanForm = { name: string; price: string; durationDays: string; description: string };

type RenewalForm = {
  planId: string;
  startDate: string;
  endDate: string;
  paymentMethod: PaymentMethod;
  yapeAmount: string;
  cashAmount: string;
  confirmed: boolean;
  datesEdited: boolean;
};

type MembershipEditForm = { membershipId: number | null; planId: string; startDate: string; endDate: string };

type DeleteTarget = { type: "client"; item: ClientResponse } | { type: "plan"; item: MembershipPlanResponse };

/** One button of the client card's action row. */
type DetailAction = {
  key: string;
  label: string;
  icon: AppIcon;
  reason: string | null;
  onClick: (client: ClientResponse) => void;
};

type ClientFilter = "all" | "expiring" | "without";

type MembershipKind = "active" | "warning" | "urgent" | "pending" | "expired" | "none";

const EMPTY_CLIENT: ClientForm = {
  firstName: "",
  lastName: "",
  phone: "",
  documentId: "",
  active: true,
};

const EMPTY_PLAN: PlanForm = {
  name: "",
  price: "",
  durationDays: "30",
  description: "",
};

const EMPTY_RENEWAL_FORM: RenewalForm = {
  planId: "",
  startDate: "",
  endDate: "",
  paymentMethod: "EFECTIVO",
  yapeAmount: "",
  cashAmount: "",
  confirmed: false,
  datesEdited: false,
};

const EMPTY_MEMBERSHIP_EDIT_FORM: MembershipEditForm = {
  membershipId: null,
  planId: "",
  startDate: "",
  endDate: "",
};

const CLIENTS_PAGE_SIZE = 20;
const CLIENT_FILTERS: { value: ClientFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "expiring", label: "Por vencer" },
  { value: "without", label: "Sin membresía" },
];
const rowActionClass =
  "inline-flex size-9 items-center justify-center rounded-full bg-foreground/6 text-primary transition-transform outline-none active:scale-90 focus-visible:ring-2 focus-visible:ring-ring disabled:text-muted-foreground disabled:opacity-50 disabled:active:scale-100";

const CLIENT_FILTER_KINDS: Partial<Record<ClientFilter, MembershipKind[]>> = {
  expiring: ["warning", "urgent"],
  without: ["expired", "none"],
};
const TEXT_ONLY_INPUT_PATTERN = /[^\p{L}\s]/gu;
const TEXT_ONLY_VALUE_PATTERN = /^[\p{L}\s]+$/u;
const NINE_DIGIT_PHONE_PATTERN = /^\d{9}$/;
const POSITIVE_DECIMAL_PATTERN = /^(?=.*[1-9])\d+(?:\.\d{1,2})?$/;
const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;

function sanitizeTextInput(value: string) {
  return value.replace(TEXT_ONLY_INPUT_PATTERN, "");
}

function sanitizePhoneInput(value: string) {
  return value.replace(/\D/g, "").slice(0, 9);
}

function sanitizePositiveDecimalInput(value: string) {
  const normalizedValue = value.replace(",", ".");
  const [integerPart, ...decimalParts] = normalizedValue.replace(/[^\d.]/g, "").split(".");
  const integerValue =
    integerPart === "" && decimalParts.length
      ? "0"
      : integerPart.replace(/^0+(?=\d)/, "");
  const decimalPart = decimalParts.join("").slice(0, 2);

  return decimalParts.length ? `${integerValue}.${decimalPart}` : integerValue;
}

function sanitizePositiveIntegerInput(value: string) {
  return value.replace(/\D/g, "").replace(/^0+/, "");
}

function preventInvalidDecimalKey(event: KeyboardEvent) {
  if (event.key.length === 1 && !/[\d.]/.test(event.key)) {
    event.preventDefault();
  }
}

function preventInvalidDecimalBeforeInput(event: SyntheticEvent & { data?: string | null }) {
  const data = event.data?.replace(",", ".");
  if (data && /[^\d.]/.test(data)) {
    event.preventDefault();
  }
}

function preventInvalidDecimalPaste(event: ClipboardEvent) {
  const value = sanitizePositiveDecimalInput(event.clipboardData.getData("text"));
  if (!value) {
    event.preventDefault();
  }
}

function preventInvalidIntegerKey(event: KeyboardEvent) {
  if (event.key.length === 1 && !/\d/.test(event.key)) {
    event.preventDefault();
  }
}

function preventInvalidIntegerBeforeInput(event: SyntheticEvent & { data?: string | null }) {
  const data = event.data;
  if (data && /\D/.test(data)) {
    event.preventDefault();
  }
}

function preventInvalidIntegerPaste(event: ClipboardEvent) {
  const value = event.clipboardData.getData("text");
  if (!POSITIVE_INTEGER_PATTERN.test(value)) {
    event.preventDefault();
  }
}

// Date-only values ("2026-12-10") are parsed as local dates; `new Date("2026-12-10")`
// would be UTC midnight and show the previous day in Peru (UTC-5).
function parseDateOnly(dateValue: string | null) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateValue ?? ""));
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(dateValue ?? 0);
}

function formatExpiredDate(dateValue: string | null) {
  const date = parseDateOnly(dateValue);
  const options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  if (date.getFullYear() !== new Date().getFullYear()) {
    options.year = "numeric";
  }
  return new Intl.DateTimeFormat("es-PE", options).format(date).replace(/\./g, "");
}

const longDateFormatter = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", year: "numeric" });

function formatLongDate(dateValue: string | null | undefined) {
  if (!dateValue) return "—";
  const date = parseDateOnly(dateValue);
  return Number.isNaN(date.getTime()) ? "—" : longDateFormatter.format(date);
}

/** Plain-language countdown for the detail sheet: "Quedan 12 días", "Vence hoy"… */
function daysLeftText(client: ClientResponse) {
  const days = getMembershipDaysRemaining(client);
  if (!Number.isFinite(days)) return null;
  if (days < 0) return "Ya venció";
  if (days === 0) return "Vence hoy";
  if (days === 1) return "Queda 1 día";
  return `Quedan ${days} días`;
}

/** One line of the client's membership summary: label left, date right, optional note under it. */
function DetailDateRow({
  label,
  value,
  note,
  noteClass,
  expired = false,
}: {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  noteClass?: string;
  expired?: boolean;
}) {
  return (
    <div className={cn("flex min-h-12 items-center justify-between gap-3 px-4 py-2", expired && "text-muted-foreground")}>
      <span className="shrink-0 text-base">{label}</span>
      <span className="min-w-0 text-right">
        <span className={cn("block text-base tabular-nums", expired ? "font-medium" : "text-muted-foreground")}>
          {value}
        </span>
        {note && <span className={cn("block text-[13px]", noteClass ?? "text-muted-foreground")}>{note}</span>}
      </span>
    </div>
  );
}

function formatDateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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

function moneyToCents(value: number | string | null | undefined) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : Number.NaN;
}

function buildMixedPaymentPayload(
  form: { paymentMethod: PaymentMethod; yapeAmount: string; cashAmount: string },
  total: number | string | null | undefined
): { yapeAmount?: number; cashAmount?: number } {
  if (form.paymentMethod !== "MIXTO") {
    return {};
  }

  const yape = Number(form.yapeAmount);
  const cash = Number(form.cashAmount);
  const yapeCents = moneyToCents(form.yapeAmount);
  const cashCents = moneyToCents(form.cashAmount);
  const totalCents = moneyToCents(total);

  if (
    form.yapeAmount === "" ||
    form.cashAmount === "" ||
    !Number.isFinite(yapeCents) ||
    !Number.isFinite(cashCents) ||
    yapeCents < 0 ||
    cashCents < 0
  ) {
    throw new Error("Ingresa el monto en Yape y en efectivo");
  }

  if (yapeCents + cashCents !== totalCents) {
    throw new Error("La suma de Yape y efectivo debe ser igual al total");
  }

  return { yapeAmount: yape, cashAmount: cash };
}

const MEMBERSHIP_STATE_STYLES: Record<MembershipKind, { pill: string; dot: string }> = {
  active: { pill: "bg-ios-green/14 text-ios-green", dot: "bg-ios-green" },
  warning: { pill: "bg-ios-orange/14 text-ios-orange", dot: "bg-ios-orange" },
  urgent: { pill: "bg-ios-red/12 text-ios-red", dot: "bg-ios-red" },
  pending: { pill: "bg-primary/12 text-primary", dot: "bg-primary" },
  // Already over: grey on purpose, so it is never mistaken for "about to expire" (orange/red).
  expired: { pill: "bg-foreground/6 text-muted-foreground", dot: "bg-muted-foreground/50" },
  none: { pill: "bg-foreground/6 text-muted-foreground", dot: "bg-muted-foreground/50" },
};

/**
 * Collapses a client's membership into one readable state:
 * active / warning (≤7 days) / urgent (≤3 days) / pending (scheduled) / expired / none (never had one).
 */
function getMembershipState(client: ClientResponse): { kind: MembershipKind; label: string } {
  const membership = client.activeMembership;

  if (membership) {
    if (membership.status === "PENDING") {
      return {
        kind: "pending",
        label: `${membership.planName} · inicia ${formatExpiredDate(membership.startDate)}`,
      };
    }
    const days = getMembershipDaysRemaining(client);
    const plan = membership.planName;
    if (Number.isFinite(days) && days <= 7) {
      // Short enough for one line on a phone, and still the exact day.
      const label =
        days <= 0
          ? "Vence hoy"
          : days === 1
            ? `Vence mañana (${formatExpiredDate(membership.endDate)})`
            : `Vence ${formatExpiredDate(membership.endDate)} · ${days} días`;
      return { kind: days <= 3 ? "urgent" : "warning", label };
    }
    return { kind: "active", label: `${plan} · vence ${formatExpiredDate(membership.endDate)}` };
  }

  if (client.lastExpiredEndDate) {
    return { kind: "expired", label: `Venció el ${formatExpiredDate(client.lastExpiredEndDate)}` };
  }

  return { kind: "none", label: "Sin membresía" };
}

function MembershipStatePill({ client, className }: { client: ClientResponse; className?: string }) {
  const state = getMembershipState(client);
  const styles = MEMBERSHIP_STATE_STYLES[state.kind];
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-left text-xs font-medium",
        styles.pill,
        className
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", styles.dot)} aria-hidden="true" />
      <span className="truncate">{state.label}</span>
    </span>
  );
}

function formatAttendanceDay(dateString: string | null | undefined) {
  if (!dateString) return "—";
  return new Intl.DateTimeFormat("es-PE", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date(`${dateString}T00:00:00`));
}

function formatAttendanceTime(dateString: string | null | undefined) {
  if (!dateString) return "—";
  return new Intl.DateTimeFormat("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(dateString));
}

type ClientsProps = {
  module?: "clients" | "memberships";
  searchQuery?: string;
  pendingAction?: PendingAction | null;
  onActionHandled?: () => void;
};

function Clients({ module = "clients", searchQuery = "", pendingAction = null, onActionHandled }: ClientsProps) {
  const { logout, user } = useAuth();
  const [clients, setClients] = useState<ClientResponse[]>([]);
  const [plans, setPlans] = useState<MembershipPlanResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [attendanceClient, setAttendanceClient] = useState<ClientResponse | null>(null);
  const [attendances, setAttendances] = useState<ClientAttendanceResponse[]>([]);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [attendanceNotice, setAttendanceNotice] = useState<string | null>(null);
  const [isLoadingAttendances, setIsLoadingAttendances] = useState(false);
  const [recordingAttendanceId, setRecordingAttendanceId] = useState<number | null>(null);
  const [renewalClient, setRenewalClient] = useState<ClientResponse | null>(null);
  const [renewalForm, setRenewalForm] = useState<RenewalForm>(EMPTY_RENEWAL_FORM);
  const [renewalError, setRenewalError] = useState<string | null>(null);
  const [renewalNotice, setRenewalNotice] = useState<string | null>(null);
  const [isRenewing, setIsRenewing] = useState(false);

  const [showClientForm, setShowClientForm] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientResponse | null>(null);
  const [clientForm, setClientForm] = useState<ClientForm>(EMPTY_CLIENT);
  const [membershipEditForm, setMembershipEditForm] = useState<MembershipEditForm>(EMPTY_MEMBERSHIP_EDIT_FORM);
  const [clientFilter, setClientFilter] = useState<ClientFilter>("all");
  const [visibleClientCount, setVisibleClientCount] = useState(CLIENTS_PAGE_SIZE);
  const [detailClientId, setDetailClientId] = useState<number | null>(null);
  // Client whose card opened the current sub-sheet (attendances, edit, renew, QR): "Atrás" returns to it.
  const [returnToDetailId, setReturnToDetailId] = useState<number | null>(null);
  const [qrMembership, setQrMembership] = useState<QrMembership | null>(null);
  const [updatingClientStatusId, setUpdatingClientStatusId] = useState<number | null>(null);

  const [showPlanForm, setShowPlanForm] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MembershipPlanResponse | null>(null);
  const [planForm, setPlanForm] = useState<PlanForm>(EMPTY_PLAN);

  const handleUnauthorized = useCallback(() => {
    logout();
  }, [logout]);

  const loadData = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      const [clientsData, plansData] = await Promise.all([
        listClients(handleUnauthorized),
        listMembershipPlans(handleUnauthorized),
      ]);
      setClients(clientsData);
      setPlans(plansData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar datos");
    } finally {
      setIsLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const sortedClients = useMemo(() => {
    const normalizedSearch = normalizeSearch(searchQuery.trim());
    const filteredClients = normalizedSearch
      ? clients.filter((client) =>
          [
            fullName(client),
            client.firstName,
            client.lastName,
            client.phone,
            client.documentId,
            client.activeMembership?.planName,
          ]
            .filter(Boolean)
            .some((value) => normalizeSearch(value).includes(normalizedSearch))
        )
      : clients;

    return [...filteredClients].sort((firstClient, secondClient) => {
        const firstDays = getMembershipDaysRemaining(firstClient);
        const secondDays = getMembershipDaysRemaining(secondClient);

        if (firstDays !== secondDays) {
          return firstDays - secondDays;
        }

        return fullName(firstClient).localeCompare(fullName(secondClient), "es");
      });
  }, [clients, searchQuery]);

  const filteredClients = useMemo(() => {
    const kinds = CLIENT_FILTER_KINDS[clientFilter];
    return kinds
      ? sortedClients.filter((client) => kinds.includes(getMembershipState(client).kind))
      : sortedClients;
  }, [sortedClients, clientFilter]);
  const visibleClients = filteredClients.slice(0, visibleClientCount);
  const hiddenClientCount = filteredClients.length - visibleClients.length;
  const activeClientsByPlan = useMemo(() => {
    const counts = new Map<number, number>();
    clients.forEach((client) => {
      const planId = client.activeMembership?.planId;
      if (planId && client.activeMembership?.status !== "PENDING") {
        counts.set(planId, (counts.get(planId) ?? 0) + 1);
      }
    });
    return counts;
  }, [clients]);
  const detailClient = clients.find((client) => client.id === detailClientId) ?? null;
  const paymentMethodOptions = Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({
    value,
    label,
  }));
  const selectedRenewalPlan = plans.find((plan) => plan.id === Number(renewalForm.planId));
  const renewalAmount = selectedRenewalPlan?.price ?? 0;
  const hasEditableMembership = Boolean(editingClient?.activeMembership);

  useEffect(() => {
    setVisibleClientCount(CLIENTS_PAGE_SIZE);
  }, [searchQuery, clientFilter]);

  const resetClientForm = () => {
    setClientForm(EMPTY_CLIENT);
    setMembershipEditForm(EMPTY_MEMBERSHIP_EDIT_FORM);
    setEditingClient(null);
    setShowClientForm(false);
    setFormError(null);
  };

  const resetPlanForm = () => {
    setPlanForm(EMPTY_PLAN);
    setEditingPlan(null);
    setShowPlanForm(false);
    setFormError(null);
  };

  const resetRenewalForm = () => {
    setRenewalClient(null);
    setRenewalForm(EMPTY_RENEWAL_FORM);
    setRenewalError(null);
    setIsRenewing(false);
  };

  const openEditClient = (client: ClientResponse) => {
    const membership = client.activeMembership;
    setEditingClient(client);
    setClientForm({
      firstName: client.firstName,
      lastName: client.lastName,
      phone: client.phone ?? "",
      documentId: client.documentId ?? "",
      active: client.active !== false,
    });
    setMembershipEditForm(
      membership
        ? {
            membershipId: membership.id,
            planId: membership.planId ? String(membership.planId) : "",
            startDate: dateValueToInput(membership.startDate),
            endDate: dateValueToInput(membership.endDate),
          }
        : EMPTY_MEMBERSHIP_EDIT_FORM
    );
    setShowClientForm(true);
    setFormError(null);
  };

  const openEditPlan = (plan: MembershipPlanResponse) => {
    setEditingPlan(plan);
    setPlanForm({
      name: plan.name,
      price: String(plan.price),
      durationDays: String(plan.durationDays),
      description: plan.description ?? "",
    });
    setShowPlanForm(true);
    setFormError(null);
  };

  const getSuggestedRenewalStartDate = (client: ClientResponse) => {
    const currentEndDate = dateValueToInput(client.activeMembership?.endDate);

    if (currentEndDate) {
      return addDaysToInputDate(currentEndDate, 1);
    }

    return formatDateInput(new Date());
  };

  const openRenewalSheet = (client: ClientResponse) => {
    const currentPlanId = client.activeMembership?.planId;
    const defaultPlan =
      plans.find((plan) => plan.id === Number(currentPlanId)) ?? plans[0] ?? null;
    const startDate = getSuggestedRenewalStartDate(client);

    setRenewalClient(client);
    setRenewalForm({
      ...EMPTY_RENEWAL_FORM,
      planId: defaultPlan ? String(defaultPlan.id) : "",
      startDate,
      endDate: defaultPlan ? addDaysToInputDate(startDate, defaultPlan.durationDays) : "",
    });
    setRenewalError(null);
  };

  const handleRenewalPlanChange = (planId: string) => {
    const plan = plans.find((currentPlan) => currentPlan.id === Number(planId));
    setRenewalForm({
      ...renewalForm,
      planId,
      endDate:
        plan && renewalForm.startDate
          ? addDaysToInputDate(renewalForm.startDate, plan.durationDays)
          : "",
    });
  };

  const handleRenewalStartDateChange = (startDate: string) => {
    setRenewalForm({
      ...renewalForm,
      startDate,
      datesEdited: true,
      endDate:
        selectedRenewalPlan && startDate
          ? addDaysToInputDate(startDate, selectedRenewalPlan.durationDays)
          : "",
    });
  };

  const handleClientSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setIsSubmitting(true);

    try {
      const firstName = clientForm.firstName.trim();
      const lastName = clientForm.lastName.trim();
      const phone = clientForm.phone.trim();

      if (!firstName || !TEXT_ONLY_VALUE_PATTERN.test(firstName)) {
        throw new Error("Ingresa nombres solo con letras y espacios");
      }
      if (!lastName || !TEXT_ONLY_VALUE_PATTERN.test(lastName)) {
        throw new Error("Ingresa apellidos solo con letras y espacios");
      }
      if (phone && !NINE_DIGIT_PHONE_PATTERN.test(phone)) {
        throw new Error("El teléfono debe tener exactamente 9 dígitos");
      }

      const payload = {
        ...clientForm,
        firstName,
        lastName,
        phone: phone || null,
        documentId: clientForm.documentId.trim() || "",
      };

      if (editingClient) {
        if (hasEditableMembership) {
          if (!membershipEditForm.planId) {
            throw new Error("Selecciona el plan de membresía");
          }
          if (!membershipEditForm.startDate || !membershipEditForm.endDate) {
            throw new Error("Ingresa las fechas de la membresía");
          }
          if (membershipEditForm.endDate < membershipEditForm.startDate) {
            throw new Error("La fecha de fin no puede ser anterior al inicio");
          }
        }

        await updateClient(editingClient.id, payload, handleUnauthorized);
        if (hasEditableMembership && membershipEditForm.membershipId != null) {
          await updateClientMembership(
            membershipEditForm.membershipId,
            {
              planId: Number(membershipEditForm.planId),
              startDate: membershipEditForm.startDate,
              endDate: membershipEditForm.endDate,
            },
            handleUnauthorized
          );
        }
      } else {
        await createClient(payload, handleUnauthorized);
      }
      resetClientForm();
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Error al guardar cliente");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePlanSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setIsSubmitting(true);

    try {
      const price = planForm.price.trim();
      if (!POSITIVE_DECIMAL_PATTERN.test(price)) {
        throw new Error("El precio debe ser un decimal positivo con máximo 2 decimales");
      }
      if (!POSITIVE_INTEGER_PATTERN.test(planForm.durationDays)) {
        throw new Error("La duración debe ser un número entero positivo");
      }

      const payload = {
        name: planForm.name.trim(),
        price: Number(price),
        durationDays: Number(planForm.durationDays),
        description: planForm.description.trim() || null,
      };

      if (editingPlan) {
        await updateMembershipPlan(editingPlan.id, payload, handleUnauthorized);
      } else {
        await createMembershipPlan(payload, handleUnauthorized);
      }
      resetPlanForm();
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Error al guardar plan");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRenewalSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setRenewalError(null);
    setRenewalNotice(null);

    try {
      if (!renewalClient) {
        throw new Error("Selecciona un cliente para renovar");
      }

      if (!renewalForm.confirmed) {
        throw new Error("Confirma que el cliente acepto la renovacion");
      }

      if (!selectedRenewalPlan) {
        throw new Error("Selecciona un plan de membresia");
      }

      const mixedPayment = buildMixedPaymentPayload(renewalForm, renewalAmount);
      setIsRenewing(true);

      await renewMembership(
        {
          clientId: renewalClient.id,
          planId: selectedRenewalPlan.id,
          startDate: renewalForm.datesEdited ? renewalForm.startDate || null : null,
          endDate: renewalForm.datesEdited ? renewalForm.endDate || null : null,
          paymentMethod: renewalForm.paymentMethod,
          ...mixedPayment,
        },
        handleUnauthorized
      );

      const renewedClientName = fullName(renewalClient);
      resetRenewalForm();
      setRenewalNotice(`Renovacion registrada para ${renewedClientName}.`);
      await loadData();
    } catch (err) {
      setRenewalError(err instanceof Error ? err.message : "Error al renovar membresia");
      setIsRenewing(false);
    }
  };

  const handleDeleteClient = async (client: ClientResponse) => {
    setDeleteError(null);
    setIsDeleting(true);
    try {
      await deleteClient(client.id, handleUnauthorized);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Error al eliminar cliente");
    } finally {
      setIsDeleting(false);
    }
  };

  const openAttendanceHistory = async (client: ClientResponse) => {
    setAttendanceClient(client);
    setAttendances([]);
    setAttendanceError(null);
    setIsLoadingAttendances(true);

    try {
      const data = await listClientAttendances(client.id, handleUnauthorized);
      setAttendances(data);
    } catch (err) {
      setAttendanceError(err instanceof Error ? err.message : "Error al cargar asistencias");
    } finally {
      setIsLoadingAttendances(false);
    }
  };

  const handleRegisterAttendance = async (client: ClientResponse) => {
    setRecordingAttendanceId(client.id);
    setAttendanceError(null);

    try {
      const attendance = await registerClientAttendance(client.id, handleUnauthorized);
      setError(null);
      setAttendanceNotice(`Asistencia registrada para ${fullName(client)}.`);
      setAttendances((currentAttendances) => {
        if (attendanceClient?.id !== client.id) {
          return currentAttendances;
        }

        const exists = currentAttendances.some(
          (currentAttendance) => currentAttendance.id === attendance.id
        );

        return exists ? currentAttendances : [attendance, ...currentAttendances];
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error al registrar asistencia";
      setAttendanceNotice(null);
      setError(message);
      setAttendanceError(message);
    } finally {
      setRecordingAttendanceId(null);
    }
  };

  const copyMembershipToken = async (client: ClientResponse) => {
    const accessToken = client?.activeMembership?.accessToken;
    if (!accessToken) {
      return;
    }

    await copyWithToast(accessToken, "Token copiado");
  };

  const handleClientStatusChange = async (client: ClientResponse) => {
    const nextActive = !(client.active !== false);
    setUpdatingClientStatusId(client.id);
    setError(null);
    setClients((currentClients) =>
      currentClients.map((currentClient) =>
        currentClient.id === client.id ? { ...currentClient, active: nextActive } : currentClient
      )
    );

    try {
      await updateClient(
        client.id,
        {
          firstName: client.firstName,
          lastName: client.lastName,
          phone: client.phone ?? "",
          documentId: client.documentId ?? "",
          active: nextActive,
        },
        handleUnauthorized
      );
    } catch (err) {
      setClients((currentClients) =>
        currentClients.map((currentClient) =>
          currentClient.id === client.id ? { ...currentClient, active: !nextActive } : currentClient
        )
      );
      setError(err instanceof Error ? err.message : "Error al actualizar estado del cliente");
    } finally {
      setUpdatingClientStatusId(null);
    }
  };

  const handleDeletePlan = async (plan: MembershipPlanResponse) => {
    setDeleteError(null);
    setIsDeleting(true);
    try {
      await deleteMembershipPlan(plan.id, handleUnauthorized);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Error al eliminar plan");
    } finally {
      setIsDeleting(false);
    }
  };

  const renderClientStatusSwitch = (client: ClientResponse) => {
    const isActive = client.active !== false;
    const isUpdating = updatingClientStatusId === client.id;

    return (
      <button
        type="button"
        role="switch"
        aria-checked={isActive}
        aria-label={`${isActive ? "Inactivar" : "Activar"} a ${fullName(client)}`}
        disabled={isUpdating}
        className={cn(
          "inline-flex h-7.5 w-12.5 shrink-0 items-center rounded-full p-0.5 transition-colors disabled:opacity-50",
          isActive ? "bg-ios-green" : "bg-foreground/15"
        )}
        onClick={() => handleClientStatusChange(client)}
      >
        <span
          className={cn(
            "size-6.5 rounded-full bg-white shadow-sm transition-transform",
            isActive ? "translate-x-5" : "translate-x-0"
          )}
        />
      </button>
    );
  };

  const whatsappDisabledReason = (client: ClientResponse) => {
    if (buildWhatsappReminderUrl(client)) return null;
    if (!client.phone) return "Cliente sin teléfono";
    if (!client.activeMembership) return "Cliente sin membresía activa";
    return "Teléfono no válido para WhatsApp";
  };

  const renewalDisabledReason = (client: ClientResponse) => {
    if (client.active === false) return "Cliente inactivo";
    if (!client.activeMembership) return "Cliente sin membresía activa";
    if (!plans.length) return "No hay planes de membresía";
    return null;
  };

  const openWhatsappReminder = (client: ClientResponse) => {
    const reminderUrl = buildWhatsappReminderUrl(client);
    if (reminderUrl) {
      window.open(reminderUrl, "_blank", "noopener,noreferrer");
    }
  };

  // Actions started from the client card close it first, so their own sheet or notice is visible.
  const fromDetail = (action: (client: ClientResponse) => void) => (client: ClientResponse) => {
    setDetailClientId(null);
    setReturnToDetailId(client.id);
    action(client);
  };

  // Once no sub-sheet is open, forget where it came from.
  const isSubSheetOpen = Boolean(attendanceClient || renewalClient || showClientForm || qrMembership);
  useEffect(() => {
    if (!isSubSheetOpen) setReturnToDetailId(null);
  }, [isSubSheetOpen]);

  /** Closes a sub-sheet and reopens the client's card it was opened from. */
  const backToDetail = (closeSubSheet: () => void) => {
    const clientId = returnToDetailId;
    closeSubSheet();
    setReturnToDetailId(null);
    setDetailClientId(clientId);
  };

  const isClientsModule = module === "clients";
  const isMembershipsModule = module === "memberships";
  const canManageClients = user?.role === "SUDO" || user?.role === "ADMIN";
  const canRenewMemberships = user?.role === "SUDO" || user?.role === "ADMIN" || user?.role === "USER";
  const canManageCatalog = user?.role === "SUDO" || user?.role === "ADMIN";
  const canViewAudit = user?.role === "SUDO" || user?.role === "ADMIN";

  // "Renovar" from the Inicio: open the renewal sheet for that client once clients and plans are loaded.
  useEffect(() => {
    if (typeof pendingAction !== "object" || pendingAction?.type !== "renew" || isLoading) return;
    const target = clients.find((client) => client.id === pendingAction.clientId);
    if (target && canRenewMemberships) {
      openRenewalSheet(target);
    }
    onActionHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAction, isLoading, clients]);

  // "Nuevo cliente" from the bottom bar's "+" menu (see BottomNav): open the form once, then consume it.
  useEffect(() => {
    if (pendingAction !== "newClient") return;
    if (isClientsModule && canManageClients) {
      resetClientForm();
      setShowClientForm(true);
    }
    onActionHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAction]);
  const canViewMembershipTokens = user?.role === "SUDO";

  return (
    <div className="flex flex-col gap-4">
      <>
        {error && (
          <p className="px-1 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        {attendanceNotice && (
          <p className="rounded-2xl bg-ios-green/14 px-4 py-3 text-sm font-medium text-ios-green" role="status">
            {attendanceNotice}
          </p>
        )}
        {renewalNotice && (
          <p className="rounded-2xl bg-ios-green/14 px-4 py-3 text-sm font-medium text-ios-green" role="status">
            {renewalNotice}
          </p>
        )}

        <DeleteConfirmationDialog
          open={Boolean(deleteTarget)}
          title={
            deleteTarget?.type === "client"
              ? "Eliminar cliente"
              : "Eliminar plan"
          }
          description={
            deleteTarget?.type === "client"
              ? `Esta acción eliminará a ${fullName(deleteTarget.item)}.`
              : `Esta acción eliminará el plan "${deleteTarget?.item?.name}".`
          }
          error={deleteError}
          isSubmitting={isDeleting}
          onCancel={() => {
            setDeleteTarget(null);
            setDeleteError(null);
          }}
          onConfirm={() => {
            if (deleteTarget?.type === "client") {
              handleDeleteClient(deleteTarget.item);
            } else if (deleteTarget?.type === "plan") {
              handleDeletePlan(deleteTarget.item);
            }
          }}
        />

        <Sheet
          open={Boolean(qrMembership)}
          onOpenChange={(open) => {
            if (!open) setQrMembership(null);
          }}
        >
          <SheetContent presentation="card">
            {returnToDetailId != null && <SheetBackButton onClick={() => backToDetail(() => setQrMembership(null))} />}
            <SheetIntro
              icon={QrCode}
              tintClass="bg-ios-indigo/12 text-ios-indigo"
              title="QR de membresía"
              description={qrMembership ? `${qrMembership.clientName} · ${qrMembership.planName}` : undefined}
            />
            <div className="px-4 pb-6">
              {qrMembership && (
                <MembershipQrCard
                  minimal
                  membership={qrMembership}
                  onCreateQrLink={(membershipId, data) =>
                    createMembershipQrDownloadLink(membershipId, data, handleUnauthorized)
                  }
                  onCopyToken={(value) => copyWithToast(value, "Token copiado")}
                />
              )}
            </div>
          </SheetContent>
        </Sheet>

        <Sheet
          open={Boolean(detailClient)}
          onOpenChange={(open) => {
            if (!open) setDetailClientId(null);
          }}
        >
          <SheetContent presentation="card">
            {detailClient && (
              <>
                <SheetHeader className="items-center gap-2 px-12 pt-2 text-center">
                  <span
                    className={cn(
                      "flex size-20 items-center justify-center rounded-full text-2xl font-semibold",
                      detailClient.active === false
                        ? "bg-foreground/6 text-muted-foreground"
                        : "bg-ios-blue/12 text-ios-blue"
                    )}
                    aria-hidden="true"
                  >
                    {getInitials(fullName(detailClient))}
                  </span>
                  <SheetTitle className="text-xl font-semibold tracking-tight">{fullName(detailClient)}</SheetTitle>
                  <SheetDescription>
                    {[detailClient.phone || "Sin teléfono", detailClient.documentId].filter(Boolean).join(" · ")}
                  </SheetDescription>
                  <MembershipStatePill client={detailClient} />
                </SheetHeader>

                <div className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      {
                        key: "attendance",
                        label: recordingAttendanceId === detailClient.id ? "Registrando" : "Asistencia",
                        icon: CheckCircle2,
                        reason: recordingAttendanceId === detailClient.id ? "Registrando" : null,
                        onClick: fromDetail(handleRegisterAttendance),
                      },
                      {
                        key: "whatsapp",
                        label: "WhatsApp",
                        icon: MessageCircle,
                        reason: whatsappDisabledReason(detailClient),
                        onClick: openWhatsappReminder,
                      },
                      canRenewMemberships && {
                        key: "renew",
                        label: "Renovar",
                        icon: RefreshCw,
                        reason: renewalDisabledReason(detailClient),
                        onClick: fromDetail(openRenewalSheet),
                      },
                    ]
                      .filter((action): action is DetailAction => Boolean(action))
                      .map(({ key, label, icon: Icon, reason, onClick }) => (
                        <button
                          key={key}
                          type="button"
                          disabled={Boolean(reason)}
                          title={reason ?? label}
                          onClick={() => onClick(detailClient)}
                          className="flex flex-col items-center gap-1.5 rounded-2xl bg-card px-2 py-3 text-xs font-medium text-primary shadow-soft transition-transform outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring disabled:text-muted-foreground disabled:opacity-60 disabled:active:scale-100"
                        >
                          <Icon className="size-6" weight="fill" />
                          {label}
                        </button>
                      ))}
                  </div>

                  <FormSection title="Membresía">
                    {detailClient.activeMembership ? (
                      <>
                        <DetailDateRow label="Plan" value={detailClient.activeMembership.planName} />
                        <DetailDateRow
                          label={detailClient.activeMembership.status === "PENDING" ? "Empieza" : "Empezó"}
                          value={formatLongDate(detailClient.activeMembership.startDate)}
                        />
                        <DetailDateRow
                          label={(getMembershipDaysRemaining(detailClient) ?? 0) < 0 ? "Venció" : "Vence"}
                          expired={(getMembershipDaysRemaining(detailClient) ?? 0) < 0}
                          value={formatLongDate(detailClient.activeMembership.endDate)}
                          note={
                            detailClient.activeMembership.status === "PENDING" ||
                            (getMembershipDaysRemaining(detailClient) ?? 0) < 0
                              ? null
                              : daysLeftText(detailClient)
                          }
                          noteClass={
                            (getMembershipDaysRemaining(detailClient) ?? 99) <= 3
                              ? "text-ios-red"
                              : (getMembershipDaysRemaining(detailClient) ?? 99) <= 7
                                ? "text-ios-orange"
                                : "text-ios-green"
                          }
                        />
                      </>
                    ) : (
                      <DetailDateRow
                        label={detailClient.lastExpiredEndDate ? "Venció" : "Plan"}
                        expired={Boolean(detailClient.lastExpiredEndDate)}
                        value={
                          detailClient.lastExpiredEndDate
                            ? formatLongDate(detailClient.lastExpiredEndDate)
                            : "Sin membresía"
                        }
                      />
                    )}
                    <DetailDateRow label="Cliente desde" value={formatLongDate(detailClient.createdAt)} />
                  </FormSection>

                  <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card shadow-soft">
                    <button
                      type="button"
                      className={groupRowClass}
                      onClick={() => fromDetail(openAttendanceHistory)(detailClient)}
                    >
                      <CalendarDays className="size-5 text-muted-foreground" />
                      <span className="flex-1">Ver asistencias</span>
                      <ChevronRight className="size-4 text-muted-foreground/70" weight="bold" />
                    </button>
                    {detailClient.activeMembership?.accessToken && (
                      <button
                        type="button"
                        className={groupRowClass}
                        onClick={() => {
                          const membership = detailClient.activeMembership;
                          if (!membership) return;
                          setDetailClientId(null);
                          setReturnToDetailId(detailClient.id);
                          setQrMembership({
                            membershipId: membership.id,
                            accessToken: membership.accessToken,
                            qrPayload: membership.accessToken,
                            valid: membership.status === "ACTIVE",
                            clientName: fullName(detailClient),
                            clientPhone: detailClient.phone,
                            planName: membership.planName,
                            startDate: membership.startDate,
                            endDate: membership.endDate,
                          });
                        }}
                      >
                        <QrCode className="size-5 text-muted-foreground" />
                        <span className="flex-1">Ver QR</span>
                        <ChevronRight className="size-4 text-muted-foreground/70" weight="bold" />
                      </button>
                    )}
                    {canViewMembershipTokens && (
                      <button
                        type="button"
                        className={groupRowClass}
                        disabled={!detailClient.activeMembership?.accessToken}
                        onClick={() => copyMembershipToken(detailClient)}
                      >
                        <KeyRound className="size-5 text-muted-foreground" />
                        <span className="flex-1">
                          {detailClient.activeMembership?.accessToken ? "Copiar token de acceso" : "Membresía sin token"}
                        </span>
                        <Copy className="size-4 text-muted-foreground/70" />
                      </button>
                    )}
                    {canManageClients && (
                      <>
                        <div className="flex min-h-12 items-center gap-3 px-4 text-base">
                          <CheckCircle2 className="size-5 text-muted-foreground" />
                          <span className="flex-1">Cliente activo</span>
                          {renderClientStatusSwitch(detailClient)}
                        </div>
                        <button
                          type="button"
                          className={groupRowClass}
                          onClick={() => fromDetail(openEditClient)(detailClient)}
                        >
                          <Pencil className="size-5 text-muted-foreground" />
                          <span className="flex-1">Editar datos y membresía</span>
                          <ChevronRight className="size-4 text-muted-foreground/70" weight="bold" />
                        </button>
                      </>
                    )}
                  </div>

                  {canManageClients && (
                    <div className="overflow-hidden rounded-2xl bg-card shadow-soft">
                      <button
                        type="button"
                        className={cn(groupRowClass, "text-ios-red")}
                        onClick={() => fromDetail((client: ClientResponse) => setDeleteTarget({ type: "client", item: client }))(detailClient)}
                      >
                        <Trash2 className="size-5" />
                        <span className="flex-1">Eliminar cliente</span>
                      </button>
                    </div>
                  )}

                  {canViewAudit && (
                    <p className="px-4 text-center text-[13px] text-muted-foreground">
                      Agregado por {detailClient.createdByName ?? "Sin responsable"}
                    </p>
                  )}
                </div>
              </>
            )}
          </SheetContent>
        </Sheet>

        <Sheet
          open={Boolean(attendanceClient)}
          onOpenChange={(open) => {
            if (!open) {
              setAttendanceClient(null);
              setAttendances([]);
              setAttendanceError(null);
            }
          }}
        >
          <SheetContent presentation="card">
            {returnToDetailId != null && (
              <SheetBackButton
                onClick={() =>
                  backToDetail(() => {
                    setAttendanceClient(null);
                    setAttendances([]);
                    setAttendanceError(null);
                  })
                }
              />
            )}
            {attendanceClient && (
              <>
                <SheetIntro
                  initials={getInitials(fullName(attendanceClient))}
                  tintClass="bg-ios-blue/12 text-ios-blue"
                  title={fullName(attendanceClient)}
                  description="Historial de asistencias. No cambia la vigencia del plan."
                />
                <div className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
                  <Button
                    type="button"
                    className="h-12 w-full rounded-2xl text-base"
                    disabled={recordingAttendanceId === attendanceClient.id}
                    onClick={() => handleRegisterAttendance(attendanceClient)}
                  >
                    {recordingAttendanceId === attendanceClient.id ? (
                      <Loader2 className="size-5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="size-5" weight="fill" />
                    )}
                    {recordingAttendanceId === attendanceClient.id ? "Registrando..." : "Registrar asistencia de hoy"}
                  </Button>

                  {attendanceError && (
                    <p className="px-4 text-sm text-destructive" role="alert">
                      {attendanceError}
                    </p>
                  )}

                  {isLoadingAttendances ? (
                    <div className="space-y-2">
                      {Array.from({ length: 4 }).map((_, index) => (
                        <Skeleton key={index} className="h-14 w-full rounded-2xl" />
                      ))}
                    </div>
                  ) : attendances.length ? (
                    <FormSection
                      title="Asistencias"
                      aside={
                        <span className="text-[13px] text-muted-foreground tabular-nums">{attendances.length}</span>
                      }
                    >
                      {attendances.map((attendance) => (
                        <div key={attendance.id} className="flex items-center gap-3 px-4 py-2.5">
                          <CheckCircle2 className="size-5 shrink-0 text-ios-green" weight="fill" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-base first-letter:uppercase">
                              {formatAttendanceDay(attendance.attendanceDate)}
                            </p>
                            <p className="truncate text-[13px] text-muted-foreground">
                              Ingreso {formatAttendanceTime(attendance.checkedInAt)}
                              {attendance.registeredByName ? ` · por ${attendance.registeredByName}` : ""}
                            </p>
                          </div>
                        </div>
                      ))}
                    </FormSection>
                  ) : (
                    <p className="rounded-2xl bg-card px-4 py-4 text-center text-sm text-muted-foreground shadow-soft">
                      Este cliente aún no tiene asistencias registradas.
                    </p>
                  )}
                </div>
              </>
            )}
          </SheetContent>
        </Sheet>

        <Sheet
          open={Boolean(renewalClient)}
          onOpenChange={(open) => {
            if (!open) {
              resetRenewalForm();
            }
          }}
        >
          <SheetContent presentation="card">
            {returnToDetailId != null && <SheetBackButton onClick={() => backToDetail(resetRenewalForm)} />}
            <SheetIntro
              icon={RefreshCw}
              tintClass="bg-ios-green/14 text-ios-green"
              title="Renovar membresía"
              description={renewalClient ? fullName(renewalClient) : undefined}
            />
            <form onSubmit={handleRenewalSubmit} className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
              {renewalClient && (
                <FormSection title="Membresía actual">
                  <div className="flex min-h-12 items-center justify-between gap-3 px-4">
                    <span className="text-base">Plan</span>
                    <span className="truncate text-base text-muted-foreground">
                      {renewalClient.activeMembership?.planName ?? "Sin membresía activa"}
                    </span>
                  </div>
                  <div className="flex min-h-12 items-center justify-between gap-3 px-4">
                    <span className="text-base">Vence</span>
                    <span className="text-base text-muted-foreground tabular-nums">
                      {formatDate(renewalClient.activeMembership?.endDate)}
                    </span>
                  </div>
                </FormSection>
              )}

              <FormSection title="Nueva membresía">
                <FormRow label="Plan" htmlFor="renewalPlan">
                  <FormSelect
                    id="renewalPlan"
                    value={renewalForm.planId}
                    onChange={(event) => handleRenewalPlanChange(event.target.value)}
                    required
                  >
                    <option value="">Seleccionar</option>
                    {plans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name}
                        {plan.id === renewalClient?.activeMembership?.planId ? " (actual)" : ""} ·{" "}
                        {plan.durationDays} días · {formatCurrency(plan.price)}
                      </option>
                    ))}
                  </FormSelect>
                </FormRow>
                <FormRow label="Inicio" htmlFor="renewalStartDate">
                  <FormDate
                    id="renewalStartDate"
                    value={renewalForm.startDate}
                    onChange={(event) => handleRenewalStartDateChange(event.target.value)}
                    required
                  />
                </FormRow>
                <FormRow label="Fin" htmlFor="renewalEndDate">
                  <FormDate
                    id="renewalEndDate"
                    value={renewalForm.endDate}
                    onChange={(event) =>
                      setRenewalForm({ ...renewalForm, endDate: event.target.value, datesEdited: true })
                    }
                    required
                  />
                </FormRow>
              </FormSection>

              <FormSection title="Pago">
                <FormRow label="Método" htmlFor="renewalPaymentMethod">
                  <FormSelect
                    id="renewalPaymentMethod"
                    value={renewalForm.paymentMethod}
                    onChange={(event) =>
                      setRenewalForm({
                        ...renewalForm,
                        paymentMethod: event.target.value as PaymentMethod,
                        yapeAmount: event.target.value === "MIXTO" ? renewalForm.yapeAmount : "",
                        cashAmount: event.target.value === "MIXTO" ? renewalForm.cashAmount : "",
                      })
                    }
                    required
                  >
                    {paymentMethodOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </FormSelect>
                </FormRow>
                {renewalForm.paymentMethod === "MIXTO" && (
                  <>
                    <FormRow label="Yape" htmlFor="renewalYapeAmount">
                      <span className="text-base text-muted-foreground">S/</span>
                      <input
                        id="renewalYapeAmount"
                        type="text"
                        inputMode="decimal"
                        onKeyDown={blockNonDecimalKey}
                        placeholder="0.00"
                        className={cn(fieldInputClass, "tabular-nums")}
                        value={renewalForm.yapeAmount}
                        onChange={(event) => setRenewalForm({ ...renewalForm, yapeAmount: sanitizeDecimalInput(event.target.value) })}
                        required
                      />
                    </FormRow>
                    <FormRow label="Efectivo" htmlFor="renewalCashAmount">
                      <span className="text-base text-muted-foreground">S/</span>
                      <input
                        id="renewalCashAmount"
                        type="text"
                        inputMode="decimal"
                        onKeyDown={blockNonDecimalKey}
                        placeholder="0.00"
                        className={cn(fieldInputClass, "tabular-nums")}
                        value={renewalForm.cashAmount}
                        onChange={(event) => setRenewalForm({ ...renewalForm, cashAmount: sanitizeDecimalInput(event.target.value) })}
                        required
                      />
                    </FormRow>
                  </>
                )}
                <div className="flex min-h-12 items-center justify-between gap-3 px-4">
                  <span className="text-base font-semibold">Total</span>
                  <strong className="text-lg tabular-nums">{formatCurrency(renewalAmount)}</strong>
                </div>
              </FormSection>

              <FormSection footer="Regístrala solo cuando el cliente ya confirmó que continúa.">
                <div className="flex min-h-12 items-center gap-3 px-4">
                  <span className="flex-1 text-base">Cliente confirmó la renovación</span>
                  <IosSwitch
                    label="Cliente confirmó la renovación"
                    checked={renewalForm.confirmed}
                    onChange={(checked) => setRenewalForm({ ...renewalForm, confirmed: checked })}
                  />
                </div>
              </FormSection>

              <SheetSubmit
                error={renewalError}
                disabled={isRenewing || !renewalForm.confirmed || !selectedRenewalPlan}
              >
                {isRenewing ? <Loader2 className="size-5 animate-spin" /> : <RefreshCw className="size-5" />}
                {isRenewing ? "Renovando..." : "Renovar membresía"}
              </SheetSubmit>
            </form>
          </SheetContent>
        </Sheet>

        {isClientsModule && (
          <section aria-label="Clientes" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-1">
              <FilterTabs
                ariaLabel="Filtrar clientes"
                options={CLIENT_FILTERS}
                value={clientFilter}
                onChange={setClientFilter}
              />
              <div className="flex items-center gap-3">
                {!isLoading && (
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {filteredClients.length} {filteredClients.length === 1 ? "cliente" : "clientes"}
                  </span>
                )}
                {canManageClients && (
                  <Button
                    className="hidden h-9 rounded-full px-4 lg:inline-flex"
                    onClick={() => {
                      resetClientForm();
                      setShowClientForm(true);
                    }}
                  >
                    <UserPlus />
                    Nuevo cliente
                  </Button>
                )}
              </div>
            </div>

            <Sheet
              open={showClientForm}
              onOpenChange={(open) => {
                if (!open) {
                  resetClientForm();
                } else {
                  setShowClientForm(true);
                }
              }}
            >
              <SheetContent presentation="card">
                {returnToDetailId != null && <SheetBackButton onClick={() => backToDetail(resetClientForm)} />}
                <SheetIntro
                  icon={editingClient ? undefined : UserPlus}
                  initials={editingClient ? getInitials(fullName(editingClient)) : undefined}
                  tintClass="bg-ios-blue/12 text-ios-blue"
                  title={editingClient ? fullName(editingClient) : "Nuevo cliente"}
                  description={
                    editingClient ? "Actualiza sus datos y su membresía." : "Regístralo para venderle una membresía."
                  }
                />
                <form onSubmit={handleClientSubmit} className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
                  <FormSection title="Datos">
                    <FormRow label="Nombres" htmlFor="firstName">
                      <input
                        id="firstName"
                        className={fieldInputClass}
                        placeholder="Obligatorio"
                        autoComplete="off"
                        value={clientForm.firstName}
                        onChange={(e) => setClientForm({ ...clientForm, firstName: sanitizeTextInput(e.target.value) })}
                        required
                      />
                    </FormRow>
                    <FormRow label="Apellidos" htmlFor="lastName">
                      <input
                        id="lastName"
                        className={fieldInputClass}
                        placeholder="Obligatorio"
                        autoComplete="off"
                        value={clientForm.lastName}
                        onChange={(e) => setClientForm({ ...clientForm, lastName: sanitizeTextInput(e.target.value) })}
                        required
                      />
                    </FormRow>
                    <FormRow label="Teléfono" htmlFor="phone">
                      <input
                        id="phone"
                        inputMode="numeric"
                        maxLength={9}
                        pattern="[0-9]{9}"
                        title="Ingresa exactamente 9 dígitos"
                        className={cn(fieldInputClass, "tabular-nums")}
                        placeholder="9 dígitos"
                        value={clientForm.phone}
                        onChange={(e) => setClientForm({ ...clientForm, phone: sanitizePhoneInput(e.target.value) })}
                      />
                    </FormRow>
                    <div className="flex min-h-12 items-center gap-3 px-4">
                      <span className="flex-1 text-base">Cliente activo</span>
                      <IosSwitch
                        id="clientActive"
                        label="Cliente activo"
                        checked={clientForm.active !== false}
                        onChange={(checked) => setClientForm({ ...clientForm, active: checked })}
                      />
                    </div>
                  </FormSection>

                  {editingClient && hasEditableMembership && (
                    <FormSection title="Membresía" footer="Corrige el plan y las fechas guardadas para este cliente.">
                      <FormRow label="Plan" htmlFor="clientMembershipPlan">
                        <FormSelect
                          id="clientMembershipPlan"
                          value={membershipEditForm.planId}
                          onChange={(event) =>
                            setMembershipEditForm({ ...membershipEditForm, planId: event.target.value })
                          }
                          required
                        >
                          <option value="">Seleccionar</option>
                          {plans.map((plan) => (
                            <option key={plan.id} value={plan.id}>
                              {plan.name}
                              {plan.id === editingClient.activeMembership?.planId ? " (actual)" : ""}
                            </option>
                          ))}
                        </FormSelect>
                      </FormRow>
                      <FormRow label="Inicio" htmlFor="clientMembershipStartDate">
                        <FormDate
                          id="clientMembershipStartDate"
                          value={membershipEditForm.startDate}
                          onChange={(event) =>
                            setMembershipEditForm({ ...membershipEditForm, startDate: event.target.value })
                          }
                          required
                        />
                      </FormRow>
                      <FormRow label="Fin" htmlFor="clientMembershipEndDate">
                        <FormDate
                          id="clientMembershipEndDate"
                          value={membershipEditForm.endDate}
                          onChange={(event) =>
                            setMembershipEditForm({ ...membershipEditForm, endDate: event.target.value })
                          }
                          required
                        />
                      </FormRow>
                      {canViewMembershipTokens && (
                        <button
                          type="button"
                          className={groupRowClass}
                          onClick={() => copyMembershipToken(editingClient)}
                          disabled={!editingClient.activeMembership?.accessToken}
                        >
                          <span className="shrink-0">Token</span>
                          <span className="min-w-0 flex-1 truncate text-right font-mono text-sm text-muted-foreground">
                            {editingClient.activeMembership?.accessToken || "No disponible"}
                          </span>
                          <Copy className="size-4 shrink-0 text-primary" />
                        </button>
                      )}
                    </FormSection>
                  )}

                  <SheetSubmit error={formError} disabled={isSubmitting}>
                    {isSubmitting ? "Guardando..." : editingClient ? "Guardar cambios" : "Crear cliente"}
                  </SheetSubmit>
                </form>
              </SheetContent>
            </Sheet>

            <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
              {isLoading ? (
                <div className="space-y-3 py-2">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <Skeleton key={index} className="h-12 w-full rounded-xl" />
                  ))}
                </div>
              ) : visibleClients.length ? (
                <ul>
                  {visibleClients.map((client) => {
                    const isInactive = client.active === false;
                    const isRecording = recordingAttendanceId === client.id;
                    const renewalReason = renewalDisabledReason(client);

                    return (
                      <li key={client.id} className="group/row flex items-center gap-3 sm:gap-4">
                        <span
                          className={cn(
                            "flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                            isInactive ? "bg-foreground/6 text-muted-foreground" : "bg-ios-blue/12 text-ios-blue"
                          )}
                          aria-hidden="true"
                        >
                          {getInitials(fullName(client))}
                        </span>
                        <div className="flex min-w-0 flex-1 items-center gap-2 border-b border-border/70 py-3 group-last/row:border-0">
                          <button
                            type="button"
                            onClick={() => setDetailClientId(client.id)}
                            className="min-w-0 flex-1 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            aria-label={`Ver ficha de ${fullName(client)}`}
                          >
                            <p className={cn("truncate font-medium", isInactive && "text-muted-foreground")}>
                              {fullName(client)}
                              {isInactive && <span className="ml-2 text-xs font-normal">· Inactivo</span>}
                            </p>
                            <div className="mt-0.5 flex min-w-0 items-center gap-2">
                              <MembershipStatePill client={client} className="min-w-0" />
                              {canViewAudit && (
                                <span className="hidden truncate text-xs text-muted-foreground md:inline">
                                  por {client.createdByName ?? "—"}
                                </span>
                              )}
                            </div>
                          </button>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {canRenewMemberships && (
                              <button
                                type="button"
                                className={rowActionClass + " hidden sm:inline-flex"}
                                aria-label={`Renovar membresía de ${fullName(client)}`}
                                title={renewalReason ?? "Renovar membresía"}
                                disabled={Boolean(renewalReason)}
                                onClick={() => openRenewalSheet(client)}
                              >
                                <RefreshCw className="size-4.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              className={rowActionClass}
                              aria-label={`Registrar asistencia de ${fullName(client)}`}
                              title="Registrar asistencia"
                              disabled={isRecording}
                              onClick={() => handleRegisterAttendance(client)}
                            >
                              {isRecording ? (
                                <Loader2 className="size-4.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="size-4.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDetailClientId(client.id)}
                              className="flex size-8 items-center justify-center rounded-full text-muted-foreground/70 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              aria-label={`Más opciones de ${fullName(client)}`}
                            >
                              <ChevronRight className="size-4.5" weight="bold" />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="py-4 text-sm text-muted-foreground">
                  {searchQuery.trim()
                    ? "No hay clientes que coincidan con la búsqueda."
                    : clientFilter !== "all"
                      ? "No hay clientes en este filtro."
                      : "No hay clientes registrados."}
                </p>
              )}
            </div>

            {hiddenClientCount > 0 && (
              <button
                type="button"
                onClick={() => setVisibleClientCount((count) => count + CLIENTS_PAGE_SIZE)}
                className="h-12 w-full rounded-2xl bg-card text-base font-medium text-primary shadow-soft transition-transform outline-none active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-ring"
              >
                Ver más ({hiddenClientCount})
              </button>
            )}
          </section>
        )}

        {isMembershipsModule && (
          <section aria-label="Planes de membresía" className="space-y-2">
            <div className="flex items-center justify-between gap-3 px-1">
              <h2 className="text-lg font-semibold tracking-tight">Planes</h2>
              <div className="flex items-center gap-3">
                {!isLoading && (
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {plans.length} {plans.length === 1 ? "plan" : "planes"}
                  </span>
                )}
                {canManageCatalog && (
                  <Button
                    className="h-9 rounded-full px-4"
                    onClick={() => {
                      resetPlanForm();
                      setShowPlanForm(true);
                    }}
                  >
                    <Plus />
                    Nuevo plan
                  </Button>
                )}
              </div>
            </div>

            {canManageCatalog && (
              <Sheet
                open={showPlanForm}
                onOpenChange={(open) => {
                  if (!open) {
                    resetPlanForm();
                  } else {
                    setShowPlanForm(true);
                  }
                }}
              >
                <SheetContent presentation="card">
                  <SheetIntro
                    icon={CreditCard}
                    tintClass="bg-ios-orange/14 text-ios-orange"
                    title={editingPlan ? editingPlan.name : "Nuevo plan"}
                    description={
                      editingPlan
                        ? `${formatCurrency(editingPlan.price)} · ${editingPlan.durationDays} días`
                        : "Créalo para venderlo desde Nueva venta."
                    }
                  />
                  <form onSubmit={handlePlanSubmit} className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
                    <FormSection title="Plan" footer="La duración define la fecha de fin al vender o renovar.">
                      <FormRow label="Nombre" htmlFor="planName">
                        <input
                          id="planName"
                          className={fieldInputClass}
                          placeholder="Ej. Mensual"
                          value={planForm.name}
                          onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                          required
                        />
                      </FormRow>
                      <FormRow label="Precio" htmlFor="planPrice">
                        <span className="text-base text-muted-foreground">S/</span>
                        <input
                          id="planPrice"
                          type="text"
                          inputMode="decimal"
                          pattern="[0-9]+(\\.[0-9]{1,2})?"
                          title="Ingresa un precio positivo, por ejemplo 11.99"
                          className={cn(fieldInputClass, "tabular-nums")}
                          placeholder="0.00"
                          value={planForm.price}
                          onBeforeInput={preventInvalidDecimalBeforeInput}
                          onKeyDown={preventInvalidDecimalKey}
                          onPaste={preventInvalidDecimalPaste}
                          onChange={(e) =>
                            setPlanForm({ ...planForm, price: sanitizePositiveDecimalInput(e.target.value) })
                          }
                          required
                        />
                      </FormRow>
                      <FormRow label="Duración" htmlFor="planDuration">
                        <input
                          id="planDuration"
                          type="text"
                          inputMode="numeric"
                          className={cn(fieldInputClass, "tabular-nums")}
                          placeholder="30"
                          value={planForm.durationDays}
                          onBeforeInput={preventInvalidIntegerBeforeInput}
                          onKeyDown={preventInvalidIntegerKey}
                          onPaste={preventInvalidIntegerPaste}
                          onChange={(e) =>
                            setPlanForm({ ...planForm, durationDays: sanitizePositiveIntegerInput(sanitizeIntegerInput(e.target.value)) })
                          }
                          required
                        />
                        <span className="text-base text-muted-foreground">días</span>
                      </FormRow>
                      <div className="flex flex-wrap gap-2 px-4 py-2.5">
                        {[
                          ["Mes", 30],
                          ["3 meses", 90],
                          ["6 meses", 180],
                          ["Año", 365],
                        ].map(([label, days]) => (
                          <button
                            key={days}
                            type="button"
                            onClick={() => setPlanForm({ ...planForm, durationDays: String(days) })}
                            className={cn(
                              "h-8 rounded-full px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              planForm.durationDays === String(days)
                                ? "bg-primary text-primary-foreground"
                                : "bg-foreground/6 text-foreground"
                            )}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <FormRow label="Descripción" htmlFor="planDescription">
                        <input
                          id="planDescription"
                          className={fieldInputClass}
                          placeholder="Opcional"
                          value={planForm.description}
                          onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                        />
                      </FormRow>
                    </FormSection>

                    <SheetSubmit error={formError} disabled={isSubmitting}>
                      {isSubmitting ? "Guardando..." : editingPlan ? "Guardar cambios" : "Crear plan"}
                    </SheetSubmit>

                    {editingPlan && (
                      <FormSection>
                        <button
                          type="button"
                          className={cn(groupRowClass, "justify-center text-ios-red")}
                          onClick={() => {
                            const plan = editingPlan;
                            resetPlanForm();
                            setDeleteTarget({ type: "plan", item: plan });
                          }}
                        >
                          <Trash2 className="size-5" />
                          Eliminar plan
                        </button>
                      </FormSection>
                    )}
                  </form>
                </SheetContent>
              </Sheet>
            )}

            {isLoading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-40 rounded-3xl" />
                ))}
              </div>
            ) : plans.length ? (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                {plans.map((plan) => {
                  const activeCount = activeClientsByPlan.get(plan.id) ?? 0;
                  const content = (
                    <>
                      <span
                        className="flex size-11 items-center justify-center rounded-full bg-ios-orange/14 text-ios-orange"
                        aria-hidden="true"
                      >
                        <CreditCard className="size-6" weight="fill" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 font-medium leading-snug">{plan.name}</span>
                        <span className="mt-0.5 block text-sm text-muted-foreground">
                          {plan.durationDays} {plan.durationDays === 1 ? "día" : "días"}
                        </span>
                      </span>
                      <span className="block">
                        <span className="block text-xl font-bold tracking-tight tabular-nums">
                          {formatCurrency(plan.price)}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                          <Users className="size-3.5" />
                          {activeCount} {activeCount === 1 ? "cliente activo" : "clientes activos"}
                        </span>
                      </span>
                    </>
                  );
                  const tileClass =
                    "flex h-full w-full flex-col gap-3 rounded-3xl bg-card p-4 text-left shadow-soft sm:p-5";
                  return (
                    <li key={plan.id}>
                      {canManageCatalog ? (
                        <button
                          type="button"
                          onClick={() => openEditPlan(plan)}
                          aria-label={`Editar plan ${plan.name}`}
                          className={cn(
                            tileClass,
                            "transition-transform outline-none active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring"
                          )}
                        >
                          {content}
                        </button>
                      ) : (
                        <div className={tileClass}>{content}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-3xl bg-card px-4 py-4 text-sm text-muted-foreground shadow-soft sm:px-5">
                No hay planes de membresía.
              </p>
            )}
          </section>
        )}
      </>

    </div>
  );
}

export default Clients;
