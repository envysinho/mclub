import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { CashRegisterResponse } from "@/types/api";
import { Banknote, Calculator, Save, Scale, Smartphone, TrendingUp, Wallet, type AppIcon } from "@/next/components/icons";
import DayNavigator, { todayInLima } from "@/next/components/DayNavigator";
import { Button } from "@/next/components/ui/button";
import { Skeleton } from "@/next/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { getCashRegister, saveCashRegister } from "@/lib/api";
import { formatCurrency } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { blockNonDecimalKey, sanitizeDecimalInput } from "@/lib/inputs";

type CashForm = {
  openingCashAmount: string;
  openingYapeAmount: string;
  closingCashAmount: string;
  closingYapeAmount: string;
  note: string;
};

/** A day without a saved register yet: same shape as the server's, with no id. */
type CashRegisterView = Omit<CashRegisterResponse, "id" | "note"> & { id: number | null; note: string | null };

const EMPTY_FORM: CashForm = {
  openingCashAmount: "0",
  openingYapeAmount: "0",
  closingCashAmount: "",
  closingYapeAmount: "",
  note: "",
};

function toInputValue(value: number | string | null | undefined, fallback = "") {
  if (value === null || value === undefined) {
    return fallback;
  }
  return String(value);
}

function toNullableNumber(value: string) {
  return value === "" ? null : Number(value);
}

function isNotFoundError(err: unknown) {
  return err instanceof Error && err.message.toLowerCase() === "not found";
}

function getCashErrorMessage(err: unknown, fallback: string) {
  if (!(err instanceof Error)) {
    return fallback;
  }

  return isNotFoundError(err) ? fallback : err.message;
}

