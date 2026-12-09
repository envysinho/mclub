import { useEffect, useRef } from "react";
import { sendHeartbeat, sendOffline } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

// Short enough that "online" (90 s on the server) survives one missed ping.
const PING_MS = 30_000;

/**
 * Tells the server "I'm still here" while the app is open and visible, for both interfaces.
 * It renders nothing. The server ignores it when a sudo is acting as someone else, and
 * kiosk accounts never report in.
 */
function PresenceBeacon() {
  const { user, logout } = useAuth();
  const enabled = Boolean(user) && user?.role !== "ACCESS";
  // `logout` is a new function on every render of the auth context: keep it out of the effect deps.
  const logoutRef = useRef(logout);
  logoutRef.current = logout;

  useEffect(() => {
    if (!enabled) return undefined;

    const ping = () => {
      if (document.visibilityState !== "visible") return;
      sendHeartbeat(() => logoutRef.current()).catch(() => {
        // A missed ping only means "seen a bit earlier"; never bother the user.
      });
    };

    // The tab is closing: tell the server so "online" ends now, not when the window runs out.
    // Best effort (a phone may kill the page first); a reload pings again right away.
    const leave = () => {
      sendOffline().catch(() => {});
    };

    ping();
    const timer = setInterval(ping, PING_MS);
    document.addEventListener("visibilitychange", ping);
    window.addEventListener("pagehide", leave);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ping);
      window.removeEventListener("pagehide", leave);
    };
  }, [enabled]);

  return null;
}

export default PresenceBeacon;
