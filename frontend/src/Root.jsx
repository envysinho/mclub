import { Component, lazy, Suspense, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import PresenceBeacon from "@/PresenceBeacon";
import { getUiMode, isClassicRetired, switchUiMode, UI_MODES } from "@/ui-mode";

const ClassicApp = lazy(() => import("@/classic/index.jsx"));
const NextApp = lazy(() => import("@/next/index.jsx"));
const Login = lazy(() => import("@/next/login.jsx"));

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
      <div className="boot-brand">M Club Gym</div>
      <div className="boot-bar">
        <div className="boot-bar-fill" />
      </div>
    </div>
  );
}

/** Instead of a blank page when something breaks: show the error and a way back to the classic interface. */
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Error en la interfaz", error, info?.componentStack);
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
          onClick={() => (isClassicRetired() ? window.location.reload() : switchUiMode(UI_MODES.classic))}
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
          {isClassicRetired() ? "Recargar" : "Volver a la interfaz clásica"}
        </button>
      </div>
    );
  }
}

// Each interface ships its own global stylesheet (tokens, base styles). Once one has been
// loaded in this page, mounting the other would mix both, so we reload instead.
let mountedStyles = null;

function Root() {
  const { isAuthenticated } = useAuth();
  // The login screen uses the new interface's styles.
  const target = isAuthenticated ? getUiMode() : UI_MODES.next;
  const needsReload = mountedStyles !== null && mountedStyles !== target;

  useEffect(() => {
    if (needsReload) {
      window.location.reload();
    }
  }, [needsReload]);

  if (needsReload) {
    return <LoadingScreen />;
  }
  mountedStyles = target;

  return (
    <ErrorBoundary>
      {isAuthenticated && <PresenceBeacon />}
      <Suspense fallback={<LoadingScreen />}>
        {!isAuthenticated ? <Login /> : target === UI_MODES.next ? <NextApp /> : <ClassicApp />}
      </Suspense>
    </ErrorBoundary>
  );
}

export default Root;
