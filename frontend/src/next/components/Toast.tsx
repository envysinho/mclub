import { useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "@/next/components/icons";
import { cn } from "@/lib/utils";

const EVENT = "gym-toast";
const VISIBLE_MS = 1800;

type ToastDetail = { text: string; id: number };

/** Shows a short glass notice at the top ("Token copiado"). Callable from anywhere. */
export function showToast(text: string) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { text, id: Date.now() } }));
}

/** Copies text and confirms with a toast; returns whether it worked. */
export async function copyWithToast(text: string, message = "Copiado al portapapeles") {
  try {
    await navigator.clipboard.writeText(text);
    showToast(message);
    navigator.vibrate?.(10);
    return true;
  } catch {
    showToast("No se pudo copiar");
    return false;
  }
}

/** Mounted once in the app: drops in from the top with a spring and leaves by itself. */
export function ToastHost() {
  const [toast, setToast] = useState<ToastDetail | null>(null);
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const onToast = (event: Event) => {
      clearTimeout(timerRef.current);
      setToast((event as CustomEvent<ToastDetail>).detail);
      setVisible(true);
      timerRef.current = setTimeout(() => setVisible(false), VISIBLE_MS);
    };
    window.addEventListener(EVENT, onToast);
    return () => {
      window.removeEventListener(EVENT, onToast);
      clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[max(env(safe-area-inset-top),0.75rem)] z-[100] flex justify-center px-4"
    >
      {toast && (
        <div
          key={toast.id}
          className={cn(
            "glass flex max-w-md items-center gap-2 rounded-full py-2.5 pr-5 pl-3.5 text-[15px] font-medium text-foreground transition-[translate,scale,opacity]",
            visible
              ? "translate-y-0 scale-100 opacity-100 duration-[480ms] ease-[cubic-bezier(0.34,1.4,0.5,1)] motion-safe:animate-in motion-safe:slide-in-from-top-6 motion-safe:zoom-in-75"
              : "-translate-y-4 scale-90 opacity-0 duration-200 ease-in"
          )}
        >
          <CheckCircle2 className="size-5 shrink-0 text-ios-green" weight="fill" />
          {toast.text}
        </div>
      )}
    </div>
  );
}
