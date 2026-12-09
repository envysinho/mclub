import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** iOS segmented control used to filter lists (Movimientos, Clientes…). */
type FilterTabsProps<T extends string> = {
  ariaLabel: string;
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
};

function FilterTabs<T extends string>({ ariaLabel, options, value, onChange, className }: FilterTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn("flex max-w-full rounded-full bg-foreground/6 p-0.5 max-sm:min-w-0 max-sm:flex-1 sm:inline-flex", className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "h-8 min-w-0 flex-1 truncate rounded-full px-2 text-[13px] font-medium whitespace-nowrap transition-colors sm:flex-none sm:shrink-0 sm:px-3.5 sm:text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
            value === option.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export default FilterTabs;
