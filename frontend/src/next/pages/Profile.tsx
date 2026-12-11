import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type FormEvent } from "react";
import {
  Camera,
  CheckCircle2,
  CheckIcon,
  ChevronRight,
  KeyRound,
  LayoutGrid,
  LogOut,
  Moon,
  ShoppingCart,
  Sparkles,
  Sun,
  Trash2,
  TrendingUp,
} from "@/next/components/icons";
import { fieldInputClass, FormRow, FormSection, groupRowClass, IosSwitch, SheetIntro, SheetSubmit } from "@/next/components/ios-form";
import { getInitials } from "@/next/components/sale/SaleFormParts";
import { Button } from "@/next/components/ui/button";
import { Sheet, SheetContent } from "@/next/components/ui/sheet";
import { Skeleton } from "@/next/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { ACCENTS, getStoredAccent, setAccent } from "@/next/hooks/useAccent";
import { isMotionOff, isTopNav, setMotionOff, setTopNav } from "@/next/hooks/useMotion";
import { changePassword, getProfileStats, updateProfile } from "@/lib/api";
import { formatCurrency } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { ProfileStatsResponse, UpdateProfileRequest } from "@/types/api";
import { sanitizeDigitsInput, sanitizeTextInput } from "@/lib/inputs";

const AVATAR_SIZE = 256;

// Original one-liners, one per day, so the profile greets you with something new.
const DAILY_LINES = [
  "Cada cliente que vuelve es un 'gracias' sin palabras.",
  "Un buen saludo en la puerta también es parte del entrenamiento.",
  "Hoy alguien entra por primera vez. Que se sienta en casa.",
  "La constancia se nota: en el gym y detrás del mostrador.",
  "Una caja que cuadra es un día bien jugado.",
  "Pequeños detalles, clientes que se quedan.",
  "Detrás de cada renovación hay alguien que confió en ustedes.",
  "Hoy toca dar lo mejor, aunque sea lunes.",
  "Ordenar el stock también cuenta como cardio.",
  "Sonríe: alguien vino a cumplir su meta y tú lo ayudas.",
  "El equipo fuerte no solo levanta pesas.",
  "Una venta bien registrada hoy es un reporte claro mañana.",
];

/** Badges unlocked with what you registered this month. */
const ACHIEVEMENTS: { id: string; emoji: string; title: string; hint: string; goal: number; metric: "sales" | "attendances" }[] = [
  { id: "first", emoji: "🎯", title: "Primera venta", hint: "Registra 1 venta este mes", goal: 1, metric: "sales" },
  { id: "ten", emoji: "🔥", title: "En racha", hint: "10 ventas en el mes", goal: 10, metric: "sales" },
  { id: "fifty", emoji: "🏆", title: "Imparable", hint: "50 ventas en el mes", goal: 50, metric: "sales" },
  { id: "doors", emoji: "🚪", title: "Anfitrión", hint: "25 asistencias registradas", goal: 25, metric: "attendances" },
];

const memberSinceFormatter = new Intl.DateTimeFormat("es-PE", { month: "long", year: "numeric" });

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return { text: "Buenos días", emoji: "☀️" };
  if (hour < 19) return { text: "Buenas tardes", emoji: "👋" };
  return { text: "Buenas noches", emoji: "🌙" };
}

function dailyLine() {
  const start = new Date(new Date().getFullYear(), 0, 0);
  const dayOfYear = Math.floor((Date.now() - start.getTime()) / 86_400_000);
  return DAILY_LINES[dayOfYear % DAILY_LINES.length];
}

/** Crops the picture to a centered square and shrinks it to 256 px JPEG. */
function resizeImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = AVATAR_SIZE;
      canvas.height = AVATAR_SIZE;
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(url);
        reject(new Error("No se pudo leer la imagen"));
        return;
      }
      context.drawImage(
        image,
        (image.naturalWidth - side) / 2,
        (image.naturalHeight - side) / 2,
        side,
        side,
        0,
        0,
        AVATAR_SIZE,
        AVATAR_SIZE
      );
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen"));
    };
    image.src = url;
  });
}

