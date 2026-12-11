import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import type { InventoryProductSummaryResponse, InventoryResponse, PaymentMethod, StockMovementType } from "@/types/api";
import {
  AlertTriangle,
  Boxes,
  ChevronRight,
  Package,
  PackagePlus,
  ShoppingCart,
  SlidersHorizontal,
  type AppIcon,
} from "@/next/components/icons";
import FilterTabs from "@/next/components/FilterTabs";
import MonthNavigator, { monthTitle } from "@/next/components/MonthNavigator";
import {
  fieldInputClass,
  FormRow,
  FormSection,
  FormSelect,
  IosSwitch,
  SheetIntro,
  SheetSubmit,
} from "@/next/components/ios-form";
import { Button } from "@/next/components/ui/button";
import { Sheet, SheetContent } from "@/next/components/ui/sheet";
import { Skeleton } from "@/next/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { createStockMovement, getInventory } from "@/lib/api";
import { formatCurrency, PAYMENT_METHOD_LABELS } from "@/lib/constants";
import { formatMonthValue } from "@/lib/months";
import { cn } from "@/lib/utils";
import { blockNonDecimalKey, blockNonIntegerKey, sanitizeDecimalInput } from "@/lib/inputs";

type MovementForm = {
  productId: string;
  type: StockMovementType;
  quantity: string;
  counted: string;
  purchaseAmount: string;
  paymentMethod: PaymentMethod;
  yapeAmount: string;
  cashAmount: string;
  paidFromCashRegister: boolean;
  note: string;
};

type ProductFilter = "all" | "mismatch";
type HistoryFilter = "all" | StockMovementType;

const EMPTY_MOVEMENT: MovementForm = {
  productId: "",
  type: "PURCHASE",
  quantity: "",
  counted: "",
  purchaseAmount: "",
  paymentMethod: "EFECTIVO",
  yapeAmount: "",
  cashAmount: "",
  paidFromCashRegister: true,
  note: "",
};

const PAGE_SIZE = 15;
const ADJUSTMENT_REASONS = ["Merma", "Vencido", "Pérdida", "Error de conteo", "Regalo"];

const PRODUCT_FILTERS: { value: ProductFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "mismatch", label: "No cuadran" },
];

const HISTORY_FILTERS: { value: HistoryFilter; label: string }[] = [
  { value: "all", label: "Todo" },
  { value: "PURCHASE", label: "Compras" },
  { value: "SALE", label: "Ventas" },
  { value: "ADJUSTMENT", label: "Correcciones" },
];

// One meaning per color: purchases green, sales pink (products), corrections blue.
const MOVEMENT_KINDS: Record<StockMovementType, { label: string; icon: AppIcon; tint: string }> = {
  PURCHASE: { label: "Compra", icon: PackagePlus, tint: "bg-ios-green/14 text-ios-green" },
  SALE: { label: "Venta", icon: ShoppingCart, tint: "bg-ios-pink/12 text-ios-pink" },
  ADJUSTMENT: { label: "Corrección", icon: SlidersHorizontal, tint: "bg-ios-blue/12 text-ios-blue" },
};

const historyDateFormatter = new Intl.DateTimeFormat("es-PE", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function signed(value: number | string | null | undefined) {
  const number = Number(value ?? 0);
  if (number > 0) return `+${number}`;
  if (number < 0) return `−${Math.abs(number)}`;
  return "0";
}

function units(value: number | string | null | undefined) {
  const number = Math.abs(Number(value ?? 0));
  return `${number} ${number === 1 ? "unidad" : "unidades"}`;
}

/** Compares what the system expects with what is registered. */
function stockStatus(product: InventoryProductSummaryResponse) {
  const difference = Number(product.currentStock) - Number(product.expectedStock);
  if (difference === 0) return { matches: true, label: "Cuadra", className: "text-ios-green" };
  if (difference < 0) return { matches: false, label: `Faltan ${Math.abs(difference)}`, className: "text-ios-red" };
  return { matches: false, label: `Sobran ${difference}`, className: "text-ios-orange" };
}

function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-1">
      <h2 className="text-lg font-semibold tracking-tight">{children}</h2>
      {aside}
    </div>
  );
}

