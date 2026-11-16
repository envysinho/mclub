import { useRef } from "react";
import { CalendarDays, CheckIcon, Search, X } from "@/next/components/icons";
import { cn } from "@/lib/utils";

/** Titled block inside the sale sheet. */
export function SaleSection({ step, title, hint, children, className }) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex items-baseline gap-2">
        {step && (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground text-[11px] font-semibold text-background">
            {step}
          </span>
        )}
        <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
        {hint && <span className="ml-auto text-xs text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

/** Pill-style segmented control. options: [{ value, label, icon? }] */
export function Segmented({ value, onChange, options, ariaLabel, size = "md" }) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="grid gap-1 rounded-2xl bg-muted p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map(({ value: optionValue, label, icon: Icon }) => {
        const isActive = value === optionValue;
        return (
          <button
            key={optionValue}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => onChange(optionValue)}
            className={cn(
              "inline-flex items-center justify-center gap-2 rounded-xl px-3 font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
              size === "lg" ? "h-12 text-[15px]" : "h-10 text-sm",
              isActive
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {Icon && <Icon className="size-[18px]" weight={isActive ? "fill" : "regular"} />}
            {label}
          </button>
        );
      })}
    </div>
  );
}

/** Selectable card (radio-like). */
export function ChoiceCard({ selected, disabled, onSelect, title, subtitle, aside, leading, className }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "group relative flex w-full items-center gap-3 rounded-2xl border bg-card p-3.5 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected
          ? "border-primary bg-primary/[0.06] ring-1 ring-primary"
          : "border-border hover:border-foreground/20 hover:bg-muted/40",
        disabled && "cursor-not-allowed opacity-50 hover:border-border hover:bg-card",
        className
      )}
    >
      {leading}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{title}</p>
        {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {aside && <div className="shrink-0 text-sm font-semibold tabular-nums">{aside}</div>}
      <span
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
          selected ? "border-primary bg-primary text-primary-foreground" : "border-border"
        )}
        aria-hidden="true"
      >
        {selected && <CheckIcon className="size-3" weight="bold" />}
      </span>
    </button>
  );
}

export function SearchField({ value, onChange, placeholder, id }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-11 w-full rounded-2xl border border-input bg-card pr-10 pl-10 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 md:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="Limpiar búsqueda"
          onClick={() => onChange("")}
          className="absolute right-2 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

export function QuantityStepper({ value, onChange, min = 1, max }) {
  const numeric = Number(value) || 0;
  const canDecrement = numeric > min;
  const canIncrement = max === undefined || numeric < max;
  const buttonClass =
    "flex size-11 items-center justify-center rounded-xl text-lg font-medium transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40";

  return (
    <div className="inline-flex items-center rounded-2xl border border-input bg-card p-0.5">
      <button
        type="button"
        aria-label="Disminuir cantidad"
        className={buttonClass}
        disabled={!canDecrement}
        onClick={() => onChange(String(Math.max(min, numeric - 1)))}
      >
        −
      </button>
      <input
        type="text"
        inputMode="numeric"
        aria-label="Cantidad"
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").replace(/^0+/, ""))}
        className="h-11 w-12 bg-transparent text-center text-base font-semibold tabular-nums outline-none"
      />
      <button
        type="button"
        aria-label="Aumentar cantidad"
        className={buttonClass}
        disabled={!canIncrement}
        onClick={() => onChange(String(numeric + 1))}
      >
        +
      </button>
    </div>
  );
}

function formatDisplayDate(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

export function DateField({ id, label, value, onChange }) {
  const inputRef = useRef(null);

  const openPicker = () => {
    const input = inputRef.current;
    if (!input) return;
    try {
      if (typeof input.showPicker === "function") {
        input.showPicker();
        return;
      }
    } catch {
      // fall through to focus
    }
    input.focus();
    input.click();
  };

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <div className="relative">
        <button
          type="button"
          onClick={openPicker}
          className="flex h-11 w-full items-center gap-2.5 rounded-2xl border border-input bg-card px-3.5 text-left text-base transition-colors hover:bg-muted/40 md:text-sm"
        >
          <CalendarDays className="size-4 text-muted-foreground" />
          {value ? (
            <span className="tabular-nums">{formatDisplayDate(value)}</span>
          ) : (
            <span className="text-muted-foreground">dd/mm/aaaa</span>
          )}
        </button>
        <input
          ref={inputRef}
          id={id}
          type="date"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
          tabIndex={-1}
          aria-label={label}
        />
      </div>
    </div>
  );
}

export function getInitials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}
