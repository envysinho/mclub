import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { CheckIcon as Check, ChevronLeft, ChevronsUpDown, type AppIcon } from "@/next/components/icons";
import { calendarPopupClass, IosCalendar } from "@/next/components/IosCalendar";
import { Button } from "@/next/components/ui/button";
import { SheetDescription, SheetHeader, SheetTitle } from "@/next/components/ui/sheet";
import { cn } from "@/lib/utils";

/*
 * iOS grouped-form building blocks for the glass sheets (Settings / Contacts style):
 * a grey uppercase section title, a white rounded group with hairline dividers,
 * rows with the label on the left and the value typed on the right.
 */

// Number fields hide the browser's up/down spinner: iOS shows only the value.
export const fieldInputClass =
  "min-w-0 flex-1 bg-transparent text-right [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none text-base text-foreground outline-none placeholder:text-muted-foreground/60 disabled:text-muted-foreground";

export const groupRowClass =
  "flex min-h-12 w-full items-center gap-3 px-4 text-left text-base outline-none transition-colors hover:bg-foreground/3 focus-visible:bg-foreground/5 disabled:opacity-50";

/**
 * "‹ Atrás" in the top-left corner of a sheet opened from another one (e.g. a client's
 * attendances opened from their card): goes back instead of closing everything.
 */
export function SheetBackButton({ onClick, label = "Atrás" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="absolute top-3 left-2 z-10 flex h-10 items-center gap-0.5 rounded-full pr-3 pl-1 text-base text-primary outline-none active:opacity-60 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronLeft className="size-5" weight="bold" />
      {label}
    </button>
  );
}

/** Centered header of a glass sheet: tinted circle, title and a short description. */
export function SheetIntro({
  icon: Icon,
  initials,
  tintClass,
  title,
  description,
  children,
}: {
  icon?: AppIcon;
  initials?: string;
  tintClass?: string;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <SheetHeader className="items-center gap-2 px-12 pt-2 text-center">
      <span
        className={cn("flex size-16 items-center justify-center rounded-full text-xl font-semibold", tintClass)}
        aria-hidden="true"
      >
        {Icon ? <Icon className="size-8" weight="fill" /> : initials}
      </span>
      <SheetTitle className="text-xl font-semibold tracking-tight">{title}</SheetTitle>
      {description && <SheetDescription>{description}</SheetDescription>}
      {children}
    </SheetHeader>
  );
}

export function FormSection({
  title,
  footer,
  aside,
  className,
  children,
}: {
  title?: ReactNode;
  footer?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section className={cn("space-y-1.5", className)}>
      {(title || aside) && (
        <div className="flex items-center justify-between gap-3 px-4">
          {title && <h3 className="text-[13px] font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>}
          {aside}
        </div>
      )}
      <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card shadow-soft">{children}</div>
      {footer && <p className="px-4 text-[13px] text-muted-foreground">{footer}</p>}
    </section>
  );
}

/** One row: label on the left, control on the right. */
export function FormRow({
  label,
  htmlFor,
  className,
  children,
}: {
  label: ReactNode;
  htmlFor?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className={cn("flex min-h-12 items-center gap-3 px-4", className)}>
      <span className="shrink-0 text-base">{label}</span>
      {children}
    </label>
  );
}

function optionText(children: ReactNode) {
  return Children.toArray(children)
    .map((child) => (typeof child === "string" || typeof child === "number" ? String(child) : ""))
    .join("");
}

/**
 * iOS pull-down menu for a form row: the current value on the right with up/down chevrons,
 * and a glass menu with a check on the selected option. Takes <option> children like a
 * native select and calls onChange({ target: { value } }) so it is a drop-in replacement.
 */
/** What the form controls hand to onChange: the same shape a native input would. */
export type FieldChange = { target: { value: string } };

type FormSelectProps = {
  id?: string;
  value?: string | number | null;
  onChange?: (event: FieldChange) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  children?: ReactNode;
};

export function FormSelect({ id, value, onChange, required, disabled, placeholder = "Seleccionar", children }: FormSelectProps) {
  const options = Children.toArray(children)
    .filter((child): child is ReactElement<{ value?: string | number; children?: ReactNode }> =>
      isValidElement(child) && child.type === "option"
    )
    .map((child) => ({ value: String(child.props.value ?? ""), label: optionText(child.props.children) }));
  const choices = options.filter((option) => option.value !== "");
  const current = options.find((option) => option.value === String(value ?? ""));
  const currentLabel = current && current.value !== "" ? current.label : placeholder;

  return (
    <span className="relative flex min-w-0 flex-1 justify-end">
      <MenuPrimitive.Root>
        <MenuPrimitive.Trigger
          id={id}
          disabled={disabled}
          className={cn(
            "flex min-w-0 max-w-full items-center gap-1.5 rounded-lg text-base outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
            current && current.value !== "" ? "text-muted-foreground" : "text-muted-foreground/60"
          )}
        >
          <span className="truncate">{currentLabel}</span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground/70" />
        </MenuPrimitive.Trigger>
        <MenuPrimitive.Portal>
          <MenuPrimitive.Positioner className="isolate z-[60] outline-none" align="end" side="bottom" sideOffset={6}>
            <MenuPrimitive.Popup className="glass-menu glass-pop max-h-(--available-height) min-w-56 overflow-y-auto rounded-[1.4rem] p-1.5 text-foreground outline-none">
              {choices.map((option, index) => {
                const selected = option.value === String(value ?? "");
                return (
                  <MenuPrimitive.Item
                    key={option.value}
                    onClick={() => onChange?.({ target: { value: option.value } })}
                    className="glass-pop-item flex min-h-11 cursor-default items-center gap-2.5 rounded-xl px-3 text-base outline-none transition-colors select-none"
                    style={{ animationDelay: `${60 + index * 30}ms` }}
                  >
                    <Check className={cn("size-4 shrink-0", selected ? "text-foreground" : "invisible")} weight="bold" />
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  </MenuPrimitive.Item>
                );
              })}
            </MenuPrimitive.Popup>
          </MenuPrimitive.Positioner>
        </MenuPrimitive.Portal>
      </MenuPrimitive.Root>
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value ?? ""}
          onChange={() => {}}
          className="pointer-events-none absolute right-0 bottom-0 size-px opacity-0"
        />
      )}
    </span>
  );
}

