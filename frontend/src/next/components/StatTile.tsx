import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { AppIcon } from "@/next/components/icons";
import { isDarkTone, TONE_CLASSES, type Tone } from "@/lib/tones";

const STATUS_CLASSES = {
  positive: { light: "text-emerald-700 dark:text-emerald-400", dark: "text-emerald-300" },
  negative: { light: "text-red-600 dark:text-red-400", dark: "text-red-300" },
};

/**
 * Tonal stat card shared by Inventario, Caja and Reportes.
 * tone: 1–4 (light → dark). status: "positive" | "negative" colors the value.
 */
type StatTileProps = {
  icon?: AppIcon;
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
  status?: "positive" | "negative";
  className?: string;
};

function StatTile({ icon: Icon, label, value, hint, tone = 1, status, className }: StatTileProps) {
  const dark = isDarkTone(tone);
  const statusClass = status && STATUS_CLASSES[status]?.[dark ? "dark" : "light"];

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col justify-between gap-3 rounded-3xl p-4 shadow-soft sm:min-h-32 sm:p-5",
        TONE_CLASSES[tone],
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium leading-snug opacity-80 sm:text-sm">{label}</p>
        {Icon && <Icon className="size-4 shrink-0 opacity-60 sm:size-5" />}
      </div>
      <div className="min-w-0">
        <p
          className={cn(
            "truncate text-xl font-semibold tracking-tight tabular-nums sm:text-2xl",
            statusClass
          )}
        >
          {value}
        </p>
        {hint && <p className="mt-0.5 truncate text-xs opacity-65">{hint}</p>}
      </div>
    </div>
  );
}

export default StatTile;
