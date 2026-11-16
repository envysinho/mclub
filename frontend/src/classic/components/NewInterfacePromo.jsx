import { useEffect, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import InterfacePreview from "@/classic/components/InterfacePreview";
import { Button } from "@/classic/components/ui/button";
import { hasSeenUiPromo, markUiPromoSeen, switchUiMode, UI_MODES } from "@/ui-mode";

/** "Prueba la nueva interfaz" prompt, shown once per session when entering the classic UI. */
function NewInterfacePromo() {
  const [open, setOpen] = useState(() => !hasSeenUiPromo());
  const dialogRef = useRef(null);

  const dismiss = () => {
    markUiPromoSeen();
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
        aria-labelledby="new-ui-promo-title"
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

        <InterfacePreview variant="next" />

        <div className="mt-4 flex items-center gap-2">
          <Sparkles className="size-5 text-primary" />
          <h2 id="new-ui-promo-title" className="text-lg font-semibold">
            Prueba la nueva interfaz
          </h2>
        </div>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Un diseño más limpio y moderno, con las mismas funciones de siempre. Puedes volver a la
          clásica cuando quieras.
        </p>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={dismiss}>
            Ahora no
          </Button>
          <Button data-autofocus onClick={() => switchUiMode(UI_MODES.next)}>
            <Sparkles />
            Probarla
          </Button>
        </div>
      </div>
    </div>
  );
}

export default NewInterfacePromo;