const shortDateFormatter = new Intl.DateTimeFormat("es-PE", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatShortDate(value: string) {
  if (!value) return "";
  return shortDateFormatter.format(new Date(`${value}T00:00:00Z`)).replaceAll(".", "");
}

/**
 * iOS compact date picker for a form row: the date in a grey pill that opens the
 * glass calendar. Drop-in for <input type="date">: onChange({ target: { value } }).
 */
type FormDateProps = {
  id?: string;
  value?: string | null;
  onChange?: (event: FieldChange) => void;
  required?: boolean;
  disabled?: boolean;
  min?: string;
  max?: string;
};

export function FormDate({ id, value, onChange, required, disabled, min, max }: FormDateProps) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative ml-auto flex shrink-0 justify-end">
      <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
        <PopoverPrimitive.Trigger
          id={id}
          disabled={disabled}
          className={cn(
            "rounded-lg px-2.5 py-1 text-base tabular-nums transition-[background-color,color,scale] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 disabled:opacity-50",
            open ? "bg-primary/12 text-primary" : "bg-foreground/6 text-foreground",
            !value && "text-muted-foreground"
          )}
        >
          {value ? formatShortDate(value) : "Elegir fecha"}
        </PopoverPrimitive.Trigger>
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Positioner className="isolate z-[60] outline-none" side="bottom" align="end" sideOffset={8}>
            <PopoverPrimitive.Popup className={calendarPopupClass}>
              <IosCalendar
                value={value ?? undefined}
                min={min}
                max={max}
                onSelect={(next: string) => {
                  onChange?.({ target: { value: next } });
                  setOpen(false);
                }}
              />
            </PopoverPrimitive.Popup>
          </PopoverPrimitive.Positioner>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value ?? ""}
          onChange={() => {}}
          className="pointer-events-none absolute right-0 bottom-0 size-px opacity-0"
        />
      )}
    </span>
  );
}

export function IosSwitch({
  checked,
  onChange,
  label,
  disabled,
  id,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "inline-flex h-7.5 w-12.5 shrink-0 items-center rounded-full p-0.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
        checked ? "bg-ios-green" : "bg-foreground/15"
      )}
    >
      <span
        className={cn(
          "size-6.5 rounded-full bg-white shadow-sm transition-transform",
          checked ? "translate-x-5" : "translate-x-0"
        )}
      />
    </button>
  );
}

