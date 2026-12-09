import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CashRegisterResponse, DailyReportResponse, ExpenseResponse, MonthlyReportResponse, MovementResponse, MovementType } from "@/types/api";
import {
  Banknote,
  Package,
  Receipt,
  Repeat2,
  Smartphone,
  TrendingDown,
  TrendingUp,
  UserPlus,
  type AppIcon,
} from "@/next/components/icons";
import DayNavigator, { todayInLima } from "@/next/components/DayNavigator";
import FilterTabs from "@/next/components/FilterTabs";
import MonthNavigator from "@/next/components/MonthNavigator";
import { Skeleton } from "@/next/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { getCashRegister, getDailyReport, getMonthlyReport } from "@/lib/api";
import { EXPENSE_CATEGORY_LABELS, formatCurrency, formatPaymentMethod } from "@/lib/constants";
import { formatMonthValue } from "@/lib/months";
import { cn } from "@/lib/utils";

type ReportType = "daily" | "monthly" | "memberships";

/** A day without a saved register yet: same shape as the server's, with no id. */
type CashRegisterView = Omit<CashRegisterResponse, "id" | "note"> & { id: number | null; note: string | null };

/** What the daily tab shows: the server's report, or one built from the month's movements. */
type DailyReportView = Omit<DailyReportResponse, "cashRegister"> & { cashRegister: CashRegisterView | null };

type MembershipFilter = "all" | Extract<MovementType, "MEMBERSHIP_SALE" | "MEMBERSHIP_RENEWAL">;

const REPORT_TYPE_OPTIONS: { value: ReportType; label: string }[] = [
  { value: "daily", label: "Día" },
  { value: "monthly", label: "Mes" },
  { value: "memberships", label: "Matrículas" },
];

const MEMBERSHIP_FILTERS: { value: MembershipFilter; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "MEMBERSHIP_SALE", label: "Nuevas" },
  { value: "MEMBERSHIP_RENEWAL", label: "Renovaciones" },
];

const PAGE_SIZE = 15;

