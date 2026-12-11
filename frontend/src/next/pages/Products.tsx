import { useCallback, useEffect, useMemo, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent, type SyntheticEvent } from "react";
import type { CreateProductRequest, PaymentMethod, ProductResponse } from "@/types/api";
import type { PendingAction } from "@/next/components/nav-items";
import { Package, PackagePlus, Trash2 } from "@/next/components/icons";
import DeleteConfirmationDialog from "@/next/components/DeleteConfirmationDialog";
import FilterTabs from "@/next/components/FilterTabs";
import {
  fieldInputClass,
  FormRow,
  FormSection,
  FormSelect,
  groupRowClass,
  IosSwitch,
  NumberWheel,
  SheetIntro,
  SheetSubmit,
} from "@/next/components/ios-form";
import { Button } from "@/next/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/next/components/ui/sheet";
import { Skeleton } from "@/next/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import {
  createProduct,
  deleteProduct,
  listProducts,
  updateProduct,
} from "@/lib/api";
import { formatCurrency, PAYMENT_METHOD_LABELS } from "@/lib/constants";
import { normalizeSearch } from "@/lib/search";
import { cn } from "@/lib/utils";
import { blockNonDecimalKey, sanitizeDecimalInput } from "@/lib/inputs";

type ProductForm = {
  name: string;
  price: string;
  stock: string;
  purchaseAmount: string;
  paymentMethod: PaymentMethod;
  yapeAmount: string;
  cashAmount: string;
  paidFromCashRegister: boolean;
  description: string;
};

type StockFilter = "all" | "available" | "out";

const EMPTY_PRODUCT: ProductForm = {
  name: "",
  price: "",
  stock: "1",
  purchaseAmount: "",
  paymentMethod: "EFECTIVO",
  yapeAmount: "",
  cashAmount: "",
  paidFromCashRegister: true,
  description: "",
};

const PAYMENT_METHOD_OPTIONS: PaymentMethod[] = ["EFECTIVO", "YAPE", "MIXTO"];
const PRODUCTS_PAGE_SIZE = 24;
const LOW_STOCK = 5;
const STOCK_FILTERS: { value: StockFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "available", label: "Disponibles" },
  { value: "out", label: "Agotados" },
];

/** Stock label and color: green available, orange running low, red sold out. */
function stockState(product: ProductResponse) {
  const stock = Number(product.stock ?? 0);
  if (stock <= 0) return { label: "Agotado", className: "text-ios-red", dot: "bg-ios-red" };
  if (stock <= LOW_STOCK) return { label: `Quedan ${stock}`, className: "text-ios-orange", dot: "bg-ios-orange" };
  return { label: `${stock} en stock`, className: "text-ios-green", dot: "bg-ios-green" };
}


const POSITIVE_DECIMAL_PATTERN = /^(?=.*[1-9])\d+(?:\.\d{1,2})?$/;
const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;

function sanitizePositiveDecimalInput(value: string) {
  const normalizedValue = value.replace(",", ".");
  const [integerPart, ...decimalParts] = normalizedValue.replace(/[^\d.]/g, "").split(".");
  const integerValue =
    integerPart === "" && decimalParts.length
      ? "0"
      : integerPart.replace(/^0+(?=\d)/, "");
  const decimalPart = decimalParts.join("").slice(0, 2);

  return decimalParts.length ? `${integerValue}.${decimalPart}` : integerValue;
}

function preventInvalidDecimalKey(event: KeyboardEvent) {
  if (event.key.length === 1 && !/[\d.]/.test(event.key)) {
    event.preventDefault();
  }
}

function preventInvalidDecimalBeforeInput(event: SyntheticEvent & { data?: string | null }) {
  const data = event.data?.replace(",", ".");
  if (data && /[^\d.]/.test(data)) {
    event.preventDefault();
  }
}

function preventInvalidDecimalPaste(event: ClipboardEvent) {
  const value = sanitizePositiveDecimalInput(event.clipboardData.getData("text"));
  if (!value) {
    event.preventDefault();
  }
}

type ProductsProps = {
  searchQuery?: string;
  pendingAction?: PendingAction | null;
  onActionHandled?: () => void;
};

