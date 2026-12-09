import { useState, type ComponentProps, type FormEvent } from "react";
import { Eye, EyeSlash, LockKey, UserCircle } from "@phosphor-icons/react";
import { useAuth } from "@/contexts/AuthContext";
import { DevMark } from "@/next/components/DevMark";

// The dot each browser draws in a password field, so the fading copy matches it exactly:
// Firefox (and Zen, Librewolf...) uses a black circle, Chromium and Safari a bullet.
const BULLET = typeof navigator !== "undefined" && /firefox/i.test(navigator.userAgent) ? "\u25CF" : "\u2022";

/**
 * Input whose newly typed characters fade in. The real input keeps the caret, selection and
 * autofill; while characters are fading, a copy of the text (dots for a password) is drawn
 * on top and the input's own text is hidden. Any edit that is not typing at the end
 * (paste in the middle, delete, IME, overflowing text) just shows the input as is.
 */
type FadeInputProps = Omit<ComponentProps<"input">, "value" | "onChange"> & {
  value: string;
  onValueChange: (value: string) => void;
  masked?: boolean;
};

function FadeInput({ value, onValueChange, masked = false, ...inputProps }: FadeInputProps) {
  // Index of the first character still fading in; null when nothing is animating.
  const [fadeFrom, setFadeFrom] = useState<number | null>(null);
  const shown = masked ? BULLET.repeat(value.length) : value;

  return (
    <span className="login-entry relative flex min-w-0 flex-1 items-center">
      <input
        {...inputProps}
        className="h-14 min-w-0 flex-1 bg-transparent text-base font-bold text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground"
        value={value}
        onChange={(event) => {
          const input = event.currentTarget;
          const next = input.value;
          const append = next.length > value.length && next.startsWith(value) &&
            !(event.nativeEvent as InputEvent).isComposing && input.selectionEnd === next.length &&
            input.scrollWidth <= input.clientWidth;
          setFadeFrom((from) => (append ? from ?? value.length : null));
          onValueChange(next);
        }}
        onBlur={() => setFadeFrom(null)}
        onScroll={() => setFadeFrom(null)}
        onSelect={({ currentTarget }) => {
          if (currentTarget.selectionStart !== currentTarget.value.length) setFadeFrom(null);
        }}
      />
      {fadeFrom !== null && fadeFrom < shown.length && (
        <span aria-hidden="true" className="login-entry-display pointer-events-none absolute inset-x-0 overflow-hidden whitespace-pre text-base font-bold text-foreground">
          {shown.slice(0, fadeFrom)}
          {Array.from(shown.slice(fadeFrom), (char, offset) => {
            const index = fadeFrom + offset;
            const isLast = index === shown.length - 1;
            return (
              <span key={index} className="login-entry-character"
                onAnimationEnd={isLast ? () => setFadeFrom(null) : undefined}>
                {char}
              </span>
            );
          })}
        </span>
      )}
    </span>
  );
}

function Login() {
  const { login, error: authError } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await login({ username, password });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Error al iniciar sesión";
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayError = error ?? authError;
  const hasError = Boolean(displayError);

  return (
    <main className="login-background grid grid-cols-1 min-h-svh place-items-center bg-background px-4 py-8">
      <div aria-hidden="true" className="login-aurora"><span /><span /><span /></div>
      <section aria-labelledby="login-heading" className="min-w-0 w-full max-w-sm px-1 text-foreground">
        <header className="mb-9 flex flex-col items-center text-center">
          <h1 id="login-heading" className="text-4xl font-semibold tracking-tight">Iniciar sesión</h1>
        </header>
        <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
          <div className="login-card glass overflow-hidden rounded-3xl">
            <label className="login-row flex min-h-16 items-center gap-3 px-4">
              <UserCircle size={24} aria-hidden="true" className="shrink-0 text-muted-foreground" />
              <span className="sr-only">Usuario</span>
              <FadeInput
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                aria-describedby={hasError ? "login-error" : undefined}
                placeholder="Usuario"
                value={username}
                onValueChange={setUsername}
                aria-invalid={hasError}
                disabled={isSubmitting}
              />
            </label>
            <div className="login-row flex min-h-16 items-center gap-2 pr-2">
              <label className="flex min-w-0 flex-1 items-center gap-3 pl-4">
                <LockKey size={24} aria-hidden="true" className="shrink-0 text-muted-foreground" />
                <span className="sr-only">Contraseña</span>
                <FadeInput
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  masked={!showPassword}
                  autoComplete="current-password"
                  aria-describedby={hasError ? "login-error" : undefined}
                  placeholder="Contraseña"
                  value={password}
                  onValueChange={setPassword}
                  aria-invalid={hasError}
                  disabled={isSubmitting}
                />
              </label>
              <button type="button" aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? <EyeSlash size={21} /> : <Eye size={21} />}
              </button>
            </div>
          </div>

          {displayError && (
            <p id="login-error" className="text-sm text-destructive" role="alert">
              {displayError}
            </p>
          )}

          <button type="submit" className="login-cta mt-1 min-h-12 w-full rounded-full text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60" disabled={isSubmitting}>
            {isSubmitting ? "Ingresando..." : "Ingresar"}
          </button>
        </form>
        <footer className="mt-12 flex flex-col items-center gap-1.5 text-muted-foreground/70">
          <span className="text-[11px]">Desarrollado por</span>
          <DevMark className="h-6 w-auto" />
        </footer>
      </section>
    </main>
  );
}

export default Login;
