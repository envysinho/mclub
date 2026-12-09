import { useCallback, useEffect, useMemo, useState } from "react";
import { normalizeSearch } from "@/lib/search";
import { LayoutGrid, List, PackagePlus, Pencil, Trash2 } from "lucide-react";
import DeleteConfirmationDialog from "@/classic/components/DeleteConfirmationDialog";
import PageCard from "@/classic/components/PageCard";
import { Badge } from "@/classic/components/ui/badge";
import { Button } from "@/classic/components/ui/button";
import { Input } from "@/classic/components/ui/input";
import { Label } from "@/classic/components/ui/label";
import {
  Pagination,
  PaginationButton,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/classic/components/ui/pagination";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/classic/components/ui/sheet";
import { Skeleton } from "@/classic/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import {
  createProduct,
  deleteProduct,
  listProducts,
  updateProduct,
} from "@/lib/api";
import { formatCurrency, PAYMENT_METHOD_LABELS } from "@/lib/constants";
import { useIsMobile } from "@/classic/hooks/use-mobile";
import { cn } from "@/lib/utils";

const EMPTY_PRODUCT = {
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

const PRODUCT_LIST_COLUMNS = "minmax(16rem, 1fr) 8.5rem 6.5rem minmax(18rem, 1fr) auto";
const PAYMENT_METHOD_OPTIONS = ["EFECTIVO", "YAPE", "MIXTO"];
const PRODUCTS_PAGE_SIZE = 13;
const POSITIVE_DECIMAL_PATTERN = /^(?=.*[1-9])\d+(?:\.\d{1,2})?$/;
const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;

function sanitizePositiveDecimalInput(value) {
  const normalizedValue = value.replace(",", ".");
  const [integerPart, ...decimalParts] = normalizedValue.replace(/[^\d.]/g, "").split(".");
  const integerValue =
    integerPart === "" && decimalParts.length
      ? "0"
      : integerPart.replace(/^0+(?=\d)/, "");
  const decimalPart = decimalParts.join("").slice(0, 2);

  return decimalParts.length ? `${integerValue}.${decimalPart}` : integerValue;
}

function sanitizePositiveIntegerInput(value) {
  return value.replace(/\D/g, "").replace(/^0+/, "");
}

function preventInvalidDecimalKey(event) {
  if (event.key.length === 1 && !/[\d.]/.test(event.key)) {
    event.preventDefault();
  }
}

function preventInvalidDecimalBeforeInput(event) {
  const data = event.data?.replace(",", ".");
  if (data && /[^\d.]/.test(data)) {
    event.preventDefault();
  }
}

function preventInvalidDecimalPaste(event) {
  const value = sanitizePositiveDecimalInput(event.clipboardData.getData("text"));
  if (!value) {
    event.preventDefault();
  }
}

function preventInvalidIntegerKey(event) {
  if (event.key.length === 1 && !/\d/.test(event.key)) {
    event.preventDefault();
  }
}

function preventInvalidIntegerBeforeInput(event) {
  if (event.data && /\D/.test(event.data)) {
    event.preventDefault();
  }
}

function preventInvalidIntegerPaste(event) {
  const value = event.clipboardData.getData("text");
  if (!POSITIVE_INTEGER_PATTERN.test(value)) {
    event.preventDefault();
  }
}

function Products({ searchQuery = "" }) {
  const { logout, user } = useAuth();
  const isMobile = useIsMobile();
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT);
  const [productView, setProductView] = useState("grid");
  const [productPage, setProductPage] = useState(1);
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

  useEffect(() => {
    if (isMobile) {
      setProductView("list");
    }
  }, [isMobile]);

  const resetForm = () => {
    setProductForm(EMPTY_PRODUCT);
    setEditingProduct(null);
    setShowForm(false);
    setFormError(null);
  };

  const openEdit = (product) => {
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

  const handleSubmit = async (event) => {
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

      const payload = {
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

  const handleDelete = async (product) => {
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

  const productViewButtonClass = (value) =>
    cn(
      "inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors",
      productView === value
        ? "bg-background text-foreground shadow-xs"
        : "text-muted-foreground hover:text-foreground"
    );

  const renderProductStatus = (product) => (
    <Badge
      className={cn(
        "w-fit shrink-0",
        product.stock > 0
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
          : "border-destructive/30 bg-destructive/10 text-destructive"
      )}
    >
      {product.stock > 0 ? "Disponible" : "Agotado"}
    </Badge>
  );

  const stockEntryQuantity = Math.max(
    0,
    Number(productForm.stock || 0) - (editingProduct ? Number(editingProduct.stock || 0) : 0)
  );

  const renderProductListMobileCard = (product) => (
    <div key={product.id} className="border-b px-3 py-3 last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold leading-snug">{product.name}</h3>
          <p
            className={cn(
              "mt-1 text-sm text-muted-foreground",
              product.stock <= 0 && "text-destructive"
            )}
          >
            {formatCurrency(product.price)} · Stock {product.stock}
          </p>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {product.description || "Sin descripción"}
          </p>
        </div>
        {canManageCatalog && (
          <div className="flex shrink-0 gap-1.5">
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              aria-label={`Editar ${product.name}`}
              title="Editar producto"
              onClick={() => openEdit(product)}
            >
              <Pencil className="size-4" />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              className="border-destructive/30 text-destructive hover:bg-destructive/10"
              aria-label={`Eliminar ${product.name}`}
              title="Eliminar producto"
              onClick={() => setDeleteTarget(product)}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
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

  const totalProductPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PAGE_SIZE));
  const productPageStart = (productPage - 1) * PRODUCTS_PAGE_SIZE;
  const paginatedProducts = filteredProducts.slice(
    productPageStart,
    productPageStart + PRODUCTS_PAGE_SIZE
  );
  const productPageNumbers = Array.from({ length: totalProductPages }, (_, index) => index + 1);
  const visibleProductStart = filteredProducts.length ? productPageStart + 1 : 0;
  const visibleProductEnd = Math.min(
    productPageStart + PRODUCTS_PAGE_SIZE,
    filteredProducts.length
  );

  useEffect(() => {
    setProductPage((currentPage) => Math.min(currentPage, totalProductPages));
  }, [totalProductPages]);

  useEffect(() => {
    setProductPage(1);
  }, [searchQuery]);

  const renderProductPagination = () =>
    totalProductPages > 1 && (
      <div className="flex flex-col items-start gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-start sm:gap-3">
        <Pagination className="mx-0 w-auto">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                disabled={productPage === 1}
                onClick={() => setProductPage((page) => Math.max(1, page - 1))}
              />
            </PaginationItem>
            {productPageNumbers.map((page) => (
              <PaginationItem key={page}>
                <PaginationButton
                  isActive={productPage === page}
                  aria-label={`Ir a pagina ${page}`}
                  onClick={() => setProductPage(page)}
                >
                  {page}
                </PaginationButton>
              </PaginationItem>
            ))}
            <PaginationItem>
              <PaginationNext
                disabled={productPage === totalProductPages}
                onClick={() => setProductPage((page) => Math.min(totalProductPages, page + 1))}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
        <p className="text-sm text-muted-foreground">
          Mostrando {visibleProductStart}-{visibleProductEnd} de {filteredProducts.length}
        </p>
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <PageCard>
        {error && (
          <p className="mb-4 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}

        <DeleteConfirmationDialog
          open={Boolean(deleteTarget)}
          title="Eliminar producto"
          description={`Esta acción eliminará "${deleteTarget?.name}" y sus registros relacionados de inventario, ventas y caja.`}
          error={deleteError}
          isSubmitting={isDeleting}
          onCancel={() => {
            setDeleteTarget(null);
            setDeleteError(null);
          }}
          onConfirm={() => handleDelete(deleteTarget)}
        />

        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div
              className="grid w-full grid-cols-2 rounded-lg border bg-muted/50 p-1 sm:w-auto"
              role="group"
              aria-label="Vista de productos"
            >
              <button
                type="button"
                className={cn("order-2 sm:order-1", productViewButtonClass("grid"))}
                aria-pressed={productView === "grid"}
                onClick={() => setProductView("grid")}
              >
                <LayoutGrid />
                Grid
              </button>
              <button
                type="button"
                className={cn("order-1 sm:order-2", productViewButtonClass("list"))}
                aria-pressed={productView === "list"}
                onClick={() => setProductView("list")}
              >
                <List />
                Lista
              </button>
            </div>
            {canManageCatalog && (
            <Button
              className="hidden sm:inline-flex"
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
            <SheetContent className="w-full overflow-y-auto sm:max-w-md">
              <SheetHeader className="border-b pr-12">
                <SheetTitle>
                  {editingProduct ? "Editar producto" : "Nuevo producto"}
                </SheetTitle>
                <SheetDescription>
                  {editingProduct
                    ? "Actualiza precio, stock y descripción del producto."
                    : "Agrega un producto para venderlo desde el dashboard."}
                </SheetDescription>
              </SheetHeader>
              <form onSubmit={handleSubmit} className="grid gap-4 px-4 pb-4">
                <div className="space-y-2">
                  <Label htmlFor="productName">Nombre</Label>
                  <Input
                    id="productName"
                    value={productForm.name}
                    onChange={(event) =>
                      setProductForm({ ...productForm, name: event.target.value })
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="productPrice">Precio (S/)</Label>
                  <Input
                    id="productPrice"
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]+(\\.[0-9]{1,2})?"
                    title="Ingresa un precio positivo, por ejemplo 11.99"
                    value={productForm.price}
                    onBeforeInput={preventInvalidDecimalBeforeInput}
                    onKeyDown={preventInvalidDecimalKey}
                    onPaste={preventInvalidDecimalPaste}
                    onChange={(event) =>
                      setProductForm({
                        ...productForm,
                        price: sanitizePositiveDecimalInput(event.target.value),
                      })
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="productStock">Stock</Label>
                  <Input
                    id="productStock"
                    type="number"
                    min="1"
                    step="1"
                    value={productForm.stock}
                    onBeforeInput={preventInvalidIntegerBeforeInput}
                    onKeyDown={preventInvalidIntegerKey}
                    onPaste={preventInvalidIntegerPaste}
                    onChange={(event) =>
                      setProductForm({
                        ...productForm,
                        stock: sanitizePositiveIntegerInput(event.target.value),
                      })
                    }
                    required
                  />
                </div>
                {stockEntryQuantity > 0 && (
                  <div className="grid gap-4 rounded-lg border bg-muted/30 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <Label htmlFor="productPurchaseAmount">Egreso de la entrada</Label>
                      <Badge variant="secondary">+{stockEntryQuantity} unidades</Badge>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="productPurchaseAmount">Costo total</Label>
                      <Input
                        id="productPurchaseAmount"
                        type="number"
                        min="0"
                        step="0.01"
                        value={productForm.purchaseAmount}
                        onChange={(event) =>
                          setProductForm({
                            ...productForm,
                            purchaseAmount: event.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="productPaymentMethod">Medio de pago</Label>
                      <select
                        id="productPaymentMethod"
                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
                        value={productForm.paymentMethod}
                        onChange={(event) =>
                          setProductForm({
                            ...productForm,
                            paymentMethod: event.target.value,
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
                      </select>
                    </div>
                    {productForm.paymentMethod === "MIXTO" && (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="productPurchaseYapeAmount">Yape</Label>
                          <Input
                            id="productPurchaseYapeAmount"
                            type="number"
                            min="0"
                            step="0.01"
                            value={productForm.yapeAmount}
                            onChange={(event) =>
                              setProductForm({
                                ...productForm,
                                yapeAmount: event.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="productPurchaseCashAmount">Efectivo</Label>
                          <Input
                            id="productPurchaseCashAmount"
                            type="number"
                            min="0"
                            step="0.01"
                            value={productForm.cashAmount}
                            onChange={(event) =>
                              setProductForm({
                                ...productForm,
                                cashAmount: event.target.value,
                              })
                            }
                          />
                        </div>
                      </div>
                    )}
                    <label className="flex items-start gap-3 rounded-lg border bg-card px-3 py-3 text-sm">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={productForm.paidFromCashRegister}
                        onChange={(event) =>
                          setProductForm({
                            ...productForm,
                            paidFromCashRegister: event.target.checked,
                          })
                        }
                      />
                      <span>
                        <span className="block font-medium">Sale de caja</span>
                        <span className="block text-xs text-muted-foreground">
                          Descuenta esta compra del cierre esperado del día.
                        </span>
                      </span>
                    </label>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="productDescription">Descripción</Label>
                  <Input
                    id="productDescription"
                    value={productForm.description}
                    onChange={(event) =>
                      setProductForm({ ...productForm, description: event.target.value })
                    }
                  />
                </div>
                {formError && <p className="text-sm text-destructive">{formError}</p>}
                <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full sm:w-auto"
                    onClick={resetForm}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" className="w-full sm:w-auto" disabled={isSubmitting}>
                    {isSubmitting ? "Guardando..." : "Guardar"}
                  </Button>
                </div>
              </form>
            </SheetContent>
          </Sheet>
          )}

          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-24 w-full rounded-xl" />
              ))}
            </div>
          ) : filteredProducts.length && productView === "grid" ? (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-1 sm:gap-3 lg:grid-cols-2">
                {paginatedProducts.map((product) => (
                  <div key={product.id} className="rounded-lg border p-3 sm:rounded-xl sm:p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold leading-snug">{product.name}</h3>
                        <p className="text-xs text-muted-foreground sm:text-sm">
                          {formatCurrency(product.price)} · Stock: {product.stock}
                        </p>
                      </div>
                      {renderProductStatus(product)}
                    </div>
                    <div className="mt-3 flex flex-col gap-3 sm:mt-4 sm:flex-row sm:items-end sm:justify-between">
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-xs text-muted-foreground sm:text-sm">
                          {product.description || "Sin descripción"}
                        </p>
                      </div>
                      {canManageCatalog && (
                        <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:justify-end sm:gap-2">
                          <Button
                            size="icon-sm"
                            variant="outline"
                            className="w-full sm:hidden"
                            aria-label={`Editar ${product.name}`}
                            title="Editar producto"
                            onClick={() => openEdit(product)}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="outline"
                            className="w-full border-destructive/30 text-destructive hover:bg-destructive/10 sm:hidden"
                            aria-label={`Eliminar ${product.name}`}
                            title="Eliminar producto"
                            onClick={() => setDeleteTarget(product)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="hidden sm:inline-flex sm:flex-none"
                            onClick={() => openEdit(product)}
                          >
                            Editar
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="hidden border-destructive/30 text-destructive hover:bg-destructive/10 sm:inline-flex sm:flex-none"
                            onClick={() => setDeleteTarget(product)}
                          >
                            Eliminar
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              {renderProductPagination()}
            </>
          ) : filteredProducts.length ? (
            <>
              <div className="overflow-hidden rounded-xl border lg:hidden">
                {paginatedProducts.map((product) => renderProductListMobileCard(product))}
              </div>
              <div className="hidden overflow-x-auto rounded-xl border lg:block">
                {paginatedProducts.map((product) => (
                  <div
                    key={product.id}
                    className="grid min-w-[920px] items-center gap-4 border-b px-4 py-3 last:border-b-0"
                    style={{ gridTemplateColumns: PRODUCT_LIST_COLUMNS }}
                  >
                    <h3 className="min-w-0 font-semibold truncate">{product.name}</h3>
                    <span className="text-sm text-muted-foreground whitespace-nowrap">
                      {formatCurrency(product.price)}
                    </span>
                    <span className="text-sm text-muted-foreground whitespace-nowrap">
                      Stock: {product.stock}
                    </span>
                    <span className="min-w-0 text-sm text-muted-foreground truncate">
                      {product.description || "Sin descripción"}
                    </span>
                    {canManageCatalog && (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="shrink-0"
                          onClick={() => openEdit(product)}
                        >
                          Editar
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="shrink-0 border-destructive/30 text-destructive hover:bg-destructive/10"
                          onClick={() => setDeleteTarget(product)}
                        >
                          Eliminar
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {renderProductPagination()}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {searchQuery.trim()
                ? "No hay productos que coincidan con la búsqueda."
                : "No hay productos registrados."}
            </p>
          )}
        </div>
      </PageCard>

      {canManageCatalog && (
        <Button
          type="button"
          aria-label="Nuevo producto"
          title="Nuevo producto"
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-4 z-40 h-14 rounded-full px-4 shadow-lg sm:hidden"
          onClick={() => {
            resetForm();
            setShowForm(true);
          }}
        >
          <PackagePlus className="size-5" />
        </Button>
      )}
    </div>
  );
}

export default Products;
