import { useState } from "react";
import { Sparkles } from "@/next/components/icons";
import { clearUiWelcome, hasUiWelcome } from "@/ui-mode";
import { cn } from "@/lib/utils";

/**
 * Beta notice shown when someone enters the new interface: a glass pop-up over the app
 * that only closes with "Aceptar". The flag is cleared on accept (not on read), so it
 * survives React's double render in development.
 */
function WelcomeIntro() {
  const [open, setOpen] = useState(hasUiWelcome);
  const [leaving, setLeaving] = useState(false);

  const accept = () => {
    clearUiWelcome();
    setLeaving(true);
    setTimeout(() => setOpen(false), 300);
  };

  if (!open) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="beta-title"
      aria-describedby="beta-text"
      className={cn(
        "fixed inset-0 z-[200] flex items-center justify-center bg-black/25 px-6 backdrop-blur-sm transition-opacity duration-300 dark:bg-black/45",
        leaving ? "opacity-0" : "opacity-100 motion-safe:animate-in motion-safe:fade-in-0"
      )}
    >
      <div
        className={cn(
          "glass w-full max-w-xs rounded-[2rem] px-6 pt-7 pb-5 text-center transition-[scale,opacity] duration-300",
          leaving
            ? "scale-90 opacity-0"
            : "motion-safe:animate-in motion-safe:zoom-in-75 motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.34,1.3,0.5,1)]"
        )}
      >
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-ios-orange/15 text-ios-orange">
          <Sparkles className="size-7" weight="fill" />
        </span>
        <h2 id="beta-title" className="mt-4 text-xl font-bold tracking-tight">
          Versión beta
        </h2>
        <p id="beta-text" className="mt-2 text-[15px] text-muted-foreground text-balance">
          La nueva interfaz todavía está en prueba y puede tener algún error. Si algo falla, vuelve a la clásica
          desde el menú de tu perfil.
        </p>
        <button
          type="button"
          autoFocus
          onClick={accept}
          className="mt-5 h-12 w-full rounded-2xl bg-primary text-base font-semibold text-primary-foreground transition-transform outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring"
        >
          Aceptar
        </button>
      </div>
    </div>
  );
}

export default WelcomeIntro;
