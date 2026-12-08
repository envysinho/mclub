import { useEffect, useRef, useState } from "react";
import { Wrench, X } from "lucide-react";
import { Button } from "@/classic/components/ui/button";

/** Notice about ongoing updates, shown every time the app is entered (no persistence on purpose). */
function NewInterfacePromo() {
  const [open, setOpen] = useState(true);
  const dialogRef = useRef(null);

  const dismiss = () => setOpen(false);

  useEffect(() => {
    if (!open) return undefined;
    dialogRef.current?.querySelector("[data-autofocus]")?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Cerrar"
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={dismiss}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="maintenance-notice-title"
        className="relative w-full max-w-md rounded-t-2xl border bg-card p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-2xl sm:rounded-2xl sm:pb-5"
      >
        <button
          type="button"
          aria-label="Cerrar"
          onClick={dismiss}
          className="absolute top-3 right-3 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>

        <div className="flex items-center gap-2">
          <Wrench className="size-5 text-primary" />
          <h2 id="maintenance-notice-title" className="text-lg font-semibold">
            Estamos mejorando el sistema
          </h2>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          Hoy estamos haciendo cambios y mejoras en el sistema. Mientras trabajamos, puede que notes{" "}
          <strong className="text-foreground">lentitud, cortes breves de conexión o que algo tarde en cargar</strong>.
          Si te pasa, recarga la página e inténtalo de nuevo en unos minutos.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Gracias por tu paciencia. Si el problema continúa, avísanos.
        </p>

        <div className="mt-5 flex justify-end">
          <Button data-autofocus onClick={dismiss}>
            Entendido
          </Button>
        </div>
      </div>
    </div>
  );
}

export default NewInterfacePromo;
