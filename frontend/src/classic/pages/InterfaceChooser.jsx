import { Check, Sparkles } from "lucide-react";
import InterfacePreview from "@/classic/components/InterfacePreview";
import { Button } from "@/classic/components/ui/button";
import { switchUiMode, UI_MODES } from "@/ui-mode";

const NEW_INTERFACE_HIGHLIGHTS = [
  "Diseño más limpio, claro u oscuro",
  "Venta rápida a pantalla completa en el celular",
  "Estado de membresía con colores: activa, por vencer, vencida",
  "Las mismas funciones y los mismos datos de siempre",
];

function InterfaceChooser() {
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border bg-card p-4 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-primary/10 p-2 text-primary">
            <Sparkles className="size-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold sm:text-xl">Elige tu interfaz</h2>
            <p className="text-sm text-muted-foreground">
              Puedes cambiar cuando quieras. Tus datos no cambian, solo la forma de verlos.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5">
          <InterfacePreview variant="classic" />
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">Clásica</h3>
              <p className="text-sm text-muted-foreground">La que usas actualmente.</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs text-muted-foreground">
              <Check className="size-3.5" />
              En uso
            </span>
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-xl border border-primary/40 bg-card p-4 ring-1 ring-primary/20 sm:p-5">
          <InterfacePreview variant="next" />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">Nueva</h3>
              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                Beta
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Todavía está en prueba: si algo no funciona, vuelve a la clásica desde el menú de tu perfil.
            </p>
            <ul className="mt-2 space-y-1.5">
              {NEW_INTERFACE_HIGHLIGHTS.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <Button className="mt-auto w-full" onClick={() => switchUiMode(UI_MODES.next)}>
            <Sparkles />
            Usar la nueva interfaz
          </Button>
        </section>
      </div>
    </div>
  );
}

export default InterfaceChooser;
