import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, type AppIcon } from "@/next/components/icons";
import { cn } from "@/lib/utils";

/*
 * iOS inline date picker: "diciembre 2026" with ‹ › on top, a Monday-first grid,
 * the chosen day in a filled accent circle and today in accent text.
 * Works with YYYY-MM-DD strings, like <input type="date">.
 */

const WEEKDAYS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
const monthFormatter = new Intl.DateTimeFormat("es-PE", { month: "long", year: "numeric", timeZone: "UTC" });
const limaDayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" });

type MonthView = { year: number; month: number };

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function toValue(year: number, month: number, day: number) {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

function parseMonth(value: string): MonthView {
  const [year, month] = value.split("-").map(Number);
  return { year, month: month - 1 };
}

function addMonths({ year, month }: MonthView, delta: number): MonthView {
  const date = new Date(Date.UTC(year, month + delta, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

function monthKey({ year, month }: MonthView) {
  return `${year}-${pad(month + 1)}`;
}

type IosCalendarProps = {
  value?: string;
  onSelect: (value: string) => void;
  min?: string;
  max?: string;
};

export function IosCalendar({ value, onSelect, min, max }: IosCalendarProps) {
  const today = limaDayFormatter.format(new Date());
  const [view, setView] = useState(() => parseMonth(value || today));
  const [direction, setDirection] = useState(0);
  const swipeRef = useRef<number | null>(null);

  // Opening on another date jumps to its month.
  useEffect(() => {
    if (value) setView(parseMonth(value));
  }, [value]);

  const canPrev = !min || monthKey(view) > min.slice(0, 7);
  const canNext = !max || monthKey(view) < max.slice(0, 7);

  const go = (delta: number) => {
    if ((delta < 0 && !canPrev) || (delta > 0 && !canNext)) return;
    setDirection(delta);
    setView((current) => addMonths(current, delta));
  };

  const daysInMonth = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
  const leadingBlanks = (new Date(Date.UTC(view.year, view.month, 1)).getUTCDay() + 6) % 7;
  const todayAllowed = (!min || today >= min) && (!max || today <= max);

  return (
    <div
      className="w-[20rem] max-w-[calc(100vw-2rem)] p-3 select-none"
      onPointerDown={(event) => {
        swipeRef.current = event.clientX;
      }}
      onPointerUp={(event) => {
        if (swipeRef.current == null) return;
        const deltaX = event.clientX - swipeRef.current;
        swipeRef.current = null;
        if (Math.abs(deltaX) > 50) go(deltaX < 0 ? 1 : -1);
      }}
    >
      <div className="flex items-center justify-between gap-2 pb-2 pl-2">
        <span className="text-[17px] font-semibold tracking-tight first-letter:uppercase" aria-live="polite">
          {monthFormatter.format(new Date(Date.UTC(view.year, view.month, 1)))}
        </span>
        <span className="flex items-center">
          {([
            [-1, ChevronLeft, "Mes anterior", canPrev],
            [1, ChevronRight, "Mes siguiente", canNext],
          ] as [number, AppIcon, string, boolean][]).map(([delta, Icon, label, enabled]) => (
            <button
              key={label}
              type="button"
              onClick={() => go(delta)}
              disabled={!enabled}
              aria-label={label}
              className="flex size-9 items-center justify-center rounded-full text-primary transition-transform outline-none hover:bg-foreground/6 focus-visible:ring-2 focus-visible:ring-ring active:scale-90 disabled:text-muted-foreground/35 disabled:active:scale-100"
            >
              <Icon className="size-5" weight="bold" />
            </button>
          ))}
        </span>
      </div>

      <div className="grid grid-cols-7 pb-1" aria-hidden="true">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday} className="text-center text-[11px] font-semibold uppercase text-muted-foreground/70">
            {weekday}
          </span>
        ))}
      </div>

      <div
        key={monthKey(view)}
        role="grid"
        className={cn(
          "grid grid-cols-7 gap-y-0.5 duration-300 animate-in fade-in-0",
          direction > 0 && "slide-in-from-right-6",
          direction < 0 && "slide-in-from-left-6"
        )}
      >
        {Array.from({ length: leadingBlanks }, (_, index) => (
          <span key={`blank-${index}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, index) => {
          const day = index + 1;
          const dayValue = toValue(view.year, view.month, day);
          const isSelected = dayValue === value;
          const isToday = dayValue === today;
          const isDisabled = (min && dayValue < min) || (max && dayValue > max);
          return (
            <button
              key={dayValue}
              type="button"
              disabled={Boolean(isDisabled)}
              aria-pressed={isSelected}
              aria-current={isToday ? "date" : undefined}
              onClick={() => onSelect(dayValue)}
              className={cn(
                "mx-auto flex size-10 items-center justify-center rounded-full text-[17px] tabular-nums transition-[transform,background-color] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-90",
                isSelected
                  ? "bg-primary font-semibold text-primary-foreground shadow-sm"
                  : isToday
                    ? "font-semibold text-primary hover:bg-primary/10"
                    : "hover:bg-foreground/6",
                isDisabled && "text-muted-foreground/35 hover:bg-transparent active:scale-100"
              )}
            >
              {day}
            </button>
          );
        })}
      </div>

      {todayAllowed && value !== today && (
        <div className="mt-1 flex justify-end border-t border-foreground/10 pt-1.5">
          <button
            type="button"
            onClick={() => onSelect(today)}
            className="rounded-full px-3 py-1.5 text-[15px] font-medium text-primary outline-none hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring"
          >
            Ir a hoy
          </button>
        </div>
      )}
    </div>
  );
}

/** Classes for the glass popup that holds the calendar. */
export const calendarPopupClass = "glass-menu glass-pop rounded-[1.6rem] text-foreground outline-none";

export default IosCalendar;
