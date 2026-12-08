import { useEffect, useState } from "react";
import { Clock, Sparkles } from "lucide-react";
import { CLASSIC_RETIRES_AT, CLASSIC_RETIRES_LABEL, switchUiMode, UI_MODES } from "@/ui-mode";

/** Milliseconds left until the classic interface is retired, ticking every second. */
function useRemaining() {
  const [remaining, setRemaining] = useState(() => CLASSIC_RETIRES_AT - Date.now());
  useEffect(() => {
    const timer = setInterval(() => setRemaining(CLASSIC_RETIRES_AT - Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return remaining;
}

function formatRemaining(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
}

/**
 * Countdown strip pinned to the top of the classic interface (the header sits right under it,
 * see `--retire-bar`). When the time is up, the blocking notice takes over.
 */
export function RetirementBanner() {
  const remaining = useRemaining();

  useEffect(() => {
    document.documentElement.style.setProperty("--retire-bar", "2.5rem");
    return () => document.documentElement.style.removeProperty("--retire-bar");
  }, []);

  if (remaining <= 0) return null;

  return (
    <div className="retire-bar sticky top-0 z-30 flex h-10 shrink-0 items-center justify-center gap-2 px-3 text-[13px] text-neutral-800 dark:text-neutral-100">
      <Clock className="size-4 shrink-0 text-[#0066d6] dark:text-[#55aaff]" />
      <span className="min-w-0 truncate">
        <span className="hidden sm:inline">La interfaz clásica se retira {CLASSIC_RETIRES_LABEL} · quedan </span>
        <span className="sm:hidden">Clásica se retira en </span>
        <strong className="font-semibold tabular-nums">{formatRemaining(remaining)}</strong>
      </span>
      <button
        type="button"
        onClick={() => switchUiMode(UI_MODES.next)}
        className="ml-1 h-7 shrink-0 rounded-full bg-[#0066d6] px-3 text-[12px] font-semibold text-white outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-[#0066d6] focus-visible:ring-offset-1 dark:bg-[#55aaff] dark:text-[#001a33]"
      >
        Cambiar ahora
      </button>
    </div>
  );
}

/**
 * Shown when the deadline passes while someone still has the classic interface open.
 * It does not reload by itself (nobody loses a half-made sale); it just asks to move over.
 */
export function RetirementNotice() {
  const remaining = useRemaining();
  if (remaining > 0) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center px-6">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[3px] dark:bg-black/50" />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="retired-title"
        aria-describedby="retired-text"
        className="promo-glass relative w-full max-w-xs rounded-[2rem] px-6 pt-7 pb-6 text-center text-neutral-900 dark:text-white"
      >
        <span className="mx-auto flex size-14 items-center justify-center rounded-full border border-white/60 bg-white/50 text-[#0066d6] shadow-[inset_0_1px_0_rgb(255_255_255/0.9)] dark:border-white/15 dark:bg-white/10 dark:text-[#55aaff]">
          <Sparkles className="size-7" />
        </span>
        <h2 id="retired-title" className="mt-4 text-xl font-bold tracking-tight">
          Ya estamos en la nueva interfaz
        </h2>
        <p id="retired-text" className="mt-2 text-[15px] text-balance text-neutral-600 dark:text-neutral-300">
          La interfaz clásica ya no está disponible. Tus datos y tus funciones son los mismos.
        </p>
        <button
          type="button"
          autoFocus
          onClick={() => switchUiMode(UI_MODES.next)}
          className="promo-glass-button mt-5 h-12 w-full rounded-full text-base font-semibold text-white outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-[#0066d6] focus-visible:ring-offset-2 dark:text-[#001a33]"
        >
          Ir a la nueva interfaz
        </button>
      </div>
    </div>
  );
}
