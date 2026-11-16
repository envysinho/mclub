import { lazy, Suspense, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { getUiMode, UI_MODES } from "@/ui-mode";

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

// Loader shown while an interface chunk downloads or while switching interfaces.
// Its styles live in index.html (`.boot-*`) so it works before any interface stylesheet loads.
function LoadingScreen() {
  return (
    <div className="boot-loader" data-theme={readTheme()} role="status" aria-label="Cargando">
      <div className="boot-lift" aria-hidden="true">
        <svg className="boot-dumbbell" viewBox="0 0 96 36" fill="currentColor">
          <rect x="4" y="9" width="7" height="18" rx="2.5" />
          <rect x="12" y="3" width="9" height="30" rx="3" />
          <rect x="21" y="15" width="54" height="6" rx="3" />
          <rect x="75" y="3" width="9" height="30" rx="3" />
          <rect x="85" y="9" width="7" height="18" rx="2.5" />
        </svg>
        <div className="boot-shadow" />
      </div>
      <div className="boot-brand">M Club Gym</div>
      <div className="boot-bar">
        <div className="boot-bar-fill" />
      </div>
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
    return <LoadingScreen />;
  }
  mountedStyles = target;

  return (
    <Suspense fallback={<LoadingScreen />}>
      {!isAuthenticated ? <Login /> : target === UI_MODES.next ? <NextApp /> : <ClassicApp />}
    </Suspense>
  );
}

export default Root;
