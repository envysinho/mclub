import { lazy, Suspense, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { getUiMode, UI_MODES } from "@/ui-mode";

const ClassicApp = lazy(() => import("@/classic/index.jsx"));
const NextApp = lazy(() => import("@/next/index.jsx"));
const Login = lazy(() => import("@/next/login.jsx"));

// Neutral, style-independent loader (no stylesheet may be loaded yet).
function LoadingScreen() {
  return (
    <div
      role="status"
      aria-label="Cargando"
      style={{ minHeight: "100svh", display: "grid", placeItems: "center", fontFamily: "system-ui, sans-serif", color: "#8a8f96" }}
    >
      Cargando…
    </div>
  );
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
    return null;
  }
  mountedStyles = target;

  return (
    <Suspense fallback={<LoadingScreen />}>
      {!isAuthenticated ? <Login /> : target === UI_MODES.next ? <NextApp /> : <ClassicApp />}
    </Suspense>
  );
}

export default Root;