function Products({ searchQuery = "", pendingAction = null, onActionHandled }: ProductsProps) {
  const { logout, user } = useAuth();
  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductResponse | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductResponse | null>(null);
  const [productForm, setProductForm] = useState<ProductForm>(EMPTY_PRODUCT);
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [visibleProductCount, setVisibleProductCount] = useState(PRODUCTS_PAGE_SIZE);
  const [detailProductId, setDetailProductId] = useState<number | null>(null);
  const [showStockWheel, setShowStockWheel] = useState(false);
  const canManageCatalog = user?.role === "SUDO" || user?.role === "ADMIN";

  const handleUnauthorized = useCallback(() => {
    logout();
  }, [logout]);

  const loadData = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      const productsData = await listProducts(handleUnauthorized);
      setProducts(productsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar productos");
    } finally {
      setIsLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const resetForm = () => {
    setShowStockWheel(false);
    setProductForm(EMPTY_PRODUCT);
    setEditingProduct(null);
    setShowForm(false);
    setFormError(null);
  };

  // "Nuevo producto" from the bottom bar's "+" menu (see BottomNav): open the form once, then consume it.
  useEffect(() => {
    if (pendingAction !== "newProduct") return;
    if (canManageCatalog) {
      resetForm();
      setShowForm(true);
    }
    onActionHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAction]);

  const openEdit = (product: ProductResponse) => {
    setShowStockWheel(false);
    setEditingProduct(product);
    setProductForm({
      name: product.name,
      price: String(product.price),
      stock: String(product.stock),
      purchaseAmount: "",
      paymentMethod: "EFECTIVO",
      yapeAmount: "",
      cashAmount: "",
      paidFromCashRegister: true,
      description: product.description ?? "",
    });
    setShowForm(true);
    setFormError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setIsSubmitting(true);

    try {
      const price = productForm.price.trim();
      if (!POSITIVE_DECIMAL_PATTERN.test(price)) {
        throw new Error("El precio debe ser un decimal positivo con máximo 2 decimales");
      }
      if (!POSITIVE_INTEGER_PATTERN.test(productForm.stock)) {
        throw new Error("El stock debe ser un número entero positivo");
      }

      const stock = Number(productForm.stock);
      const stockEntryQuantity = Math.max(
        0,
        stock - (editingProduct ? Number(editingProduct.stock || 0) : 0)
      );
      const hasPurchaseExpense = stockEntryQuantity > 0 && productForm.purchaseAmount !== "";

      const payload: CreateProductRequest = {
        name: productForm.name.trim(),
        price: Number(price),
        stock,
        purchaseAmount: hasPurchaseExpense ? Number(productForm.purchaseAmount) : null,
        paymentMethod: hasPurchaseExpense ? productForm.paymentMethod : null,
        yapeAmount:
          hasPurchaseExpense && productForm.paymentMethod === "MIXTO"
            ? Number(productForm.yapeAmount || 0)
            : null,
        cashAmount:
          hasPurchaseExpense && productForm.paymentMethod === "MIXTO"
            ? Number(productForm.cashAmount || 0)
            : null,
        paidFromCashRegister: hasPurchaseExpense ? productForm.paidFromCashRegister : false,
        description: productForm.description.trim() || null,
      };

      if (editingProduct) {
        await updateProduct(editingProduct.id, payload, handleUnauthorized);
      } else {
        await createProduct(payload, handleUnauthorized);
      }
      resetForm();
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Error al guardar producto");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (product: ProductResponse) => {
    setDeleteError(null);
    setIsDeleting(true);
    try {
      await deleteProduct(product.id, handleUnauthorized);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Error al eliminar producto");
    } finally {
      setIsDeleting(false);
    }
  };

  const stockEntryQuantity = Math.max(
    0,
    Number(productForm.stock || 0) - (editingProduct ? Number(editingProduct.stock || 0) : 0)
  );

  const filteredProducts = useMemo(() => {
    const normalizedSearch = normalizeSearch(searchQuery.trim());

    if (!normalizedSearch) {
      return products;
    }

    return products.filter((product) =>
      [
        product.name,
        product.description,
        product.price,
        product.stock,
      ]
        .filter((value) => value !== null && value !== undefined)
        .some((value) => normalizeSearch(value).includes(normalizedSearch))
    );
  }, [products, searchQuery]);

  const stockFilteredProducts = useMemo(() => {
    if (stockFilter === "available") return filteredProducts.filter((product) => Number(product.stock) > 0);
    if (stockFilter === "out") return filteredProducts.filter((product) => Number(product.stock) <= 0);
    return filteredProducts;
  }, [filteredProducts, stockFilter]);

  const visibleProducts = stockFilteredProducts.slice(0, visibleProductCount);
  const hiddenProductCount = stockFilteredProducts.length - visibleProducts.length;
  const detailProduct = products.find((product) => product.id === detailProductId) ?? null;

  useEffect(() => {
    setVisibleProductCount(PRODUCTS_PAGE_SIZE);
  }, [searchQuery, stockFilter]);

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p className="px-1 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <DeleteConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Eliminar producto"
        description={`"${deleteTarget?.name}" dejará de aparecer en el catálogo. Sus ventas, compras e historial se conservan en reportes y caja.`}
        error={deleteError}
        isSubmitting={isDeleting}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
      />

      <Sheet
        open={Boolean(detailProduct)}
        onOpenChange={(open) => {
          if (!open) setDetailProductId(null);
        }}
      >
        <SheetContent presentation="card">
          {detailProduct && (
            <>
              <SheetHeader className="items-center gap-2 px-12 pt-2 text-center">
                <span
                  className="flex size-20 items-center justify-center rounded-full bg-ios-pink/12 text-ios-pink"
                  aria-hidden="true"
                >
                  <Package className="size-10" weight="fill" />
                </span>
                <SheetTitle className="text-xl font-semibold tracking-tight">{detailProduct.name}</SheetTitle>
                <SheetDescription>{detailProduct.description || "Sin descripción"}</SheetDescription>
              </SheetHeader>

              <div className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-2xl bg-card p-4 shadow-soft">
                    <p className="text-sm font-medium text-muted-foreground">Precio</p>
                    <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums">
                      {formatCurrency(detailProduct.price)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-card p-4 shadow-soft">
                    <p className="text-sm font-medium text-muted-foreground">Stock</p>
                    <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums">{detailProduct.stock}</p>
                    <p className={cn("text-xs font-medium", stockState(detailProduct).className)}>
                      {stockState(detailProduct).label}
                    </p>
                  </div>
                </div>

              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {canManageCatalog && (
        <Sheet
          open={showForm}
          onOpenChange={(open) => {
            if (!open) {
              resetForm();
            } else {
              setShowForm(true);
            }
          }}
        >
          <SheetContent presentation="card">
            <SheetIntro
              icon={editingProduct ? Package : PackagePlus}
              tintClass="bg-ios-pink/12 text-ios-pink"
              title={editingProduct ? editingProduct.name : "Nuevo producto"}
              description={
                editingProduct
                  ? `${formatCurrency(editingProduct.price)} · ${stockState(editingProduct).label}`
                  : "Agrégalo para venderlo desde el Inicio."
              }
            />
            <form onSubmit={handleSubmit} className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
              <FormSection
                title="Producto"
                footer={
                  showStockWheel
                    ? "Gira la rueda hacia arriba o abajo; el número del centro es el stock."
                    : "Toca Stock para abrir la rueda y ajustar la cantidad."
                }
              >
                <FormRow label="Nombre" htmlFor="productName">
                  <input
                    id="productName"
                    className={fieldInputClass}
                    placeholder="Ej. Agua 625 ml"
                    value={productForm.name}
                    onChange={(event) => setProductForm({ ...productForm, name: event.target.value })}
                    required
                  />
                </FormRow>
                <FormRow label="Precio" htmlFor="productPrice">
                  <span className="text-base text-muted-foreground">S/</span>
                  <input
                    id="productPrice"
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]+(\\.[0-9]{1,2})?"
                    title="Ingresa un precio positivo, por ejemplo 11.99"
                    className={cn(fieldInputClass, "tabular-nums")}
                    placeholder="0.00"
                    value={productForm.price}
                    onBeforeInput={preventInvalidDecimalBeforeInput}
                    onKeyDown={preventInvalidDecimalKey}
                    onPaste={preventInvalidDecimalPaste}
                    onChange={(event) =>
                      setProductForm({ ...productForm, price: sanitizePositiveDecimalInput(event.target.value) })
                    }
                    required
                  />
                </FormRow>
                <div>
                  <button
                    type="button"
                    className={groupRowClass}
                    aria-expanded={showStockWheel}
                    aria-controls="productStock"
                    onClick={() => setShowStockWheel((open) => !open)}
                  >
                    <span className="flex-1">Stock</span>
                    <span
                      className={cn(
                        "rounded-lg px-2.5 py-1 text-base tabular-nums transition-colors",
                        showStockWheel ? "bg-foreground/6 text-primary" : "text-muted-foreground"
                      )}
                    >
                      {productForm.stock || "0"}
                    </span>
                  </button>
                  {showStockWheel && (
                    <div className="border-t border-border/60 px-4 py-2">
                      <NumberWheel
                        id="productStock"
                        label="Stock"
                        min={editingProduct ? 0 : 1}
                        max={Math.max(999, Number(productForm.stock || 0) + 100)}
                        value={productForm.stock}
                        onChange={(stock) => setProductForm((current) => ({ ...current, stock }))}
                      />
                    </div>
                  )}
                </div>
                <FormRow label="Descripción" htmlFor="productDescription">
                  <input
                    id="productDescription"
                    className={fieldInputClass}
                    placeholder="Opcional"
                    value={productForm.description}
                    onChange={(event) => setProductForm({ ...productForm, description: event.target.value })}
                  />
                </FormRow>
              </FormSection>

              {stockEntryQuantity > 0 && (
                <FormSection
                  title="Compra de la entrada"
                  aside={
                    <span className="text-[13px] font-medium text-ios-green tabular-nums">
                      +{stockEntryQuantity} {stockEntryQuantity === 1 ? "unidad" : "unidades"}
                    </span>
                  }
                  footer="Opcional. Registra lo que costó la mercadería como egreso."
                >
                  <FormRow label="Costo total" htmlFor="productPurchaseAmount">
                    <span className="text-base text-muted-foreground">S/</span>
                    <input
                      id="productPurchaseAmount"
                      type="text"
                      inputMode="decimal"
                      onKeyDown={blockNonDecimalKey}
                      className={cn(fieldInputClass, "tabular-nums")}
                      placeholder="0.00"
                      value={productForm.purchaseAmount}
                      onChange={(event) => setProductForm({ ...productForm, purchaseAmount: sanitizeDecimalInput(event.target.value) })}
                    />
                  </FormRow>
                  <FormRow label="Medio de pago" htmlFor="productPaymentMethod">
                    <FormSelect
                      id="productPaymentMethod"
                      value={productForm.paymentMethod}
                      onChange={(event) =>
                        setProductForm({
                          ...productForm,
                          paymentMethod: event.target.value as PaymentMethod,
                          yapeAmount: "",
                          cashAmount: "",
                        })
                      }
                    >
                      {PAYMENT_METHOD_OPTIONS.map((method) => (
                        <option key={method} value={method}>
                          {PAYMENT_METHOD_LABELS[method]}
                        </option>
                      ))}
                    </FormSelect>
                  </FormRow>
                  {productForm.paymentMethod === "MIXTO" && (
                    <>
                      <FormRow label="Yape" htmlFor="productPurchaseYapeAmount">
                        <span className="text-base text-muted-foreground">S/</span>
                        <input
                          id="productPurchaseYapeAmount"
                          type="text"
                          inputMode="decimal"
                          onKeyDown={blockNonDecimalKey}
                          className={cn(fieldInputClass, "tabular-nums")}
                          placeholder="0.00"
                          value={productForm.yapeAmount}
                          onChange={(event) => setProductForm({ ...productForm, yapeAmount: sanitizeDecimalInput(event.target.value) })}
                        />
                      </FormRow>
                      <FormRow label="Efectivo" htmlFor="productPurchaseCashAmount">
                        <span className="text-base text-muted-foreground">S/</span>
                        <input
                          id="productPurchaseCashAmount"
                          type="text"
                          inputMode="decimal"
                          onKeyDown={blockNonDecimalKey}
                          className={cn(fieldInputClass, "tabular-nums")}
                          placeholder="0.00"
                          value={productForm.cashAmount}
                          onChange={(event) => setProductForm({ ...productForm, cashAmount: sanitizeDecimalInput(event.target.value) })}
                        />
                      </FormRow>
                    </>
                  )}
                  <div className="flex min-h-12 items-center gap-3 px-4 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block text-base">Sale de caja</span>
                      <span className="block text-[13px] text-muted-foreground">
                        Descuenta la compra del cierre esperado del día.
                      </span>
                    </span>
                    <IosSwitch
                      label="Sale de caja"
                      checked={productForm.paidFromCashRegister}
                      onChange={(checked) => setProductForm({ ...productForm, paidFromCashRegister: checked })}
                    />
                  </div>
                </FormSection>
              )}

              <SheetSubmit error={formError} disabled={isSubmitting}>
                {isSubmitting ? "Guardando..." : editingProduct ? "Guardar cambios" : "Crear producto"}
              </SheetSubmit>

              {editingProduct && (
                <FormSection>
                  <button
                    type="button"
                    className={cn(groupRowClass, "justify-center text-ios-red")}
                    onClick={() => {
                      const product = editingProduct;
                      resetForm();
                      setDeleteTarget(product);
                    }}
                  >
                    <Trash2 className="size-5" />
                    Eliminar producto
                  </button>
                </FormSection>
              )}
            </form>
          </SheetContent>
        </Sheet>
      )}

      <section aria-label="Productos" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-1">
          <FilterTabs ariaLabel="Filtrar productos" options={STOCK_FILTERS} value={stockFilter} onChange={setStockFilter} />
          <div className="flex items-center gap-3">
            {!isLoading && (
              <span className="text-sm text-muted-foreground tabular-nums">
                {stockFilteredProducts.length} {stockFilteredProducts.length === 1 ? "producto" : "productos"}
              </span>
            )}
            {canManageCatalog && (
              <Button
                className="hidden h-9 rounded-full px-4 lg:inline-flex"
                onClick={() => {
                  resetForm();
                  setShowForm(true);
                }}
              >
                <PackagePlus />
                Nuevo producto
              </Button>
            )}
          </div>
        </div>


          {isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-40 rounded-3xl" />
              ))}
            </div>
          ) : visibleProducts.length ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
              {visibleProducts.map((product) => {
                const stock = stockState(product);
                const outOfStock = Number(product.stock) <= 0;
                return (
                  <li key={product.id}>
                    <button
                      type="button"
                      onClick={() => (canManageCatalog ? openEdit(product) : setDetailProductId(product.id))}
                      aria-label={`Ver ${product.name}`}
                      className="flex h-full w-full flex-col gap-3 rounded-3xl bg-card p-4 text-left shadow-soft transition-transform outline-none active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring sm:p-5"
                    >
                      <span
                        className={cn(
                          "flex size-11 items-center justify-center rounded-full",
                          outOfStock ? "bg-foreground/6 text-muted-foreground" : "bg-ios-pink/12 text-ios-pink"
                        )}
                        aria-hidden="true"
                      >
                        <Package className="size-6" weight="fill" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 font-medium leading-snug">{product.name}</span>
                        {product.description && (
                          <span className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">
                            {product.description}
                          </span>
                        )}
                      </span>
                      <span className="block">
                        <span className="block text-xl font-bold tracking-tight tabular-nums">
                          {formatCurrency(product.price)}
                        </span>
                        <span className={cn("mt-0.5 flex items-center gap-1.5 text-xs font-medium", stock.className)}>
                          <span className={cn("size-1.5 rounded-full", stock.dot)} />
                          {stock.label}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-3xl bg-card px-4 py-4 text-sm text-muted-foreground shadow-soft sm:px-5">
              {searchQuery.trim()
                ? "No hay productos que coincidan con la búsqueda."
                : stockFilter !== "all"
                  ? "No hay productos en este filtro."
                  : "No hay productos registrados."}
            </p>
          )}

          {hiddenProductCount > 0 && (
            <button
              type="button"
              onClick={() => setVisibleProductCount((count) => count + PRODUCTS_PAGE_SIZE)}
              className="h-12 w-full rounded-2xl bg-card text-base font-medium text-primary shadow-soft transition-transform outline-none active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-ring"
            >
              Ver más ({hiddenProductCount})
            </button>
          )}
      </section>
    </div>
  );
}

export default Products;
