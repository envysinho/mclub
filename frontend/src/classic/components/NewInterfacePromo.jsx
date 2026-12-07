import { useEffect, useRef, useState } from "react";
import { Wrench, X } from "lucide-react";
import { Button } from "@/classic/components/ui/button";

const NOTICE_KEY = "maintenance-notice-seen-2026-12-08";

function hasSeenNotice() {
  try {
    return sessionStorage.getItem(NOTICE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Maintenance notice shown once per session when entering the app. */
function NewInterfacePromo() {
  const [open, setOpen] = useState(() => !hasSeenNotice());
  const dialogRef = useRef(null);

  const dismiss = () => {
    try {
      sessionStorage.setItem(NOTICE_KEY, "1");
    } catch {
      /* ignore */
    }
    setOpen(false);
  };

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
            Mantenimiento programado
          </h2>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          La página va a cambiar. Estará en mantenimiento por actualizaciones desde la{" "}
          <strong className="text-foreground">1:00 a. m.</strong> hasta las{" "}
          <strong className="text-foreground">5:00 a. m.</strong> (hora de Perú) de mañana.
          Durante ese tiempo puede que no esté disponible. ¡Gracias por tu paciencia!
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