const rowDateFormatter = new Intl.DateTimeFormat("es-PE", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/* ---------- data helpers (unchanged logic) ---------- */

function isNotFoundError(err: unknown) {
  return err instanceof Error && err.message.toLowerCase() === "not found";
}

function getReportErrorMessage(err: unknown, fallback: string) {
  if (!(err instanceof Error)) return fallback;
  return err.message.toLowerCase() === "not found" ? fallback : err.message;
}

function toNumber(value: number | string | null | undefined) {
  return Number(value ?? 0);
}

function formatDateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function sumMovements(movements: MovementResponse[], type: MovementType) {
  return movements
    .filter((movement) => movement.type === type)
    .reduce((total, movement) => total + toNumber(movement.amount), 0);
}

function cashAmount(movement: MovementResponse) {
  if (movement.paymentMethod === "EFECTIVO") return toNumber(movement.amount);
  if (movement.paymentMethod === "MIXTO") return toNumber(movement.cashAmount);
  return 0;
}

function yapeAmount(movement: MovementResponse) {
  if (movement.paymentMethod === "YAPE") return toNumber(movement.amount);
  if (movement.paymentMethod === "MIXTO") return toNumber(movement.yapeAmount);
  return 0;
}

function buildCashRegisterFallback(date: string, movements: MovementResponse[]): CashRegisterView {
  const cashIncome = movements.reduce((total, movement) => total + cashAmount(movement), 0);
  const yapeIncome = movements.reduce((total, movement) => total + yapeAmount(movement), 0);

  return {
    id: null,
    date,
    openingCashAmount: 0,
    openingYapeAmount: 0,
    cashIncome,
    yapeIncome,
    cashExpenses: 0,
    yapeExpenses: 0,
    expectedClosingCashAmount: cashIncome,
    expectedClosingYapeAmount: yapeIncome,
    closingCashAmount: null,
    closingYapeAmount: null,
    cashDifference: 0,
    yapeDifference: 0,
    closed: false,
    expenses: [],
    note: null,
    createdAt: null,
    updatedAt: null,
  };
}

function buildDailyReportFallback(
  date: string,
  monthReport: MonthlyReportResponse | null,
  cashRegister: CashRegisterResponse | null
): DailyReportView {
  const movements = (monthReport?.movements ?? []).filter(
    (movement) => formatDateInput(new Date(movement.createdAt ?? 0)) === date
  );
  const newMemberships = movements.filter((movement) => movement.type === "MEMBERSHIP_SALE").length;
  const renewals = movements.filter((movement) => movement.type === "MEMBERSHIP_RENEWAL").length;
  const productSales = movements.filter((movement) => movement.type === "PRODUCT_SALE").length;
  const productUnits = movements
    .filter((movement) => movement.type === "PRODUCT_SALE")
    .reduce((total, movement) => total + toNumber(movement.quantity), 0);
  const newMembershipRevenue = sumMovements(movements, "MEMBERSHIP_SALE");
  const renewalRevenue = sumMovements(movements, "MEMBERSHIP_RENEWAL");
  const membershipRevenue = newMembershipRevenue + renewalRevenue;
  const productRevenue = sumMovements(movements, "PRODUCT_SALE");
  const cashRevenue = movements.reduce((total, movement) => total + cashAmount(movement), 0);
  const yapeRevenue = movements.reduce((total, movement) => total + yapeAmount(movement), 0);
  const totalExpenses =
    cashRegister?.expenses?.reduce((total, expense) => total + toNumber(expense.amount), 0) ?? 0;

  return {
    date,
    newMemberships,
    renewals,
    totalMemberships: newMemberships + renewals,
    productSales,
    productUnits,
    newMembershipRevenue,
    renewalRevenue,
    membershipRevenue,
    productRevenue,
    cashRevenue,
    yapeRevenue,
    totalRevenue: membershipRevenue + productRevenue,
    totalExpenses,
    netBalance: membershipRevenue + productRevenue - totalExpenses,
    cashRegister: cashRegister ?? buildCashRegisterFallback(date, movements),
    movements,
  };
}

/* ---------- presentation helpers ---------- */

function formatRowDate(value: string | null | undefined) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return rowDateFormatter.format(date).replace(".", "");
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

function percentOf(part: number, total: number) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-1">
      <h2 className="text-lg font-semibold tracking-tight">{children}</h2>
      {aside}
    </div>
  );
}

function ShowMoreButton({ hidden, onClick }: { hidden: number; onClick: () => void }) {
  if (hidden <= 0) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-12 w-full rounded-2xl bg-card text-base font-medium text-primary shadow-soft transition-transform outline-none active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-ring"
    >
      Ver más ({hidden})
    </button>
  );
}

function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 py-2">
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} className="h-12 w-full rounded-xl" />
      ))}
    </div>
  );
}

/**
 * The headline: how much money stayed after expenses, told as a sentence,
 * with income (green) and expenses (red) as two bars to compare at a glance.
 */
