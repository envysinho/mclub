import { useState } from "react";
import { Eye, EyeSlash, LockKey, UserCircle } from "@phosphor-icons/react";
import { useAuth } from "@/contexts/AuthContext";

function Login() {
  const { login, error: authError } = useAuth();
  const [username, setUsername] = useState("");
  const [animatedFrom, setAnimatedFrom] = useState(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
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
      <section aria-labelledby="login-heading" className="min-w-0 w-full max-w-sm px-1 text-foreground">
        <header className="mb-9 flex flex-col items-center text-center">
          <p className="mb-1 text-sm font-semibold text-muted-foreground">M Club Gym</p>
          <h1 id="login-heading" className="text-4xl font-semibold tracking-tight">Iniciar sesión</h1>
        </header>
        <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
          <div className="glass-sheet overflow-hidden rounded-3xl">
            <label className="flex min-h-16 items-center gap-3 px-4 focus-within:bg-primary/10 focus-within:text-primary">
              <UserCircle size={24} aria-hidden="true" className="shrink-0 text-muted-foreground" />
              <span className="sr-only">Usuario</span>
              <span className="login-entry relative flex min-w-0 flex-1 items-center">
                <input
                  className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-describedby={hasError ? "login-error" : undefined}
                  placeholder="Usuario"
                  value={username}
                  onChange={(event) => {
                    const input = event.currentTarget;
                    const next = input.value;
                    const append = next.length > username.length && next.startsWith(username);
                    setAnimatedFrom(append && !event.nativeEvent.isComposing &&
                      input.selectionEnd === next.length && input.scrollWidth <= input.clientWidth
                      ? username.length : null);
                    setUsername(next);
                  }}
                  onBlur={() => setAnimatedFrom(null)}
                  onScroll={() => setAnimatedFrom(null)}
                  onSelect={({ currentTarget }) => {
                    if (currentTarget.selectionStart !== currentTarget.value.length) setAnimatedFrom(null);
                  }}
                  aria-invalid={hasError}
                  disabled={isSubmitting}
                />
                {animatedFrom !== null && (
                  <span aria-hidden="true" className="login-entry-display pointer-events-none absolute inset-x-0 overflow-hidden whitespace-pre text-base">
                    {username.slice(0, animatedFrom)}
                    <span key={username.length} className="login-entry-character" onAnimationEnd={() => setAnimatedFrom(null)}>
                      {username.slice(animatedFrom)}
                    </span>
                  </span>
                )}
              </span>
            </label>
            <div className="relative flex min-h-16 items-center gap-2 pr-2 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-foreground/10 focus-within:bg-primary/10 focus-within:text-primary">
              <label className="flex min-w-0 flex-1 items-center gap-3 pl-4">
                <LockKey size={24} aria-hidden="true" className="shrink-0 text-muted-foreground" />
                <span className="sr-only">Contraseña</span>
                <input
                  className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  aria-describedby={hasError ? "login-error" : undefined}
                  placeholder="Contraseña"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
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

          <button type="submit" className="glass-tint mt-1 min-h-12 w-full rounded-full font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60" disabled={isSubmitting}>
            {isSubmitting ? "Ingresando..." : "Ingresar"}
          </button>
        </form>
      </section>
    </main>
  );
}

export default Login;
