import { useCallback, useEffect, useState } from "react";
import { Banknote, Smartphone } from "@/next/components/icons";
import FilterTabs from "@/next/components/FilterTabs";
import DayNavigator, { todayInLima } from "@/next/components/DayNavigator";
import DeleteConfirmationDialog from "@/next/components/DeleteConfirmationDialog";
import { MovementRow } from "@/next/components/movements";
import { Skeleton } from "@/next/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { deleteMovement, getDailyReport, listMovements } from "@/lib/api";
import { formatCurrency } from "@/lib/constants";
import type { DailyReportResponse, MovementResponse } from "@/types/api";

type TypeFilter = "all" | "memberships" | "products";

const TYPE_FILTERS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "memberships", label: "Membresías" },
  { value: "products", label: "Productos" },
];

function matchesType(movement: MovementResponse, filter: TypeFilter): boolean {
  if (filter === "memberships") return movement.type !== "PRODUCT_SALE";
  if (filter === "products") return movement.type === "PRODUCT_SALE";
  return true;
}

/**
 * All movements, one day at a time (SUDO/ADMIN, from the daily report), with the day's
 * totals by payment method. USER only sees their own latest movements.
 */
function Movements() {
  const { logout, user } = useAuth();
  const canBrowseDays = user?.role === "SUDO" || user?.role === "ADMIN";
  const canDelete = canBrowseDays;
  const canViewAudit = canBrowseDays;

  const [day, setDay] = useState(todayInLima);
  const [report, setReport] = useState<DailyReportResponse | null>(null);
  const [movements, setMovements] = useState<MovementResponse[]>([]);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MovementResponse | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (canBrowseDays) {
        const data = await getDailyReport(day, logout);
        setReport(data);
        setMovements(data.movements ?? []);
      } else {
        setReport(null);
        setMovements(await listMovements(50, logout));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar movimientos");
      setMovements([]);
    } finally {
      setIsLoading(false);
    }
  }, [canBrowseDays, day, logout]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      await deleteMovement(deleteTarget.id, logout);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Error al eliminar movimiento");
    } finally {
      setIsDeleting(false);
    }
  };

  const visible = movements.filter((movement) => matchesType(movement, typeFilter));

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <DeleteConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Eliminar movimiento"
        description={`Esta acción eliminará "${deleteTarget?.description ?? "este movimiento"}".`}
        error={deleteError}
        isSubmitting={isDeleting}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={handleDelete}
      />

      {canBrowseDays ? (
        <>
          <DayNavigator day={day} onChange={setDay} />

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
            {[
              { label: "Total", value: report?.totalRevenue, icon: null },
              { label: "Efectivo", value: report?.cashRevenue, icon: Banknote },
              { label: "Yape", value: report?.yapeRevenue, icon: Smartphone },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className={cn("min-w-0 rounded-2xl bg-card px-4 py-3 shadow-soft sm:rounded-3xl sm:p-5", label === "Total" && "max-sm:col-span-2")}>
                <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                  {Icon && <Icon className="size-4" />}
                  {label}
                </p>
                {isLoading ? (
                  <Skeleton className="mt-2 h-7 w-24 rounded-lg" />
                ) : (
                  <p className="mt-0.5 truncate text-lg font-bold tracking-tight tabular-nums sm:mt-1 sm:text-2xl">
                    {formatCurrency(value ?? 0)}
                  </p>
                )}
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Tus últimos movimientos registrados.</p>
      )}

      <section aria-label="Lista de movimientos" className="space-y-2">
        <div className="flex items-center justify-between gap-3 px-1">
          <FilterTabs ariaLabel="Tipo" options={TYPE_FILTERS} value={typeFilter} onChange={setTypeFilter} />
          {!isLoading && (
            <span className="text-sm text-muted-foreground tabular-nums">
              {visible.length} {visible.length === 1 ? "movimiento" : "movimientos"}
            </span>
          )}
        </div>

        <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
          {isLoading ? (
            <div className="space-y-3 py-2">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : error ? (
            <p className="py-4 text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : visible.length ? (
            <ul>
              {visible.map((movement) => (
                <MovementRow
                  key={movement.id}
                  movement={movement}
                  canDeleteMovements={canDelete}
                  canViewAudit={canViewAudit}
                  onDelete={(target) => {
                    setDeleteTarget(target);
                    setDeleteError(null);
                  }}
                />
              ))}
            </ul>
          ) : (
            <p className="py-4 text-sm text-muted-foreground">No hay movimientos para mostrar.</p>
          )}
        </div>
      </section>
    </div>
  );
}

export default Movements;