function Profile({ isDark, onToggleTheme }: { isDark: boolean; onToggleTheme?: () => void }) {
  const { logout, user, updateCurrentUser, isImpersonating } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState(() => ({ name: user?.name ?? "", phone: user?.phone ?? "" }));
  const [avatar, setAvatar] = useState(user?.avatar ?? null);
  const [stats, setStats] = useState<ProfileStatsResponse | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [accent, setAccentState] = useState(getStoredAccent);
  const [motionOff, setMotionOffState] = useState(isMotionOff);
  const [topNav, setTopNavState] = useState(isTopNav);
  const [showPasswordSheet, setShowPasswordSheet] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ current: "", next: "", repeat: "" });
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const handleUnauthorized = useCallback(() => {
    logout();
  }, [logout]);

  useEffect(() => {
    let canceled = false;
    getProfileStats(handleUnauthorized)
      .then((response) => {
        if (!canceled) setStats(response);
      })
      .catch(() => {
        if (!canceled) setStats(null);
      })
      .finally(() => {
        if (!canceled) setIsLoadingStats(false);
      });
    return () => {
      canceled = true;
    };
  }, [handleUnauthorized]);

  const hello = useMemo(greeting, []);
  const line = useMemo(dailyLine, []);
  const displayName = form.name.trim() || user?.name || user?.username || "Usuario";
  const firstName = displayName.split(" ")[0];
  const createdAt = user?.createdAt ? new Date(user.createdAt) : null;
  const memberSince =
    createdAt && !Number.isNaN(createdAt.getTime()) ? memberSinceFormatter.format(createdAt) : null;

  const isDirty =
    form.name.trim() !== (user?.name ?? "").trim() ||
    form.phone.trim() !== (user?.phone ?? "").trim() ||
    (avatar ?? null) !== (user?.avatar ?? null);

  const save = async (next: Partial<UpdateProfileRequest> = {}) => {
    const payload: UpdateProfileRequest = {
      name: (next.name ?? form.name).trim(),
      phone: (next.phone ?? form.phone).trim(),
      avatar: next.avatar !== undefined ? next.avatar : avatar,
    };
    if (!payload.name) {
      setMessage({ error: true, text: "Escribe tu nombre" });
      return;
    }
    setIsSaving(true);
    setMessage(null);
    try {
      const result = await updateProfile(payload, handleUnauthorized);
      if (result.user) updateCurrentUser(result.user, result.token);
      setMessage({ error: false, text: "Guardado ✓" });
    } catch (err) {
      setMessage({ error: true, text: err instanceof Error ? err.message : "No se pudo guardar" });
    } finally {
      setIsSaving(false);
    }
  };

  const closePasswordSheet = () => {
    setShowPasswordSheet(false);
    setPasswordForm({ current: "", next: "", repeat: "" });
    setPasswordError(null);
  };

  const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (passwordForm.next.length < 6) {
      setPasswordError("La nueva contraseña debe tener al menos 6 caracteres");
      return;
    }
    if (passwordForm.next !== passwordForm.repeat) {
      setPasswordError("Las contraseñas nuevas no coinciden");
      return;
    }
    setIsChangingPassword(true);
    setPasswordError(null);
    try {
      await changePassword({ currentPassword: passwordForm.current, newPassword: passwordForm.next }, handleUnauthorized);
      closePasswordSheet();
      setMessage({ error: false, text: "Contraseña actualizada ✓" });
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : "No se pudo cambiar la contraseña");
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handlePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await resizeImage(file);
      setAvatar(dataUrl);
      // The photo is saved right away, like changing it on the iPhone.
      await save({ avatar: dataUrl });
    } catch (err) {
      setMessage({ error: true, text: err instanceof Error ? err.message : "No se pudo usar esa foto" });
    }
  };

  const removePhoto = async () => {
    setAvatar(null);
    await save({ avatar: null });
  };

  const chooseAccent = (id: string) => {
    setAccentState(id);
    setAccent(id);
  };

  const metricValue = (metric: "sales" | "attendances") =>
    metric === "sales" ? Number(stats?.salesThisMonth ?? 0) : Number(stats?.attendancesThisMonth ?? 0);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 sm:gap-6 top-nav:mt-8">
      {/* Cover + photo */}
      <section className="relative overflow-hidden rounded-[2rem] bg-card shadow-soft">
        <div
          className="h-28 bg-gradient-to-br from-primary via-primary/70 to-primary/30 sm:h-32"
          aria-hidden="true"
        >
          <span className="absolute top-4 right-5 text-3xl opacity-90 motion-safe:animate-bounce [animation-duration:2.4s]">
            {hello.emoji}
          </span>
        </div>
        <div className="flex flex-col items-center px-5 pb-6 text-center">
          <div className="relative -mt-14">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={isSaving}
              aria-label="Cambiar foto de perfil"
              className="group relative block size-28 overflow-hidden rounded-full bg-card ring-4 ring-card transition-transform outline-none active:scale-95 focus-visible:ring-primary"
            >
              {avatar ? (
                <img src={avatar} alt="" className="size-full object-cover" />
              ) : (
                <span className="flex size-full items-center justify-center bg-primary/12 text-3xl font-semibold text-primary">
                  {getInitials(displayName)}
                </span>
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white opacity-0 transition-opacity group-hover:opacity-100">
                <Camera className="size-7" weight="fill" />
              </span>
            </button>
            <span
              className="pointer-events-none absolute right-0 bottom-1 flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-card"
              aria-hidden="true"
            >
              <Camera className="size-4.5" weight="fill" />
            </span>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
          </div>

          <p className="mt-3 text-sm text-muted-foreground">
            {hello.text}, {firstName}
          </p>
          <h2 className="text-2xl font-bold tracking-tight">{displayName}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            @{user?.username}
          </p>
          {memberSince && (
            <p className="mt-2 rounded-full bg-primary/10 px-3 py-1 text-[13px] font-medium text-primary">
              En el equipo desde {memberSince}
            </p>
          )}
          <p className="mt-4 max-w-sm text-[15px] text-balance text-muted-foreground italic">“{line}”</p>
        </div>
      </section>

      {/* Your month */}
      <section aria-label="Tu actividad" className="space-y-2">
        <h3 className="px-4 text-[13px] font-medium uppercase tracking-wide text-muted-foreground">Tu actividad</h3>
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Hoy", icon: ShoppingCart, value: stats?.salesToday ?? 0, hint: "ventas" },
            { label: "Este mes", icon: TrendingUp, value: stats?.salesThisMonth ?? 0, hint: formatCurrency(stats?.amountThisMonth ?? 0) },
            { label: "Asistencias", icon: CheckCircle2, value: stats?.attendancesThisMonth ?? 0, hint: "este mes" },
          ].map(({ label, icon: Icon, value, hint }) => (
            <div key={label} className="min-w-0 rounded-3xl bg-card p-4 shadow-soft">
              <p className="flex items-center gap-1 truncate text-[13px] font-medium text-muted-foreground">
                <Icon className="size-3.5 shrink-0" />
                {label}
              </p>
              {isLoadingStats ? (
                <Skeleton className="mt-2 h-7 w-12 rounded-lg" />
              ) : (
                <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums">{value}</p>
              )}
              <p className="truncate text-[12px] text-muted-foreground tabular-nums">{hint}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Achievements */}
      <section aria-label="Logros del mes" className="space-y-2">
        <h3 className="flex items-center gap-1.5 px-4 text-[13px] font-medium uppercase tracking-wide text-muted-foreground">
          <Sparkles className="size-4" />
          Logros del mes
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {ACHIEVEMENTS.map((achievement) => {
            const current = metricValue(achievement.metric);
            const unlocked = !isLoadingStats && current >= achievement.goal;
            const progress = Math.min(100, Math.round((current / achievement.goal) * 100));
            return (
              <div
                key={achievement.id}
                className={cn(
                  "flex flex-col items-center rounded-3xl bg-card p-4 text-center shadow-soft transition-transform",
                  unlocked && "motion-safe:hover:-rotate-2 motion-safe:hover:scale-[1.03]"
                )}
              >
                <span
                  className={cn(
                    "flex size-14 items-center justify-center rounded-full text-3xl transition-[filter,opacity]",
                    unlocked ? "bg-primary/12" : "bg-foreground/5 opacity-50 grayscale"
                  )}
                  aria-hidden="true"
                >
                  {achievement.emoji}
                </span>
                <p className={cn("mt-2 text-sm font-semibold", !unlocked && "text-muted-foreground")}>
                  {achievement.title}
                </p>
                <p className="text-[12px] text-muted-foreground">
                  {unlocked ? "¡Desbloqueado!" : achievement.hint}
                </p>
                {!unlocked && (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-foreground/6">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Personal data */}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        className="space-y-5"
      >
        <FormSection
          title="Tus datos"
          footer={
            message ? (
              <span className={message.error ? "text-destructive" : "text-ios-green"} role="status">
                {message.text}
              </span>
            ) : (
              "Tu nombre aparece en las ventas y asistencias que registras."
            )
          }
        >
          <FormRow label="Nombre" htmlFor="profileName">
            <input
              id="profileName"
              className={fieldInputClass}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: sanitizeTextInput(event.target.value) })}
              placeholder="Tu nombre"
              autoComplete="name"
              required
            />
          </FormRow>
          <FormRow label="Celular" htmlFor="profilePhone">
            <input
              id="profilePhone"
              type="tel"
              inputMode="numeric"
              maxLength={9}
              className={fieldInputClass}
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: sanitizeDigitsInput(event.target.value, 9) })}
              placeholder="9 dígitos"
              autoComplete="tel"
            />
          </FormRow>
          <div className="flex min-h-12 items-center gap-3 px-4 text-base">
            <span className="flex-1">Usuario</span>
            <span className="text-muted-foreground">@{user?.username}</span>
          </div>
          {avatar && (
            <button type="button" className={cn(groupRowClass, "text-destructive")} onClick={removePhoto}>
              <Trash2 className="size-5" />
              Quitar foto
            </button>
          )}
        </FormSection>

        {isDirty && (
          <Button type="submit" disabled={isSaving} className="h-12 w-full rounded-2xl text-base animate-in fade-in-0 slide-in-from-bottom-2">
            {isSaving ? "Guardando..." : "Guardar cambios"}
          </Button>
        )}
      </form>

      {/* Look */}
      <section aria-label="Apariencia" className="space-y-1.5">
        <h3 className="px-4 text-[13px] font-medium uppercase tracking-wide text-muted-foreground">Apariencia</h3>
        <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card shadow-soft">
          <div className="px-4 py-3">
            <p className="text-base">Color de la app</p>
            <div className="mt-3 flex flex-wrap gap-3" role="radiogroup" aria-label="Color de la app">
              {ACCENTS.map((option) => {
                const selected = accent === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={option.label}
                    title={option.label}
                    onClick={() => chooseAccent(option.id)}
                    className={cn(
                      "flex size-10 items-center justify-center rounded-full text-white transition-transform duration-300 ease-[cubic-bezier(0.34,1.45,0.5,1)] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-90",
                      selected && "scale-110 ring-2 ring-offset-2 ring-offset-card"
                    )}
                    style={{ backgroundColor: option.swatch, "--tw-ring-color": option.swatch } as CSSProperties}
                  >
                    {selected && <CheckIcon className="size-5" weight="bold" />}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[13px] text-muted-foreground">Solo cambia en este dispositivo.</p>
          </div>
          {onToggleTheme && (
            <div className="flex min-h-12 items-center gap-3 px-4 text-base">
              {isDark ? <Moon className="size-5 text-muted-foreground" /> : <Sun className="size-5 text-muted-foreground" />}
              <span className="flex-1">Modo oscuro</span>
              <IosSwitch checked={isDark} onChange={onToggleTheme} label="Modo oscuro" />
            </div>
          )}
          <div className="hidden min-h-12 items-center gap-3 px-4 py-2 text-base tablet-land:flex">
            <LayoutGrid className="size-5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block">Barra superior</span>
              <span className="block text-[13px] text-muted-foreground">
                Secciones flotando arriba en vez de al costado
              </span>
            </span>
            <IosSwitch
              checked={topNav}
              label="Barra superior"
              onChange={(on) => {
                setTopNavState(on);
                setTopNav(on);
              }}
            />
          </div>
          <div className="flex min-h-12 items-center gap-3 px-4 text-base">
            <Sparkles className="size-5 text-muted-foreground" />
            <span className="flex-1">Desactivar animaciones</span>
            <IosSwitch
              checked={motionOff}
              label="Desactivar animaciones"
              onChange={(off) => {
                setMotionOffState(off);
                setMotionOff(off);
              }}
            />
          </div>
        </div>
      </section>

      {/* Not while a sudo is acting as this person: it would change the real owner's password. */}
      {!isImpersonating && (
        <section aria-label="Seguridad" className="space-y-1.5">
          <h3 className="px-4 text-[13px] font-medium uppercase tracking-wide text-muted-foreground">Seguridad</h3>
          <div className="overflow-hidden rounded-2xl bg-card shadow-soft">
            <button type="button" className={groupRowClass} onClick={() => setShowPasswordSheet(true)}>
              <KeyRound className="size-5 text-muted-foreground" />
              <span className="flex-1">Cambiar contraseña</span>
              <ChevronRight className="size-4 text-muted-foreground/70" weight="bold" />
            </button>
          </div>
        </section>
      )}

      <Sheet open={showPasswordSheet} onOpenChange={(open) => !open && closePasswordSheet()}>
        <SheetContent presentation="card">
          <SheetIntro
            icon={KeyRound}
            tintClass="bg-primary/12 text-primary"
            title="Cambiar contraseña"
            description="Escribe la actual y elige una nueva."
          />
          <form onSubmit={handlePasswordSubmit} className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
            <FormSection footer="Mínimo 6 caracteres.">
              <FormRow label="Actual" htmlFor="currentPassword">
                <input
                  id="currentPassword"
                  type="password"
                  className={fieldInputClass}
                  value={passwordForm.current}
                  onChange={(event) => setPasswordForm({ ...passwordForm, current: event.target.value })}
                  autoComplete="current-password"
                  placeholder="Tu contraseña"
                  required
                />
              </FormRow>
              <FormRow label="Nueva" htmlFor="newPassword">
                <input
                  id="newPassword"
                  type="password"
                  className={fieldInputClass}
                  value={passwordForm.next}
                  onChange={(event) => setPasswordForm({ ...passwordForm, next: event.target.value })}
                  autoComplete="new-password"
                  placeholder="Nueva contraseña"
                  required
                />
              </FormRow>
              <FormRow label="Repetir" htmlFor="repeatPassword">
                <input
                  id="repeatPassword"
                  type="password"
                  className={fieldInputClass}
                  value={passwordForm.repeat}
                  onChange={(event) => setPasswordForm({ ...passwordForm, repeat: event.target.value })}
                  autoComplete="new-password"
                  placeholder="Otra vez"
                  required
                />
              </FormRow>
            </FormSection>
            <SheetSubmit error={passwordError} disabled={isChangingPassword}>
              {isChangingPassword ? "Guardando..." : "Cambiar contraseña"}
            </SheetSubmit>
          </form>
        </SheetContent>
      </Sheet>

      {!isImpersonating && (
        <div className="overflow-hidden rounded-2xl bg-card shadow-soft">
          <button type="button" className={cn(groupRowClass, "justify-center text-destructive")} onClick={logout}>
            <LogOut className="size-5" />
            Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}

export default Profile;