/** Big primary action at the bottom of a sheet, with the form error above it. */
export function SheetSubmit({
  error,
  disabled,
  children,
}: {
  error?: string | null;
  disabled?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-3">
      {error && (
        <p className="px-4 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" disabled={disabled} className="h-12 w-full rounded-2xl text-base">
        {children}
      </Button>
    </div>
  );
}

const WHEEL_ROW = 36;
const WHEEL_SIDE_ROWS = 2; // rows visible above and below the selected one

/**
 * iOS picker wheel for whole numbers (like the alarm / timer): drag up or down, it snaps
 * to each number and the centered one is the value. Rows tilt away in 3D as they leave
 * the center. value / onChange work with strings, like the other form inputs.
 */
type NumberWheelProps = {
  id?: string;
  value: string | number;
  onChange: (value: string) => void;
  min?: number;
  max?: number;
  label?: string;
};

export function NumberWheel({ id, value, onChange, min = 0, max = 999, label }: NumberWheelProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<(HTMLDivElement | null)[]>([]);
  const frameRef = useRef(0);
  const settleRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isUserScrollingRef = useRef(false);
  const emittedRef = useRef<number | null>(null);
  const parsed = Number.parseInt(String(value), 10);
  const number = Math.min(max, Math.max(min, Number.isFinite(parsed) ? parsed : min));
  const count = max - min + 1;

  // Tilt and fade the rows around the current scroll position.
  const paint = () => {
    const list = listRef.current;
    if (!list) return;
    const position = list.scrollTop / WHEEL_ROW;
    const from = Math.max(0, Math.floor(position) - 8);
    const to = Math.min(count - 1, Math.ceil(position) + 8);
    for (let index = from; index <= to; index += 1) {
      const item = itemsRef.current[index];
      if (!item) continue;
      const distance = index - position;
      const angle = Math.max(-75, Math.min(75, distance * 22));
      item.style.transform = `rotateX(${-angle}deg)`;
      item.style.opacity = String(Math.max(0.2, 1 - Math.abs(distance) * 0.3));
    }
  };

  const scrollToNumber = (target: number, behavior: ScrollBehavior = "auto") => {
    listRef.current?.scrollTo({ top: (target - min) * WHEEL_ROW, behavior });
  };

  // Follow outside changes (opening another product) but never fight the user's finger.
  useLayoutEffect(() => {
    if (isUserScrollingRef.current) return;
    emittedRef.current = number;
    scrollToNumber(number);
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [number, min, max]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current);
      clearTimeout(settleRef.current);
    },
    []
  );

  const handleScroll = () => {
    const list = listRef.current;
    if (!list) return;
    isUserScrollingRef.current = true;
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(paint);

    const next = Math.min(max, Math.max(min, min + Math.round(list.scrollTop / WHEEL_ROW)));
    if (next !== emittedRef.current) {
      emittedRef.current = next;
      onChange(String(next));
      navigator.vibrate?.(3);
    }

    clearTimeout(settleRef.current);
    settleRef.current = setTimeout(() => {
      isUserScrollingRef.current = false;
    }, 150);
  };

  return (
    <div className="relative mx-auto w-full max-w-56 select-none">
      {/* Selection band behind the centered row */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 rounded-xl bg-foreground/6"
        style={{ top: WHEEL_ROW * WHEEL_SIDE_ROWS, height: WHEEL_ROW }}
      />
      <div
        ref={listRef}
        id={id}
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuenow={number}
        aria-valuemin={min}
        aria-valuemax={max}
        onScroll={handleScroll}
        onKeyDown={(event) => {
          const delta = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
          if (!delta) return;
          event.preventDefault();
          scrollToNumber(Math.min(max, Math.max(min, number + delta)), "smooth");
        }}
        className="relative snap-y snap-mandatory overflow-y-scroll overscroll-contain rounded-xl outline-none [perspective:700px] [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent,black_28%,black_72%,transparent)]"
        style={{ height: WHEEL_ROW * (WHEEL_SIDE_ROWS * 2 + 1) }}
      >
        <div aria-hidden="true" style={{ height: WHEEL_ROW * WHEEL_SIDE_ROWS }} />
        {Array.from({ length: count }, (_, index) => (
          <div
            key={index}
            ref={(element) => {
              itemsRef.current[index] = element;
            }}
            onClick={() => scrollToNumber(min + index, "smooth")}
            className="flex snap-center items-center justify-center text-[22px] tabular-nums [backface-visibility:hidden]"
            style={{ height: WHEEL_ROW }}
          >
            {min + index}
          </div>
        ))}
        <div aria-hidden="true" style={{ height: WHEEL_ROW * WHEEL_SIDE_ROWS }} />
      </div>
    </div>
  );
}