function BalanceHero({
  label,
  income,
  expenses,
  net,
  isLoading,
}: {
  label: string;
  income: number;
  expenses: number;
  net: number;
  isLoading: boolean;
}) {
  const max = Math.max(income, expenses, 1);
  const isNegative = net < 0;

  return (
    <section aria-label={label} className="min-w-0 rounded-3xl bg-card p-4 shadow-soft sm:p-6">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      {isLoading ? (
        <Skeleton className="mt-2 h-10 w-40 rounded-xl" />
      ) : (
        <p
          className={cn(
            "mt-1 text-[2rem] leading-tight font-bold tracking-tight tabular-nums sm:text-5xl",
            isNegative ? "text-ios-red" : "text-foreground"
          )}
        >
          {formatCurrency(net)}
        </p>
      )}
      <p className="mt-1 text-[15px] text-muted-foreground">
        {isNegative
          ? "Se gastó más de lo que entró."
          : income === 0 && expenses === 0
            ? "Todavía no hay ventas ni gastos."
            : "Es lo que quedó después de los gastos."}
      </p>

      <div className="mt-5 grid gap-3">
        {[
          { name: "Entró", icon: TrendingUp, value: income, bar: "bg-ios-green", text: "text-ios-green" },
          { name: "Salió", icon: TrendingDown, value: expenses, bar: "bg-ios-red", text: "text-ios-red" },
        ].map(({ name, icon: Icon, value, bar, text }) => (
          <div key={name} className="grid gap-1.5">
            <div className="flex items-center justify-between gap-3 text-[15px]">
              <span className={cn("flex items-center gap-1.5 font-medium", text)}>
                <Icon className="size-4" weight="bold" />
                {name}
              </span>
              <span className="font-semibold tabular-nums">
                {isLoading ? "—" : `${name === "Salió" && value > 0 ? "−" : ""}${formatCurrency(value)}`}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-foreground/6">
              <div
                className={cn("h-full rounded-full transition-[width] duration-500", bar)}
                style={{ width: isLoading ? "0%" : `${(value / max) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** A row with a tinted icon, a title with a plain-language subtitle, the amount and its share bar. */
function ShareRow({
  icon: Icon,
  tint,
  bar,
  title,
  subtitle,
  amount,
  share,
}: {
  icon: AppIcon;
  tint: string;
  bar: string;
  title: ReactNode;
  subtitle: ReactNode;
  amount: number;
  share: number;
}) {
  return (
    <li className="group/row flex items-center gap-3 sm:gap-4">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", tint)}>
        <Icon className="size-5" weight="fill" />
      </span>
      <div className="min-w-0 flex-1 border-b border-border/70 py-3 group-last/row:border-0">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 font-medium break-words">{title}</p>
            <p className="line-clamp-2 text-sm break-words text-muted-foreground">{subtitle}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-semibold tabular-nums">{formatCurrency(amount)}</p>
            <p className="text-[12px] text-muted-foreground tabular-nums">{share}%</p>
          </div>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/6">
          <div className={cn("h-full rounded-full", bar)} style={{ width: `${share}%` }} />
        </div>
      </div>
    </li>
  );
}

function IncomeSources({ data, isLoading }: { data: DailyReportView | MonthlyReportResponse | null; isLoading: boolean }) {
  const total = toNumber(data?.totalRevenue);
  const sources = [
    {
      key: "new",
      icon: UserPlus,
      tint: "bg-ios-orange/14 text-ios-orange",
      bar: "bg-ios-orange",
      title: "Nuevas membresías",
      subtitle: plural(toNumber(data?.newMemberships), "persona se matriculó", "personas se matricularon"),
      amount: toNumber(data?.newMembershipRevenue),
    },
    {
      key: "renewal",
      icon: Repeat2,
      tint: "bg-ios-green/14 text-ios-green",
      bar: "bg-ios-green",
      title: "Renovaciones",
      subtitle: plural(toNumber(data?.renewals), "persona renovó", "personas renovaron"),
      amount: toNumber(data?.renewalRevenue),
    },
    {
      key: "products",
      icon: Package,
      tint: "bg-ios-pink/12 text-ios-pink",
      bar: "bg-ios-pink",
      title: "Productos",
      subtitle: `${plural(toNumber(data?.productUnits), "unidad vendida", "unidades vendidas")} en ${plural(
        toNumber(data?.productSales),
        "venta",
        "ventas"
      )}`,
      amount: toNumber(data?.productRevenue),
    },
  ];

  return (
    <section aria-label="De dónde vino el dinero" className="min-w-0 space-y-2">
      <SectionTitle>¿De dónde vino el dinero?</SectionTitle>
      <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
        {isLoading ? (
          <CardSkeleton />
        ) : (
          <ul>
            {sources.map(({ key, ...source }) => (
              <ShareRow key={key} {...source} share={percentOf(source.amount, total)} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function PaymentSplit({ cash, yape, isLoading }: { cash: number; yape: number; isLoading: boolean }) {
  const total = cash + yape;
  return (
    <section aria-label="Cómo pagaron" className="min-w-0 space-y-2">
      <SectionTitle>¿Cómo pagaron?</SectionTitle>
      <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
        {isLoading ? (
          <CardSkeleton rows={2} />
        ) : (
          <ul>
            <ShareRow
              icon={Banknote}
              tint="bg-ios-teal/14 text-ios-teal"
              bar="bg-ios-teal"
              title="Efectivo"
              subtitle="Billetes y monedas"
              amount={cash}
              share={percentOf(cash, total)}
            />
            <ShareRow
              icon={Smartphone}
              tint="bg-ios-purple/12 text-ios-purple"
              bar="bg-ios-purple"
              title="Yape"
              subtitle="Pagos por el celular"
              amount={yape}
              share={percentOf(yape, total)}
            />
          </ul>
        )}
      </div>
    </section>
  );
}

/** One line of the cash-register count, with the efectivo / Yape split underneath. */
function CashLine({
  label,
  cash,
  yape,
  strong,
  valueClass,
  sign = "",
}: {
  label: string;
  cash: number;
  yape: number;
  strong?: boolean;
  valueClass?: string;
  sign?: string;
}) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5">
      <span className="min-w-0">
        <span className={cn("block text-base", strong && "font-semibold")}>{label}</span>
        <span className="block text-[13px] text-muted-foreground tabular-nums">
          Efectivo {formatCurrency(cash)} · Yape {formatCurrency(yape)}
        </span>
      </span>
      <span className={cn("shrink-0 text-base tabular-nums", strong ? "font-semibold" : "text-muted-foreground", valueClass)}>
        {sign}
        {formatCurrency(cash + yape)}
      </span>
    </div>
  );
}

function CashDay({ cashRegister, isLoading }: { cashRegister: CashRegisterView | null | undefined; isLoading: boolean }) {
  const register: Partial<CashRegisterView> = cashRegister ?? {};
  const difference = toNumber(register.cashDifference) + toNumber(register.yapeDifference);
  const result =
    difference === 0
      ? { label: "✓ Cuadra", className: "text-ios-green", text: "El dinero contado coincide con lo esperado." }
      : difference > 0
        ? { label: `Sobra ${formatCurrency(difference)}`, className: "text-ios-orange", text: "Se contó más dinero del esperado." }
        : {
            label: `Falta ${formatCurrency(Math.abs(difference))}`,
            className: "text-ios-red",
            text: "Se contó menos dinero del esperado.",
          };

  return (
    <section aria-label="Caja del día" className="space-y-2">
      <SectionTitle
        aside={
          !isLoading && (
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-[13px] font-medium",
                register.closed ? "bg-foreground/6 text-muted-foreground" : "bg-ios-teal/14 text-ios-teal"
              )}
            >
              {register.closed ? "Cerrada" : "Abierta"}
            </span>
          )
        }
      >
        Caja del día
      </SectionTitle>
      <div className="divide-y divide-border/60 overflow-hidden rounded-3xl bg-card shadow-soft">
        {isLoading ? (
          <div className="px-4">
            <CardSkeleton rows={4} />
          </div>
        ) : (
          <>
            <CashLine label="Empezó con" cash={toNumber(register.openingCashAmount)} yape={toNumber(register.openingYapeAmount)} />
            <CashLine
              label="Entró"
              cash={toNumber(register.cashIncome)}
              yape={toNumber(register.yapeIncome)}
              valueClass="text-ios-green"
              sign="+"
            />
            <CashLine
              label="Salió"
              cash={toNumber(register.cashExpenses)}
              yape={toNumber(register.yapeExpenses)}
              valueClass={toNumber(register.cashExpenses) + toNumber(register.yapeExpenses) > 0 ? "text-ios-red" : undefined}
              sign={toNumber(register.cashExpenses) + toNumber(register.yapeExpenses) > 0 ? "−" : ""}
            />
            <CashLine
              label="Debería haber"
              cash={toNumber(register.expectedClosingCashAmount)}
              yape={toNumber(register.expectedClosingYapeAmount)}
              strong
            />
            {register.closed ? (
              <>
                <CashLine
                  label="Se contó"
                  cash={toNumber(register.closingCashAmount)}
                  yape={toNumber(register.closingYapeAmount)}
                />
                <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5">
                  <span className="min-w-0">
                    <span className="block text-base font-semibold">Resultado</span>
                    <span className="block text-[13px] text-muted-foreground">{result.text}</span>
                  </span>
                  <span className={cn("shrink-0 text-base font-semibold tabular-nums", result.className)}>{result.label}</span>
                </div>
              </>
            ) : (
              <p className="px-4 py-3 text-[13px] text-muted-foreground">
                La caja aún no se cierra. Al cerrarla en Caja verás si el dinero cuadra.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function ExpenseList({
  title,
  expenses,
  isLoading,
  canViewAudit,
  emptyText,
}: {
  title: string;
  expenses: ExpenseResponse[];
  isLoading: boolean;
  canViewAudit: boolean;
  emptyText: string;
}) {
  const [visible, setVisible] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [expenses]);

  const total = expenses.reduce((sum, expense) => sum + toNumber(expense.amount), 0);

  return (
    <section aria-label={title} className="space-y-2">
      <SectionTitle
        aside={
          !isLoading &&
          expenses.length > 0 && (
            <span className="text-sm text-muted-foreground tabular-nums">−{formatCurrency(total)}</span>
          )
        }
      >
        {title}
      </SectionTitle>
      <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
        {isLoading ? (
          <CardSkeleton />
        ) : expenses.length ? (
          <ul>
            {expenses.slice(0, visible).map((expense) => {
              const meta = [
                (expense.category && EXPENSE_CATEGORY_LABELS[expense.category]) || expense.category,
                formatRowDate(expense.createdAt),
                formatPaymentMethod(expense),
                expense.paidFromCashRegister ? "salió de caja" : "fuera de caja",
                canViewAudit && expense.createdByName ? `por ${expense.createdByName}` : null,
              ].filter(Boolean);
              return (
                <li key={expense.id} className="group/row flex items-center gap-3 sm:gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground/6 text-muted-foreground">
                    <Receipt className="size-5" weight="fill" />
                  </span>
                  <div className="flex min-w-0 flex-1 items-center gap-3 border-b border-border/70 py-3 group-last/row:border-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{expense.note ?? expense.productName ?? "Gasto"}</p>
                      <p className="truncate text-sm text-muted-foreground">{meta.join(" · ")}</p>
                    </div>
                    <strong className="shrink-0 text-base font-semibold text-ios-red tabular-nums">
                      −{formatCurrency(expense.amount)}
                    </strong>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-4 text-sm text-muted-foreground">{emptyText}</p>
        )}
      </div>
      <ShowMoreButton hidden={expenses.length - visible} onClick={() => setVisible((count) => count + PAGE_SIZE)} />
    </section>
  );
}

function MembershipsReport({
  report,
  isLoading,
  canViewAudit,
}: {
  report: MonthlyReportResponse | null;
  isLoading: boolean;
  canViewAudit: boolean;
}) {
  const [filter, setFilter] = useState<MembershipFilter>("all");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const movements = useMemo(
    () =>
      (report?.movements ?? []).filter((movement) =>
        filter === "all"
          ? movement.type === "MEMBERSHIP_SALE" || movement.type === "MEMBERSHIP_RENEWAL"
          : movement.type === filter
      ),
    [report, filter]
  );

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [report, filter]);

  const newCount = toNumber(report?.newMemberships);
  const renewalCount = toNumber(report?.renewals);
  const total = newCount + renewalCount;

  return (
    <>
      <section aria-label="Resumen de matrículas" className="min-w-0 rounded-3xl bg-card p-4 shadow-soft sm:p-6">
        <p className="text-sm font-medium text-muted-foreground">Membresías vendidas</p>
        {isLoading ? (
          <Skeleton className="mt-2 h-10 w-32 rounded-xl" />
        ) : (
          <p className="mt-1 text-[2rem] leading-tight font-bold tracking-tight tabular-nums sm:text-5xl">{total}</p>
        )}
        <p className="mt-1 text-[15px] text-muted-foreground">
          Entraron {formatCurrency(report?.membershipRevenue ?? 0)} por membresías.
        </p>

        {/* Split bar: new (orange) vs renewals (green) */}
        <div className="mt-5 flex h-2.5 overflow-hidden rounded-full bg-foreground/6">
          <div className="h-full bg-ios-orange transition-[width] duration-500" style={{ width: `${percentOf(newCount, total)}%` }} />
          <div className="h-full bg-ios-green transition-[width] duration-500" style={{ width: `${percentOf(renewalCount, total)}%` }} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[
            {
              label: "Nuevas",
              hint: "Primera membresía",
              dot: "bg-ios-orange",
              count: newCount,
              amount: report?.newMembershipRevenue,
            },
            {
              label: "Renovaciones",
              hint: "Volvieron a pagar",
              dot: "bg-ios-green",
              count: renewalCount,
              amount: report?.renewalRevenue,
            },
          ].map(({ label, hint, dot, count, amount }) => (
            <div key={label} className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-medium">
                <span className={cn("size-2.5 rounded-full", dot)} aria-hidden="true" />
                {label}
              </p>
              <p className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums">{isLoading ? "—" : count}</p>
              <p className="truncate text-[13px] text-muted-foreground">
                {formatCurrency(amount ?? 0)} · {hint}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Matrículas del mes" className="min-w-0 space-y-2">
        <SectionTitle>Quiénes se matricularon</SectionTitle>
        <div className="flex items-center justify-between gap-3 px-1">
          <FilterTabs ariaLabel="Filtrar matrículas" options={MEMBERSHIP_FILTERS} value={filter} onChange={setFilter} />
        </div>
        <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
          {isLoading ? (
            <CardSkeleton rows={4} />
          ) : movements.length ? (
            <ul>
              {movements.slice(0, visible).map((movement) => {
                const isNew = movement.type === "MEMBERSHIP_SALE";
                const Icon = isNew ? UserPlus : Repeat2;
                const meta = [
                  isNew ? "Nueva" : "Renovación",
                  movement.description,
                  formatRowDate(movement.createdAt),
                  formatPaymentMethod(movement),
                  canViewAudit && movement.createdByName ? `por ${movement.createdByName}` : null,
                ].filter(Boolean);
                return (
                  <li key={movement.id} className="group/row flex items-center gap-3 sm:gap-4">
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-full",
                        isNew ? "bg-ios-orange/14 text-ios-orange" : "bg-ios-green/14 text-ios-green"
                      )}
                    >
                      <Icon className="size-5" weight="fill" />
                    </span>
                    <div className="flex min-w-0 flex-1 items-center gap-3 border-b border-border/70 py-3 group-last/row:border-0">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{movement.clientName ?? "Sin cliente"}</p>
                        <p className="truncate text-sm text-muted-foreground">{meta.join(" · ")}</p>
                      </div>
                      <strong className="shrink-0 text-base font-semibold tabular-nums">
                        {formatCurrency(movement.amount)}
                      </strong>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-4 text-sm text-muted-foreground">No hay matrículas en este mes.</p>
          )}
        </div>
        <ShowMoreButton hidden={movements.length - visible} onClick={() => setVisible((count) => count + PAGE_SIZE)} />
      </section>
    </>
  );
}

function Reports() {
  const { logout, user } = useAuth();
  const [reportType, setReportType] = useState<ReportType>("daily");
  const [month, setMonth] = useState(() => formatMonthValue(new Date()));
  const [day, setDay] = useState(todayInLima);
  const [report, setReport] = useState<MonthlyReportResponse | null>(null);
  const [dailyReport, setDailyReport] = useState<DailyReportView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDailyLoading, setIsDailyLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dailyError, setDailyError] = useState<string | null>(null);

  const handleUnauthorized = useCallback(() => {
    logout();
  }, [logout]);

  const loadReport = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      const response = await getMonthlyReport(month, handleUnauthorized);
      setReport(response);
    } catch (err) {
      setError(getReportErrorMessage(err, "No se pudo cargar el reporte mensual"));
    } finally {
      setIsLoading(false);
    }
  }, [handleUnauthorized, month]);

  useEffect(() => {
    if (reportType === "daily") return;
    loadReport();
  }, [loadReport, reportType]);

  const loadDailyReport = useCallback(async () => {
    setDailyError(null);
    setIsDailyLoading(true);
    try {
      const response = await getDailyReport(day, handleUnauthorized);
      setDailyReport(response);
    } catch (err) {
      if (!isNotFoundError(err)) {
        setDailyError(getReportErrorMessage(err, "No se pudo cargar el reporte diario"));
        return;
      }

      try {
        const monthReport = await getMonthlyReport(day.slice(0, 7), handleUnauthorized);
        let cashRegister: CashRegisterResponse | null = null;

        try {
          cashRegister = await getCashRegister(day, handleUnauthorized);
        } catch (cashErr) {
          if (!isNotFoundError(cashErr)) {
            throw cashErr;
          }
        }

        setDailyReport(buildDailyReportFallback(day, monthReport, cashRegister));
      } catch (fallbackErr) {
        setDailyError(getReportErrorMessage(fallbackErr, "No se pudo cargar el reporte diario"));
      }
    } finally {
      setIsDailyLoading(false);
    }
  }, [day, handleUnauthorized]);

  useEffect(() => {
    if (reportType !== "daily") return;
    loadDailyReport();
  }, [loadDailyReport, reportType]);

  const canViewAudit = user?.role === "SUDO" || user?.role === "ADMIN";
  const isDaily = reportType === "daily";
  const activeError = isDaily ? dailyError : error;

  // The monthly report has no efectivo / Yape totals: add them up from its movements.
  const monthlyPayments = useMemo(() => {
    const movements = report?.movements ?? [];
    return {
      cash: movements.reduce((total, movement) => total + cashAmount(movement), 0),
      yape: movements.reduce((total, movement) => total + yapeAmount(movement), 0),
    };
  }, [report]);

  const dailyCash = toNumber(dailyReport?.cashRevenue ?? dailyReport?.cashRegister?.cashIncome);
  const dailyYape = toNumber(dailyReport?.yapeRevenue ?? dailyReport?.cashRegister?.yapeIncome);

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <FilterTabs
        ariaLabel="Tipo de reporte"
        options={REPORT_TYPE_OPTIONS}
        value={reportType}
        onChange={setReportType}
        className="w-full sm:w-auto sm:self-center"
      />

      {isDaily ? <DayNavigator day={day} onChange={setDay} /> : <MonthNavigator month={month} onChange={setMonth} />}

      {activeError && (
        <p className="px-1 text-sm text-destructive" role="alert">
          {activeError}
        </p>
      )}

      {isDaily ? (
        <>
          <BalanceHero
            label="Ganancia del día"
            income={toNumber(dailyReport?.totalRevenue)}
            expenses={toNumber(dailyReport?.totalExpenses)}
            net={toNumber(dailyReport?.netBalance ?? dailyReport?.totalRevenue)}
            isLoading={isDailyLoading}
          />
          <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
            <IncomeSources data={dailyReport} isLoading={isDailyLoading} />
            <PaymentSplit cash={dailyCash} yape={dailyYape} isLoading={isDailyLoading} />
          </div>
          <CashDay cashRegister={dailyReport?.cashRegister} isLoading={isDailyLoading} />
          <ExpenseList
            title="¿En qué se gastó?"
            expenses={dailyReport?.cashRegister?.expenses ?? []}
            isLoading={isDailyLoading}
            canViewAudit={canViewAudit}
            emptyText="No hubo gastos este día."
          />
        </>
      ) : reportType === "memberships" ? (
        <MembershipsReport report={report} isLoading={isLoading} canViewAudit={canViewAudit} />
      ) : (
        <>
          <BalanceHero
            label="Ganancia del mes"
            income={toNumber(report?.totalRevenue)}
            expenses={toNumber(report?.totalExpenses)}
            net={toNumber(report?.netBalance ?? report?.totalRevenue)}
            isLoading={isLoading}
          />
          <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
            <IncomeSources data={report} isLoading={isLoading} />
            <PaymentSplit cash={monthlyPayments.cash} yape={monthlyPayments.yape} isLoading={isLoading} />
          </div>
          <ExpenseList
            title="¿En qué se gastó?"
            expenses={report?.expenses ?? []}
            isLoading={isLoading}
            canViewAudit={canViewAudit}
            emptyText="No hubo gastos este mes."
          />
        </>
      )}
    </div>
  );
}

export default Reports;