function buildEmptyCashRegister(date: string): CashRegisterView {
  return {
    id: null,
    date,
    openingCashAmount: 0,
    openingYapeAmount: 0,
    cashIncome: 0,
    yapeIncome: 0,
    cashExpenses: 0,
    yapeExpenses: 0,
    expectedClosingCashAmount: 0,
    expectedClosingYapeAmount: 0,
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

type AmountKey = "openingCashAmount" | "openingYapeAmount" | "cashIncome" | "yapeIncome" | "expectedClosingCashAmount" | "expectedClosingYapeAmount" | "cashDifference" | "yapeDifference";

const SUMMARY_CARDS: { key: string; label: string; icon: AppIcon; cash: AmountKey; yape: AmountKey }[] = [
  { key: "opening", label: "Inicio", icon: Wallet, cash: "openingCashAmount", yape: "openingYapeAmount" },
  { key: "income", label: "Ingresos", icon: TrendingUp, cash: "cashIncome", yape: "yapeIncome" },
  { key: "expected", label: "Cierre esperado", icon: Calculator, cash: "expectedClosingCashAmount", yape: "expectedClosingYapeAmount" },
  { key: "difference", label: "Diferencia", icon: Scale, cash: "cashDifference", yape: "yapeDifference" },
];

function amount(value: number | string | null | undefined) {
  return Number(value ?? 0);
}

/** Green when there is more money than expected, red when there is less. */
function differenceClass(value: number) {
  if (value > 0) return "text-ios-green";
  if (value < 0) return "text-ios-red";
  return "";
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="px-4 text-[13px] font-medium uppercase tracking-wide text-muted-foreground">{children}</h3>;
}

function SummaryCard({
  label,
  icon: Icon,
  cash,
  yape,
  isDifference,
}: {
  label: string;
  icon: AppIcon;
  cash: number;
  yape: number;
  isDifference?: boolean;
}) {
  const total = cash + yape;

  return (
    <div className="flex min-w-0 flex-col rounded-2xl bg-card p-3.5 shadow-soft sm:rounded-3xl sm:p-5">
      <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
        <Icon className="size-4" />
        {label}
      </p>
      <p
        className={cn(
          "mt-1 truncate text-lg font-bold tracking-tight tabular-nums sm:text-2xl",
          isDifference && differenceClass(total)
        )}
      >
        {formatCurrency(total)}
      </p>
      <dl className="mt-2.5 space-y-1 border-t border-border/60 pt-2.5 text-[13px] sm:mt-3 sm:pt-3 sm:text-sm">
        {([
          ["Efectivo", Banknote, cash],
          ["Yape", Smartphone, yape],
        ] as [string, AppIcon, number][]).map(([name, RowIcon, value]) => (
          <div key={name} className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-1.5 text-muted-foreground">
              <RowIcon className="size-3.5" />
              {name}
            </dt>
            <dd className={cn("tabular-nums", isDifference && differenceClass(value))}>{formatCurrency(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Settings-style row: label on the left, amount typed on the right. */
function AmountRow({
  id,
  label,
  icon: Icon,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  icon: AppIcon;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label htmlFor={id} className="flex min-h-13 cursor-text items-center gap-3 px-4">
      <Icon className="size-5 shrink-0 text-muted-foreground" />
      <span className="flex-1 text-base">{label}</span>
      <span className="flex items-center gap-1 text-base text-muted-foreground">
        S/
        <input
          id={id}
          type="text"
          inputMode="decimal"
          onKeyDown={blockNonDecimalKey}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(sanitizeDecimalInput(event.target.value))}
          className="w-24 bg-transparent text-right [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none text-base text-foreground tabular-nums outline-none placeholder:text-muted-foreground/60 sm:w-32"
        />
      </span>
    </label>
  );
}

const groupClass = "divide-y divide-border/60 overflow-hidden rounded-3xl bg-card shadow-soft";

function CashRegister() {
  const { logout } = useAuth();
  const [date, setDate] = useState(todayInLima);
  const [cashRegister, setCashRegister] = useState<CashRegisterView | null>(null);
  const [form, setForm] = useState<CashForm>(EMPTY_FORM);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState("");

  const handleUnauthorized = useCallback(() => {
    logout();
  }, [logout]);

  const loadCashRegister = useCallback(async () => {
    setError(null);
    setSuccessMessage("");
    setIsLoading(true);

    try {
      const response = await getCashRegister(date, handleUnauthorized);
      setCashRegister(response);
      setForm({
        openingCashAmount: toInputValue(response.openingCashAmount, "0"),
        openingYapeAmount: toInputValue(response.openingYapeAmount, "0"),
        closingCashAmount: toInputValue(response.closingCashAmount),
        closingYapeAmount: toInputValue(response.closingYapeAmount),
        note: response.note ?? "",
      });
    } catch (err) {
      if (isNotFoundError(err)) {
        setCashRegister(buildEmptyCashRegister(date));
        setForm(EMPTY_FORM);
      } else {
        setError(getCashErrorMessage(err, "Error al cargar caja"));
      }
    } finally {
      setIsLoading(false);
    }
  }, [date, handleUnauthorized]);

  useEffect(() => {
    loadCashRegister();
  }, [loadCashRegister]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccessMessage("");
    setIsSaving(true);

    try {
      const response = await saveCashRegister(
        {
          date,
          openingCashAmount: Number(form.openingCashAmount || 0),
          openingYapeAmount: Number(form.openingYapeAmount || 0),
          closingCashAmount: toNullableNumber(form.closingCashAmount),
          closingYapeAmount: toNullableNumber(form.closingYapeAmount),
          note: form.note.trim() || null,
        },
        handleUnauthorized
      );

      setCashRegister(response);
      setForm({
        openingCashAmount: toInputValue(response.openingCashAmount, "0"),
        openingYapeAmount: toInputValue(response.openingYapeAmount, "0"),
        closingCashAmount: toInputValue(response.closingCashAmount),
        closingYapeAmount: toInputValue(response.closingYapeAmount),
        note: response.note ?? "",
      });
      setSuccessMessage("Caja guardada.");
    } catch (err) {
      setError(getCashErrorMessage(err, "Error al guardar caja"));
    } finally {
      setIsSaving(false);
    }
  };

  const setField = (field: keyof CashForm) => (value: string) => setForm((current) => ({ ...current, [field]: value }));
  const isClosed = Boolean(cashRegister?.closed);

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <DayNavigator day={date} onChange={setDate}>
        {!isLoading && (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
              isClosed ? "bg-foreground/6 text-muted-foreground" : "bg-ios-green/14 text-ios-green"
            )}
          >
            <span className={cn("size-1.5 rounded-full", isClosed ? "bg-muted-foreground" : "bg-ios-green")} />
            {isClosed ? "Caja cerrada" : "Caja abierta"}
          </span>
        )}
      </DayNavigator>

      <section aria-label="Resumen de caja" className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
        {isLoading
          ? SUMMARY_CARDS.map((card) => <Skeleton key={card.key} className="h-36 rounded-3xl" />)
          : SUMMARY_CARDS.map((card) => (
              <SummaryCard
                key={card.key}
                label={card.label}
                icon={card.icon}
                cash={amount(cashRegister?.[card.cash])}
                yape={amount(cashRegister?.[card.yape])}
                isDifference={card.key === "difference"}
              />
            ))}
      </section>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-28 rounded-3xl" />
          ))}
        </div>
      ) : (
        <form className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:gap-x-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <SectionTitle>Apertura</SectionTitle>
            <div className={groupClass}>
              <AmountRow
                id="openingCashAmount"
                label="Efectivo"
                icon={Banknote}
                value={form.openingCashAmount}
                onChange={setField("openingCashAmount")}
              />
              <AmountRow
                id="openingYapeAmount"
                label="Yape"
                icon={Smartphone}
                value={form.openingYapeAmount}
                onChange={setField("openingYapeAmount")}
              />
            </div>
          </div>

          <div className="space-y-2">
            <SectionTitle>Cierre</SectionTitle>
            <div className={groupClass}>
              <AmountRow
                id="closingCashAmount"
                label="Efectivo"
                icon={Banknote}
                value={form.closingCashAmount}
                placeholder={amount(cashRegister?.expectedClosingCashAmount).toFixed(2)}
                onChange={setField("closingCashAmount")}
              />
              <AmountRow
                id="closingYapeAmount"
                label="Yape"
                icon={Smartphone}
                value={form.closingYapeAmount}
                placeholder={amount(cashRegister?.expectedClosingYapeAmount).toFixed(2)}
                onChange={setField("closingYapeAmount")}
              />
            </div>
            <p className="px-4 text-[13px] text-muted-foreground">
              Al guardar un monto de cierre, la caja queda cerrada. Vacío = sigue abierta.
            </p>
          </div>

          <div className="space-y-2 lg:col-span-2">
            <SectionTitle>Nota</SectionTitle>
            <div className={groupClass}>
              <textarea
                id="cashNote"
                rows={2}
                value={form.note}
                onChange={(event) => setField("note")(event.target.value)}
                placeholder="Observación de caja"
                aria-label="Nota"
                className="block w-full resize-none bg-transparent px-4 py-3.5 text-base outline-none placeholder:text-muted-foreground/60"
              />
            </div>
          </div>

          <div className="space-y-3 lg:col-span-2">
            {error && (
              <p className="px-4 text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            {successMessage && (
              <p className="px-4 text-sm text-ios-green" role="status">
                {successMessage}
              </p>
            )}
            <Button type="submit" disabled={isSaving} className="h-12 w-full rounded-2xl text-base lg:ml-auto lg:flex lg:w-56">
              <Save className="size-5" />
              {isSaving ? "Guardando..." : "Guardar caja"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export default CashRegister;
