import type { ReactNode } from "react";
import { CheckIcon, Search, X, type AppIcon } from "@/next/components/icons";
import { cn } from "@/lib/utils";

/** Titled block inside the sale sheet. */
export function SaleSection({
  step,
  title,
  hint,
  children,
  className,
}: {
  step?: ReactNode;
  title: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-2", className)}>
      <div className="flex items-center gap-2 px-4">
        {step && (
          <span className="flex size-4.5 shrink-0 items-center justify-center rounded-full bg-muted-foreground/80 text-[10px] font-semibold text-background">
            {step}
          </span>
        )}
        <h3 className="text-[13px] font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>
        {hint && <span className="ml-auto text-[13px] text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

/** Pill-style segmented control. options: [{ value, label, icon? }] */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  size = "md",
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: ReactNode; icon?: AppIcon }[];
  ariaLabel?: string;
  size?: "md" | "lg";
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="grid gap-0.5 rounded-xl bg-foreground/6 p-0.5"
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
              "inline-flex items-center justify-center gap-2 rounded-[10px] px-3 font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
              size === "lg" ? "h-11 text-[15px]" : "h-9 text-sm",
              isActive
                ? "bg-card text-foreground shadow-[0_1px_3px_rgb(0_0_0/0.12)] dark:bg-foreground/20"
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

/** Container for ChoiceCard rows: one white rounded group with hairline dividers. */
export const choiceGroupClass = "divide-y divide-border/60 overflow-hidden rounded-2xl bg-card shadow-soft";

/** Selectable row (radio-like) of an iOS grouped list: ✓ on the right when chosen. */
export function ChoiceCard({
  selected,
  disabled,
  onSelect,
  title,
  subtitle,
  aside,
  leading,
  className,
}: {
  selected?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  aside?: ReactNode;
  leading?: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "relative flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors outline-none hover:bg-foreground/3 focus-visible:bg-foreground/5",
        selected && "bg-primary/6",
        disabled && "cursor-not-allowed opacity-45 hover:bg-transparent",
        className
      )}
    >
      {leading}
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-base", selected && "font-medium")}>{title}</p>
        {subtitle && <p className="truncate text-[13px] text-muted-foreground">{subtitle}</p>}
      </div>
      {aside && <div className="shrink-0 text-base tabular-nums text-muted-foreground">{aside}</div>}
      <CheckIcon
        className={cn("size-5 shrink-0 text-primary transition-opacity", selected ? "opacity-100" : "opacity-0")}
        weight="bold"
        aria-hidden="true"
      />
    </button>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  id?: string;
}) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-xl bg-foreground/6 pr-10 pl-10 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="Limpiar búsqueda"
          onClick={() => onChange("")}
          className="absolute right-2 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-full bg-muted-foreground/40 text-background"
        >
          <X className="size-3" weight="bold" />
        </button>
      )}
    </div>
  );
}

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max,
}: {
  value: string | number;
  onChange: (value: string) => void;
  min?: number;
  max?: number;
}) {
  const numeric = Number(value) || 0;
  const canDecrement = numeric > min;
  const canIncrement = max === undefined || numeric < max;
  const buttonClass =
    "flex h-9 w-11 items-center justify-center text-xl font-medium text-primary transition-colors active:bg-foreground/10 disabled:pointer-events-none disabled:text-muted-foreground disabled:opacity-50";

  return (
    <div className="inline-flex items-center overflow-hidden rounded-[10px] bg-foreground/6">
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
        className="h-9 w-12 border-x border-foreground/10 bg-transparent text-center text-base font-semibold tabular-nums outline-none"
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

export function getInitials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}
