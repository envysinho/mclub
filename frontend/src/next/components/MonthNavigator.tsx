import { useMemo, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "@/next/components/icons";
import { buildMonthOptions, formatMonthValue } from "@/lib/months";

const monthTitleFormatter = new Intl.DateTimeFormat("es-PE", { month: "long", year: "numeric", timeZone: "UTC" });

export function shiftMonth(value: string, delta: number) {
  const [year, month] = value.split("-").map(Number);
  return formatMonthValue(new Date(year, month - 1 + delta, 1));
}

export function monthTitle(value: string) {
  if (value === formatMonthValue(new Date())) return "Este mes";
  return monthTitleFormatter.format(new Date(`${value}-01T00:00:00Z`));
}

const arrowClass =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-soft transition-transform outline-none active:scale-90 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 disabled:active:scale-100";

/** ‹ Este mes › header; limited to the months that have data (from the first one to today). */
function MonthNavigator({ month, onChange, children }: { month: string; onChange: (month: string) => void; children?: ReactNode }) {
  const firstMonth = useMemo(() => buildMonthOptions()[0]?.value ?? month, [month]);
  const currentMonth = formatMonthValue(new Date());

  return (
    <div className="flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={() => onChange(shiftMonth(month, -1))}
        disabled={month <= firstMonth}
        aria-label="Mes anterior"
        className={arrowClass}
      >
        <ChevronLeft className="size-5" weight="bold" />
      </button>
      <div className="flex min-w-0 flex-col items-center gap-1 text-center">
        <h2 className="truncate text-lg font-semibold tracking-tight first-letter:uppercase">{monthTitle(month)}</h2>
        {children}
      </div>
      <button
        type="button"
        onClick={() => onChange(shiftMonth(month, 1))}
        disabled={month >= currentMonth}
        aria-label="Mes siguiente"
        className={arrowClass}
      >
        <ChevronRight className="size-5" weight="bold" />
      </button>
    </div>
  );
}

export default MonthNavigator;