function ShowMoreButton({ hidden, onClick }: { hidden: number; onClick: () => void }) {
  if (hidden <= 0) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-12 w-full rounded-2xl bg-card text-base font-medium text-primary shadow-soft transition-transform outline-none active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-ring"
    >
      Ver más ({hidden})
    </button>
  );
}

/** A line of the product's monthly count: label on the left, amount on the right. */
function CountRow({
  label,
  hint,
  value,
  strong,
  valueClass,
}: {
  label: ReactNode;
  hint?: ReactNode;
  value: ReactNode;
  strong?: boolean;
  valueClass?: string;
}) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
      <span className="min-w-0">
        <span className={cn("block text-base", strong && "font-semibold")}>{label}</span>
        {hint && <span className="block text-[13px] text-muted-foreground">{hint}</span>}
      </span>
      <span className={cn("shrink-0 text-base tabular-nums", strong ? "font-semibold" : "text-muted-foreground", valueClass)}>
        {value}
      </span>
    </div>
  );
}

function Inventory() {
  const { logout, user } = useAuth();
  const canManageInventory = user?.role === "SUDO" || user?.role === "ADMIN";

  const [month, setMonth] = useState(() => formatMonthValue(new Date()));
  const [inventory, setInventory] = useState<InventoryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [productFilter, setProductFilter] = useState<ProductFilter>("all");
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
  const [visibleProducts, setVisibleProducts] = useState(PAGE_SIZE);
  const [visibleHistory, setVisibleHistory] = useState(PAGE_SIZE);
  const [detailProductId, setDetailProductId] = useState<number | null>(null);
  const [showMovementForm, setShowMovementForm] = useState(false);
  const [movementForm, setMovementForm] = useState<MovementForm>(EMPTY_MOVEMENT);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleUnauthorized = useCallback(() => {
    logout();
  }, [logout]);

  const loadInventory = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      const response = await getInventory(month, handleUnauthorized);
      setInventory(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar inventario");
    } finally {
      setIsLoading(false);
    }
  }, [handleUnauthorized, month]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  useEffect(() => {
    setVisibleProducts(PAGE_SIZE);
    setVisibleHistory(PAGE_SIZE);
  }, [month, productFilter, historyFilter]);

  const products = inventory?.products ?? [];
  const movements = inventory?.movements ?? [];

  const totals = useMemo(
    () =>
      products.reduce(
        (acc, product) => ({
          entries: acc.entries + Number(product.entries ?? 0),
          spent: acc.spent + Number(product.stockPurchaseExpenseAmount ?? 0),
          sales: acc.sales + Number(product.sales ?? 0),
          adjustments: acc.adjustments + Number(product.adjustments ?? 0),
          stock: acc.stock + Number(product.currentStock ?? 0),
        }),
        { entries: 0, spent: 0, sales: 0, adjustments: 0, stock: 0 }
      ),
    [products]
  );

  const mismatchCount = products.filter((product) => !stockStatus(product).matches).length;
  const filteredProducts =
    productFilter === "mismatch" ? products.filter((product) => !stockStatus(product).matches) : products;
  const filteredHistory =
    historyFilter === "all" ? movements : movements.filter((movement) => movement.type === historyFilter);

  const detailProduct = products.find((product) => product.productId === detailProductId) ?? null;
  const formProduct = products.find((product) => String(product.productId) === movementForm.productId) ?? null;
  const adjustmentDelta =
    movementForm.type === "ADJUSTMENT" && formProduct && movementForm.counted !== ""
      ? Number(movementForm.counted) - Number(formProduct.currentStock)
      : 0;

  const openMovementForm = (type: StockMovementType, productId: number | string = "") => {
    setMovementForm({ ...EMPTY_MOVEMENT, type, productId: productId ? String(productId) : "" });
    setFormError(null);
    setDetailProductId(null);
    setShowMovementForm(true);
  };

  const resetMovementForm = () => {
    setMovementForm(EMPTY_MOVEMENT);
    setShowMovementForm(false);
    setFormError(null);
  };

  const setPurchaseYape = (value: string) => {
    const total = Math.round(Number(movementForm.purchaseAmount || 0) * 100);
    const remaining = Math.max(0, total - Math.round(Number(value || 0) * 100)) / 100;
    setMovementForm({ ...movementForm, yapeAmount: value, cashAmount: value === "" ? "" : remaining.toFixed(2) });
  };

  const handleMovementSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setIsSubmitting(true);

    try {
      const isPurchase = movementForm.type === "PURCHASE";
      if (!formProduct) {
        throw new Error("Elige el producto");
      }
      if (isPurchase && !(Number(movementForm.quantity) > 0)) {
        throw new Error("Indica cuántas unidades llegaron");
      }
      if (isPurchase && Number(movementForm.purchaseAmount || 0) <= 0) {
        throw new Error("Ingresa cuánto pagaste por la compra");
      }
      if (!isPurchase && movementForm.counted === "") {
        throw new Error("Indica cuántas unidades hay realmente");
      }
      if (!isPurchase && adjustmentDelta === 0) {
        throw new Error("El conteo coincide con el stock: no hay nada que corregir");
      }

      await createStockMovement(
        {
          productId: Number(movementForm.productId),
          type: movementForm.type,
          quantity: isPurchase ? Number(movementForm.quantity) : adjustmentDelta,
          purchaseAmount: isPurchase ? Number(movementForm.purchaseAmount) : null,
          paymentMethod: isPurchase ? movementForm.paymentMethod : null,
          yapeAmount: isPurchase && movementForm.paymentMethod === "MIXTO" ? Number(movementForm.yapeAmount || 0) : null,
          cashAmount: isPurchase && movementForm.paymentMethod === "MIXTO" ? Number(movementForm.cashAmount || 0) : null,
          paidFromCashRegister: isPurchase ? movementForm.paidFromCashRegister : false,
          note: movementForm.note.trim() || null,
        },
        handleUnauthorized
      );
      resetMovementForm();
      await loadInventory();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Error al guardar movimiento");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isPurchaseForm = movementForm.type === "PURCHASE";

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <MonthNavigator month={month} onChange={setMonth} />

      {error && (
        <p className="px-1 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      {/* Month summary in plain words */}
      <section aria-label="Resumen del mes" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[
          {
            label: "Compraste",
            icon: PackagePlus,
            value: units(totals.entries),
            hint: `Gastaste ${formatCurrency(totals.spent)}`,
          },
          { label: "Vendiste", icon: ShoppingCart, value: units(totals.sales), hint: "Ventas de productos" },
          {
            label: "Correcciones",
            icon: SlidersHorizontal,
            value: signed(totals.adjustments),
            hint: "Unidades sumadas o quitadas",
          },
          { label: "Quedan", icon: Boxes, value: units(totals.stock), hint: "Entre todos los productos" },
        ].map(({ label, icon: Icon, value, hint }) => (
          <div key={label} className="min-w-0 rounded-2xl bg-card p-3.5 shadow-soft sm:rounded-3xl sm:p-5">
            <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
              <Icon className="size-4" />
              {label}
            </p>
            {isLoading ? (
              <Skeleton className="mt-2 h-7 w-24 rounded-lg" />
            ) : (
              <p className="mt-1 text-lg leading-tight font-bold tracking-tight tabular-nums break-words sm:text-2xl">{value}</p>
            )}
            <p className="mt-0.5 line-clamp-2 text-[13px] text-muted-foreground">{hint}</p>
          </div>
        ))}
      </section>

      {/* What you can do */}
      {canManageInventory && (
        <section aria-label="Acciones de inventario" className="grid gap-3 sm:grid-cols-2">
          {([
            {
              type: "PURCHASE",
              icon: PackagePlus,
              tint: "bg-ios-green/14 text-ios-green",
              title: "Registrar compra",
              text: "Llegó mercadería: suma unidades y anota el gasto",
            },
            {
              type: "ADJUSTMENT",
              icon: SlidersHorizontal,
              tint: "bg-ios-blue/12 text-ios-blue",
              title: "Corregir stock",
              text: "Contaste y no coincide: merma, pérdida o error",
            },
          ] as { type: StockMovementType; icon: AppIcon; tint: string; title: string; text: string }[]).map(({ type, icon: Icon, tint, title, text }) => (
            <button
              key={type}
              type="button"
              onClick={() => openMovementForm(type)}
              className="flex items-center gap-4 rounded-3xl bg-card p-4 text-left shadow-soft transition-transform outline-none active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring sm:p-5"
            >
              <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-full", tint)}>
                <Icon className="size-6" weight="fill" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">{title}</span>
                <span className="block text-sm text-muted-foreground">{text}</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground/60" weight="bold" />
            </button>
          ))}
        </section>
      )}

      {/* Products */}
      <section aria-label="Stock por producto" className="space-y-2">
        <SectionTitle>Stock por producto</SectionTitle>

        {!isLoading && mismatchCount > 0 && productFilter === "all" && (
          <button
            type="button"
            onClick={() => setProductFilter("mismatch")}
            className="flex w-full items-center gap-3 rounded-2xl bg-ios-orange/14 px-4 py-3 text-left text-ios-orange outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <AlertTriangle className="size-5 shrink-0" weight="fill" />
            <span className="min-w-0 flex-1 text-sm">
              <strong className="font-semibold">
                {mismatchCount} {mismatchCount === 1 ? "producto no cuadra" : "productos no cuadran"}.
              </strong>{" "}
              Lo registrado no coincide con las compras y ventas del mes.
            </span>
            <ChevronRight className="size-4 shrink-0" weight="bold" />
          </button>
        )}

        <div className="flex items-center justify-between gap-3 px-1">
          <FilterTabs
            ariaLabel="Filtrar productos"
            options={PRODUCT_FILTERS}
            value={productFilter}
            onChange={setProductFilter}
          />
          {!isLoading && (
            <span className="text-sm text-muted-foreground tabular-nums">
              {filteredProducts.length} {filteredProducts.length === 1 ? "producto" : "productos"}
            </span>
          )}
        </div>

        <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
          {isLoading ? (
            <div className="space-y-3 py-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : filteredProducts.length ? (
            <ul>
              {filteredProducts.slice(0, visibleProducts).map((product) => {
                const status = stockStatus(product);
                return (
                  <li key={product.productId} className="group/row">
                    <button
                      type="button"
                      onClick={() => setDetailProductId(product.productId)}
                      className="flex w-full items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-4"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ios-pink/12 text-ios-pink">
                        <Package className="size-5" weight="fill" />
                      </span>
                      <span className="flex min-w-0 flex-1 items-center gap-3 border-b border-border/70 py-3 group-last/row:border-0">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{product.productName}</span>
                          <span className={cn("block truncate text-sm", status.className)}>
                            {status.matches ? "✓ Cuadra" : status.label}
                            <span className="text-muted-foreground">
                              {" "}
                              · {signed(product.entries)} compras · −{product.sales} ventas
                            </span>
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-lg font-semibold tabular-nums">{product.currentStock}</span>
                          <span className="block text-[11px] text-muted-foreground">quedan</span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" weight="bold" />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-4 text-sm text-muted-foreground">
              {productFilter === "mismatch" ? "Todos los productos cuadran. 👌" : "No hay productos registrados."}
            </p>
          )}
        </div>
        <ShowMoreButton
          hidden={filteredProducts.length - visibleProducts}
          onClick={() => setVisibleProducts((count) => count + PAGE_SIZE)}
        />
      </section>

      {/* History */}
      <section aria-label="Historial del mes" className="space-y-2">
        <SectionTitle>Historial del mes</SectionTitle>
        <div className="flex items-center justify-between gap-3 px-1">
          <FilterTabs
            ariaLabel="Filtrar historial"
            options={HISTORY_FILTERS}
            value={historyFilter}
            onChange={setHistoryFilter}
          />
        </div>
        <div className="rounded-3xl bg-card px-4 py-2 shadow-soft sm:px-5">
          {isLoading ? (
            <div className="space-y-3 py-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : filteredHistory.length ? (
            <ul>
              {filteredHistory.slice(0, visibleHistory).map((movement) => {
                const kind = (movement.type && MOVEMENT_KINDS[movement.type]) || MOVEMENT_KINDS.ADJUSTMENT;
                const Icon = kind.icon;
                const date = movement.createdAt ? new Date(movement.createdAt) : null;
                const meta = [
                  kind.label,
                  date && !Number.isNaN(date.getTime()) ? historyDateFormatter.format(date).replace(".", "") : null,
                  movement.expenseAmount != null
                    ? `${formatCurrency(movement.expenseAmount)} ${
                        (movement.expensePaymentMethod && PAYMENT_METHOD_LABELS[movement.expensePaymentMethod]) || movement.expensePaymentMethod || ""
                      }${movement.expensePaidFromCashRegister ? " · de caja" : ""}`
                    : null,
                  movement.note,
                ].filter(Boolean);
                const isNegative = movement.quantityDelta < 0;
                return (
                  <li key={movement.id} className="group/row flex items-center gap-3 sm:gap-4">
                    <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", kind.tint)}>
                      <Icon className="size-5" weight="fill" />
                    </span>
                    <div className="flex min-w-0 flex-1 items-center gap-3 border-b border-border/70 py-3 group-last/row:border-0">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{movement.productName}</p>
                        <p className="truncate text-sm text-muted-foreground">{meta.join(" · ")}</p>
                      </div>
                      <strong
                        className={cn(
                          "shrink-0 text-base font-semibold tabular-nums",
                          isNegative ? "text-muted-foreground" : "text-ios-green"
                        )}
                      >
                        {signed(movement.quantityDelta)}
                      </strong>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-4 text-sm text-muted-foreground">No hay movimientos de stock en este mes.</p>
          )}
        </div>
        <ShowMoreButton
          hidden={filteredHistory.length - visibleHistory}
          onClick={() => setVisibleHistory((count) => count + PAGE_SIZE)}
        />
      </section>

      {/* Product card: the month's count, step by step */}
      <Sheet
        open={Boolean(detailProduct)}
        onOpenChange={(open) => {
          if (!open) setDetailProductId(null);
        }}
      >
        <SheetContent presentation="card">
          {detailProduct && (
            <>
              <SheetIntro
                icon={Package}
                tintClass="bg-ios-pink/12 text-ios-pink"
                title={detailProduct.productName}
                description={`${monthTitle(month)} · quedan ${units(detailProduct.currentStock)}`}
              />
              <div className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
                <FormSection
                  title="La cuenta del mes"
                  footer={
                    stockStatus(detailProduct).matches
                      ? "Lo registrado coincide con lo que debería haber. Todo en orden."
                      : "No coincide: puede ser una venta sin registrar, merma o un error de conteo. Cuenta las unidades y usa Corregir stock."
                  }
                >
                  <CountRow label="Al empezar el mes" value={detailProduct.openingStock} />
                  <CountRow
                    label="Compras"
                    hint={
                      Number(detailProduct.stockPurchaseExpenseAmount) > 0
                        ? `Gastaste ${formatCurrency(detailProduct.stockPurchaseExpenseAmount)}`
                        : undefined
                    }
                    value={signed(detailProduct.entries)}
                    valueClass={Number(detailProduct.entries) > 0 ? "text-ios-green" : undefined}
                  />
                  <CountRow label="Ventas" value={`−${detailProduct.sales}`} />
                  <CountRow label="Correcciones" value={signed(detailProduct.adjustments)} />
                  <CountRow label="Debería haber" value={detailProduct.expectedStock} strong />
                  <CountRow
                    label="Registrado"
                    value={detailProduct.currentStock}
                    strong
                    valueClass={stockStatus(detailProduct).className}
                  />
                  <div className="flex min-h-12 items-center justify-between gap-3 px-4">
                    <span className="text-base">Resultado</span>
                    <span className={cn("text-base font-semibold", stockStatus(detailProduct).className)}>
                      {stockStatus(detailProduct).matches ? "✓ Cuadra" : stockStatus(detailProduct).label}
                    </span>
                  </div>
                </FormSection>

                {canManageInventory && (
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-12 rounded-2xl bg-card text-base text-primary shadow-soft"
                      onClick={() => openMovementForm("PURCHASE", detailProduct.productId ?? "")}
                    >
                      <PackagePlus className="size-5" />
                      Compra
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-12 rounded-2xl bg-card text-base text-primary shadow-soft"
                      onClick={() => openMovementForm("ADJUSTMENT", detailProduct.productId ?? "")}
                    >
                      <SlidersHorizontal className="size-5" />
                      Corregir
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Purchase / correction form */}
      {canManageInventory && (
        <Sheet
          open={showMovementForm}
          onOpenChange={(open) => {
            if (!open) resetMovementForm();
          }}
        >
          <SheetContent presentation="card">
            <SheetIntro
              icon={isPurchaseForm ? PackagePlus : SlidersHorizontal}
              tintClass={isPurchaseForm ? "bg-ios-green/14 text-ios-green" : "bg-ios-blue/12 text-ios-blue"}
              title={isPurchaseForm ? "Registrar compra" : "Corregir stock"}
              description={
                isPurchaseForm
                  ? "Suma las unidades que llegaron y anota lo que pagaste."
                  : "Cuenta cuántas unidades hay de verdad; el ajuste se calcula solo."
              }
            />
            <form onSubmit={handleMovementSubmit} className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
              <FormSection>
                <FormRow label="Producto" htmlFor="inventoryProduct">
                  <FormSelect
                    id="inventoryProduct"
                    value={movementForm.productId}
                    onChange={(event) => setMovementForm({ ...movementForm, productId: event.target.value })}
                    required
                  >
                    <option value="">Elegir</option>
                    {products.map((product) => (
                      <option key={product.productId} value={String(product.productId)}>
                        {product.productName}
                      </option>
                    ))}
                  </FormSelect>
                </FormRow>
                {formProduct && (
                  <div className="flex min-h-12 items-center justify-between gap-3 px-4">
                    <span className="text-base">Stock registrado</span>
                    <span className="text-base text-muted-foreground tabular-nums">{units(formProduct.currentStock)}</span>
                  </div>
                )}
              </FormSection>

              {isPurchaseForm ? (
                <>
                  <FormSection title="La compra">
                    <FormRow label="Unidades que llegaron" htmlFor="inventoryQuantity">
                      <input
                        id="inventoryQuantity"
                        type="text"
                        inputMode="numeric"
                        onKeyDown={blockNonIntegerKey}
                        placeholder="0"
                        className={cn(fieldInputClass, "tabular-nums")}
                        value={movementForm.quantity}
                        onChange={(event) =>
                          setMovementForm({ ...movementForm, quantity: event.target.value.replace(/\D/g, "") })
                        }
                        required
                      />
                    </FormRow>
                    <FormRow label="Pagaste en total" htmlFor="purchaseAmount">
                      <span className="text-base text-muted-foreground">S/</span>
                      <input
                        id="purchaseAmount"
                        type="text"
                        inputMode="decimal"
                        onKeyDown={blockNonDecimalKey}
                        placeholder="0.00"
                        className={cn(fieldInputClass, "tabular-nums")}
                        value={movementForm.purchaseAmount}
                        onChange={(event) =>
                          setMovementForm({
                            ...movementForm,
                            purchaseAmount: sanitizeDecimalInput(event.target.value),
                            yapeAmount: "",
                            cashAmount: "",
                          })
                        }
                        required
                      />
                    </FormRow>
                    <FormRow label="Pagaste con" htmlFor="purchasePaymentMethod">
                      <FormSelect
                        id="purchasePaymentMethod"
                        value={movementForm.paymentMethod}
                        onChange={(event) =>
                          setMovementForm({
                            ...movementForm,
                            paymentMethod: event.target.value as PaymentMethod,
                            yapeAmount: "",
                            cashAmount: "",
                          })
                        }
                      >
                        <option value="EFECTIVO">Efectivo</option>
                        <option value="YAPE">Yape</option>
                        <option value="MIXTO">Yape + efectivo</option>
                      </FormSelect>
                    </FormRow>
                    {movementForm.paymentMethod === "MIXTO" && (
                      <>
                        <FormRow label="Por Yape" htmlFor="purchaseYapeAmount">
                          <span className="text-base text-muted-foreground">S/</span>
                          <input
                            id="purchaseYapeAmount"
                            type="text"
                            inputMode="decimal"
                            onKeyDown={blockNonDecimalKey}
                            placeholder="0.00"
                            className={cn(fieldInputClass, "tabular-nums")}
                            value={movementForm.yapeAmount}
                            onChange={(event) => setPurchaseYape(sanitizeDecimalInput(event.target.value))}
                          />
                        </FormRow>
                        <div className="flex min-h-12 items-center justify-between gap-3 px-4">
                          <span className="text-base">En efectivo</span>
                          <span className="text-base text-muted-foreground tabular-nums">
                            {formatCurrency(movementForm.cashAmount || 0)}
                          </span>
                        </div>
                      </>
                    )}
                  </FormSection>

                  <FormSection footer="Actívalo si el dinero salió de la caja de hoy: se descuenta del cierre esperado.">
                    <div className="flex min-h-12 items-center gap-3 px-4">
                      <span className="flex-1 text-base">Sale de la caja</span>
                      <IosSwitch
                        label="Sale de la caja"
                        checked={movementForm.paidFromCashRegister}
                        onChange={(checked) => setMovementForm({ ...movementForm, paidFromCashRegister: checked })}
                      />
                    </div>
                  </FormSection>
                </>
              ) : (
                <FormSection
                  title="Conteo"
                  footer={
                    formProduct && movementForm.counted !== ""
                      ? adjustmentDelta === 0
                        ? "Coincide con el stock registrado: no hay nada que corregir."
                        : `Se ${adjustmentDelta > 0 ? "sumarán" : "quitarán"} ${units(adjustmentDelta)}: de ${formProduct.currentStock} pasará a ${movementForm.counted}.`
                      : "Escribe cuántas unidades contaste en el estante."
                  }
                >
                  <FormRow label="Hay realmente" htmlFor="inventoryCounted">
                    <input
                      id="inventoryCounted"
                      type="text"
                      inputMode="numeric"
                      onKeyDown={blockNonIntegerKey}
                      placeholder="0"
                      className={cn(fieldInputClass, "tabular-nums")}
                      value={movementForm.counted}
                      onChange={(event) =>
                        setMovementForm({ ...movementForm, counted: event.target.value.replace(/\D/g, "") })
                      }
                      required
                    />
                  </FormRow>
                  {formProduct && movementForm.counted !== "" && adjustmentDelta !== 0 && (
                    <div className="flex min-h-12 items-center justify-between gap-3 px-4">
                      <span className="text-base">Ajuste</span>
                      <span
                        className={cn(
                          "text-base font-semibold tabular-nums",
                          adjustmentDelta > 0 ? "text-ios-green" : "text-ios-red"
                        )}
                      >
                        {signed(adjustmentDelta)}
                      </span>
                    </div>
                  )}
                </FormSection>
              )}

              <FormSection title={isPurchaseForm ? "Nota" : "Motivo"}>
                {!isPurchaseForm && (
                  <div className="flex flex-wrap gap-2 px-4 py-2.5">
                    {ADJUSTMENT_REASONS.map((reason) => (
                      <button
                        key={reason}
                        type="button"
                        onClick={() => setMovementForm({ ...movementForm, note: reason })}
                        className={cn(
                          "h-8 rounded-full px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          movementForm.note === reason ? "bg-primary text-primary-foreground" : "bg-foreground/6"
                        )}
                      >
                        {reason}
                      </button>
                    ))}
                  </div>
                )}
                <input
                  id="inventoryNote"
                  aria-label={isPurchaseForm ? "Nota" : "Motivo"}
                  className="block h-12 w-full bg-transparent px-4 text-base outline-none placeholder:text-muted-foreground/60"
                  placeholder={isPurchaseForm ? "Opcional (proveedor, factura…)" : "Otro motivo (opcional)"}
                  value={movementForm.note}
                  onChange={(event) => setMovementForm({ ...movementForm, note: event.target.value })}
                />
              </FormSection>

              <SheetSubmit
                error={formError}
                disabled={isSubmitting || (!isPurchaseForm && (movementForm.counted === "" || adjustmentDelta === 0))}
              >
                {isSubmitting ? "Guardando..." : isPurchaseForm ? "Registrar compra" : "Guardar corrección"}
              </SheetSubmit>
            </form>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}

export default Inventory;
