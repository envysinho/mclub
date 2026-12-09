import { Pencil, Trash2 } from "@/next/components/icons";
import { cn } from "@/lib/utils";
import { isDarkTone, type Tone } from "@/lib/tones";

/**
 * Round edit/delete buttons. Pass `tone` when placed on a tonal card so contrast adapts;
 * omit it for plain rows. `name` feeds the accessible labels ("Editar Mensual").
 */
type ItemActionsProps = {
  name: string;
  noun: string;
  tone?: Tone;
  onEdit?: () => void;
  onDelete?: () => void;
};

function ItemActions({ name, noun, tone, onEdit, onDelete }: ItemActionsProps) {
  const dark = tone ? isDarkTone(tone) : false;
  const base =
    "inline-flex size-9 items-center justify-center rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Editar ${name}`}
          title={`Editar ${noun}`}
          className={cn(
            base,
            tone
              ? dark
                ? "bg-white text-neutral-900 hover:bg-white/90"
                : "bg-card text-foreground shadow-xs hover:bg-card/80"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          <Pencil className="size-4" />
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Eliminar ${name}`}
          title={`Eliminar ${noun}`}
          className={cn(
            base,
            tone
              ? dark
                ? "bg-white/15 text-white hover:bg-red-500/80"
                : "bg-foreground/5 text-foreground/70 hover:bg-destructive/15 hover:text-destructive"
              : "text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          )}
        >
          <Trash2 className="size-4" />
        </button>
      )}
    </div>
  );
}

export default ItemActions;
