import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { CLASSIC_RETIRES_LABEL, hasSeenUiPromo, markUiPromoSeen, switchUiMode, UI_MODES } from "@/ui-mode";
import { cn } from "@/lib/utils";

/**
 * Invitation to the new interface, shown once per login (the flag is reset on every
 * login/logout in ui-mode.js). "Probar" switches right away; "Ahora no" just closes it.
 */
function NewInterfacePromo() {
  const [open, setOpen] = useState(() => !hasSeenUiPromo());
  const [leaving, setLeaving] = useState(false);
  const dialogRef = useRef(null);

  const dismiss = () => {
    markUiPromoSeen();
    setLeaving(true);
    setTimeout(() => setOpen(false), 250);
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
    <div
      className={cn(
        "fixed inset-0 z-[60] flex items-center justify-center px-6 transition-opacity duration-250",
        leaving ? "opacity-0" : "opacity-100"
      )}
    >
      <button
        type="button"
        aria-label="Cerrar"
        className="absolute inset-0 bg-black/20 backdrop-blur-[3px] motion-safe:animate-in motion-safe:fade-in-0 dark:bg-black/40"
        onClick={dismiss}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-ui-title"
        aria-describedby="new-ui-text"
        className={cn(
          "promo-glass relative w-full max-w-xs rounded-[2rem] px-6 pt-7 pb-5 text-center text-neutral-900 transition-[scale,opacity] duration-250 dark:text-white",
          leaving
            ? "scale-90 opacity-0"
            : "motion-safe:animate-in motion-safe:zoom-in-75 motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.34,1.3,0.5,1)]"
        )}
      >
        <span className="mx-auto flex size-14 items-center justify-center rounded-full border border-white/60 bg-white/50 text-[#0066d6] shadow-[inset_0_1px_0_rgb(255_255_255/0.9)] dark:border-white/15 dark:bg-white/10 dark:text-[#55aaff]">
          <Sparkles className="size-7" />
        </span>
        <h2 id="new-ui-title" className="mt-4 text-xl font-bold tracking-tight">
          Prueba la nueva interfaz
        </h2>
        <p id="new-ui-text" className="mt-2 text-[15px] text-balance text-neutral-600 dark:text-neutral-300">
          Más rápida, más clara y pensada para el celular y la tablet.
        </p>
        <p className="mt-2 text-[13px] font-medium text-balance text-neutral-500 dark:text-neutral-400">
          La interfaz clásica dejará de estar disponible {CLASSIC_RETIRES_LABEL}
        </p>
        <button
          type="button"
          data-autofocus
          onClick={() => switchUiMode(UI_MODES.next)}
          className="promo-glass-button mt-5 h-12 w-full rounded-full text-base font-semibold text-white transition-transform outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-[#0066d6] focus-visible:ring-offset-2 dark:text-[#001a33]"
        >
          Probar
        </button>
        <button
          type="button"
          onClick={dismiss}
          className="mt-1.5 h-11 w-full rounded-full text-[15px] font-medium text-neutral-600 transition-colors outline-none hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-[#0066d6] dark:text-neutral-300 dark:hover:text-white"
        >
          Ahora no
        </button>
      </div>
    </div>
  );
}

export default NewInterfacePromo;
