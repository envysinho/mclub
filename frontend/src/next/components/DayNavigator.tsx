import { useState, type ReactNode } from "react";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { CalendarDays, ChevronLeft, ChevronRight } from "@/next/components/icons";
import { calendarPopupClass, IosCalendar } from "@/next/components/IosCalendar";
import { cn } from "@/lib/utils";

const BUSINESS_TIME_ZONE = "America/Lima";
const limaDayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE });
const dayTitleFormatter = new Intl.DateTimeFormat("es-PE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** Today's business day in Lima, as YYYY-MM-DD. */
export function todayInLima() {
  return limaDayFormatter.format(new Date());
}

export function shiftDay(day: string, delta: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function dayTitle(day: string) {
  const today = todayInLima();
  if (day === today) return "Hoy";
  if (day === shiftDay(today, -1)) return "Ayer";
  return dayTitleFormatter.format(new Date(`${day}T00:00:00Z`));
}

const arrowClass =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-soft transition-transform outline-none active:scale-90 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 disabled:active:scale-100";

/**
 * ‹ Hoy › header to move one business day at a time; never past today.
 * Tapping the title opens the calendar to jump straight to any day.
 */
function DayNavigator({ day, onChange, children }: { day: string; onChange: (day: string) => void; children?: ReactNode }) {
  const today = todayInLima();
  const isToday = day === today;
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <div className="flex items-center justify-between gap-3">
      <button type="button" onClick={() => onChange(shiftDay(day, -1))} aria-label="Día anterior" className={arrowClass}>
        <ChevronLeft className="size-5" weight="bold" />
      </button>
      <div className="flex min-w-0 flex-col items-center gap-1 text-center">
        <PopoverPrimitive.Root open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverPrimitive.Trigger
            aria-label="Elegir día en el calendario"
            className={cn(
              "flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 transition-[background-color,scale] duration-200 outline-none hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring active:scale-95",
              pickerOpen && "bg-foreground/6"
            )}
          >
            <h2 className="truncate text-lg font-semibold tracking-tight first-letter:uppercase">{dayTitle(day)}</h2>
            <CalendarDays className="size-4 shrink-0 text-primary" weight={pickerOpen ? "fill" : "regular"} />
          </PopoverPrimitive.Trigger>
          <PopoverPrimitive.Portal>
            <PopoverPrimitive.Positioner className="isolate z-[60] outline-none" side="bottom" align="center" sideOffset={8}>
              <PopoverPrimitive.Popup className={calendarPopupClass}>
                <IosCalendar
                  value={day}
                  max={today}
                  onSelect={(next: string) => {
                    onChange(next);
                    setPickerOpen(false);
                  }}
                />
              </PopoverPrimitive.Popup>
            </PopoverPrimitive.Positioner>
          </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>
        {children}
      </div>
      <button
        type="button"
        onClick={() => onChange(shiftDay(day, 1))}
        disabled={isToday}
        aria-label="Día siguiente"
        className={arrowClass}
      >
        <ChevronRight className="size-5" weight="bold" />
      </button>
    </div>
  );
}

export default DayNavigator;
