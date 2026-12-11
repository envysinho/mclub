import { useState, type ReactNode } from "react";
import type { MovementResponse, MovementType } from "@/types/api";
import { ChevronRight, Package, RefreshCw, ShoppingCart, Trash2, CreditCard, type AppIcon } from "@/next/components/icons";
import { FormSection, groupRowClass, SheetIntro } from "@/next/components/ios-form";
import { Sheet, SheetContent } from "@/next/components/ui/sheet";
import {
  formatCurrency,
  formatPaymentMethod,
  MOVEMENT_TYPE_LABELS,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

// iOS system color classes, written literally so Tailwind generates them.
export type TintName = "blue" | "green" | "orange" | "purple" | "indigo" | "red" | "teal" | "pink";

export const TINTS: Record<TintName, { text: string; soft: string; stroke: string }> = {
  blue: { text: "text-ios-blue", soft: "bg-ios-blue/12 text-ios-blue", stroke: "stroke-ios-blue" },
  green: { text: "text-ios-green", soft: "bg-ios-green/14 text-ios-green", stroke: "stroke-ios-green" },
  orange: { text: "text-ios-orange", soft: "bg-ios-orange/14 text-ios-orange", stroke: "stroke-ios-orange" },
  // "purple" is the app accent: it follows the color chosen in Perfil.
  purple: { text: "text-primary", soft: "bg-primary/12 text-primary", stroke: "stroke-primary" },
  indigo: { text: "text-ios-indigo", soft: "bg-ios-indigo/12 text-ios-indigo", stroke: "stroke-ios-indigo" },
  red: { text: "text-ios-red", soft: "bg-ios-red/12 text-ios-red", stroke: "stroke-ios-red" },
  teal: { text: "text-ios-teal", soft: "bg-ios-teal/14 text-ios-teal", stroke: "stroke-ios-teal" },
  pink: { text: "text-ios-pink", soft: "bg-ios-pink/12 text-ios-pink", stroke: "stroke-ios-pink" },
};

// One meaning per color across the app (purple is the app accent): clients blue,
// memberships orange, renewals green, products pink.
export const MOVEMENT_STYLES: Record<MovementType, { icon: AppIcon; tint: TintName }> = {
  MEMBERSHIP_SALE: { icon: CreditCard, tint: "orange" },
  MEMBERSHIP_RENEWAL: { icon: RefreshCw, tint: "green" },
  PRODUCT_SALE: { icon: Package, tint: "pink" },
};

const movementTimeFormatter = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false });
const movementDayFormatter = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short" });

const limaDayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" });

/** True when the movement was registered today (Lima): the business day is still open. */
export function isFromToday(movement: MovementResponse) {
  if (!movement.createdAt) return false;
  const date = new Date(movement.createdAt);
  if (Number.isNaN(date.getTime())) return false;
  return limaDayFormatter.format(date) === limaDayFormatter.format(new Date());
}

const detailDateFormatter = new Intl.DateTimeFormat("es-PE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function DetailRow({ label, children }: { label: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
      <span className="shrink-0 text-base">{label}</span>
      <span className="min-w-0 text-right text-base break-words text-muted-foreground">{children}</span>
    </div>
  );
}

/**
 * One movement as a tappable row. Tapping opens its detail in a glass sheet, where (only for
 * today's movements) it can be deleted — so you see exactly what you are about to delete.
 * `compact` (Inicio) shows only the description, the client when there is one, and the time.
 */
type MovementRowProps = {
  movement: MovementResponse;
  canDeleteMovements?: boolean;
  canViewAudit?: boolean;
  onDelete: (movement: MovementResponse) => void;
  compact?: boolean;
};

export function MovementRow({ movement, canDeleteMovements, canViewAudit, onDelete, compact = false }: MovementRowProps) {
  const [open, setOpen] = useState(false);
  const date = movement.createdAt ? new Date(movement.createdAt) : null;
  const isValidDate = date && !Number.isNaN(date.getTime());
  const style: { icon: AppIcon; tint: TintName } =
    (movement.type && MOVEMENT_STYLES[movement.type]) || { icon: ShoppingCart, tint: "blue" };
  const typeLabel = (movement.type && MOVEMENT_TYPE_LABELS[movement.type]) || movement.type;
  const Icon = style.icon;
  const when = isValidDate
    ? `${movementDayFormatter.format(date).replace(".", "")} · ${movementTimeFormatter.format(date)}`
    : null;
  const meta = compact
    ? [movement.clientName, isValidDate ? movementTimeFormatter.format(date) : null].filter(Boolean)
    : [movement.clientName ?? "Sin cliente", when, formatPaymentMethod(movement)].filter(Boolean);
  const canDelete = canDeleteMovements && isFromToday(movement);

  return (
    <li className="group/row">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-4"
      >
        <span
          className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", TINTS[style.tint].soft)}
          aria-label={typeLabel ?? undefined}
        >
          <Icon className="size-5" weight="fill" />
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-2.5 border-b border-border/70 py-2.5 group-last/row:border-0 sm:gap-3 sm:py-3">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{movement.description}</span>
            {meta.length > 0 && <span className="block truncate text-sm text-muted-foreground">{meta.join(" · ")}</span>}
          </span>
          <strong className="shrink-0 text-sm font-semibold tabular-nums sm:text-base">
            {formatCurrency(movement.amount)}
          </strong>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" weight="bold" />
        </span>
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent presentation="card">
          <SheetIntro
            icon={Icon}
            tintClass={TINTS[style.tint].soft}
            title={movement.description}
            description={typeLabel ?? undefined}
          >
            <p className="text-3xl font-bold tracking-tight tabular-nums">{formatCurrency(movement.amount)}</p>
          </SheetIntro>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
            <FormSection
              footer={
                canDeleteMovements && !canDelete
                  ? "Solo se pueden borrar los movimientos de hoy."
                  : canDelete
                    ? "Borrarlo quita la venta de la caja y de los reportes. El cliente y el producto no se borran."
                    : null
              }
            >
              <DetailRow label="Cliente">{movement.clientName ?? "Sin cliente"}</DetailRow>
              <DetailRow label="Fecha">
                <span className="first-letter:uppercase">{isValidDate ? detailDateFormatter.format(date) : "—"}</span>
              </DetailRow>
              <DetailRow label="Pago">{formatPaymentMethod(movement)}</DetailRow>
              {Number(movement.quantity) > 0 && <DetailRow label="Cantidad">{movement.quantity}</DetailRow>}
              {canViewAudit && <DetailRow label="Registrado por">{movement.createdByName ?? "—"}</DetailRow>}
            </FormSection>

            {canDelete && (
              <div className="overflow-hidden rounded-2xl bg-card shadow-soft">
                <button
                  type="button"
                  className={cn(groupRowClass, "justify-center text-destructive")}
                  onClick={() => {
                    setOpen(false);
                    onDelete(movement);
                  }}
                >
                  <Trash2 className="size-5" />
                  Eliminar movimiento
                </button>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </li>
  );
}
