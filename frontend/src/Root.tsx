import { Component, lazy, Suspense, type ErrorInfo, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import PresenceBeacon from "@/PresenceBeacon";

const NextApp = lazy(() => import("@/next/index"));
const Login = lazy(() => import("@/next/login"));

function readTheme() {
  try {
    return localStorage.getItem("gym-theme") === "dark" ? "dark" : undefined;
  } catch {
    return undefined;
  }
}

// Loader shown while an interface chunk downloads or while switching interfaces: a bar that fills.
// Its styles live in index.html (`.boot-*`) so it works before any interface stylesheet loads.
function LoadingScreen() {
  return (
    <div className="boot-loader" data-theme={readTheme()} role="status" aria-label="Cargando">
      <div className="boot-bar">
        <div className="boot-bar-fill" />
      </div>
    </div>
  );
}

/** Instead of a blank page when something breaks: show the error and a way to reload. */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Error en la interfaz", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="boot-loader" data-theme={readTheme()} role="alert" style={{ padding: 24, textAlign: "center" }}>
        <div className="boot-brand">Algo salió mal</div>
        <p style={{ maxWidth: 420, margin: 0, fontSize: 14, color: "var(--boot-muted)", wordBreak: "break-word" }}>
          {String(this.state.error?.message ?? this.state.error)}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            border: 0,
            borderRadius: 999,
            padding: "10px 18px",
            background: "var(--boot-fill)",
            color: "#fff",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Recargar
        </button>
      </div>
    );
  }
}

function Root() {
  const { isAuthenticated } = useAuth();

  return (
    <ErrorBoundary>
      {isAuthenticated && <PresenceBeacon />}
      <Suspense fallback={<LoadingScreen />}>{isAuthenticated ? <NextApp /> : <Login />}</Suspense>
    </ErrorBoundary>
  );
}

export default Root;
