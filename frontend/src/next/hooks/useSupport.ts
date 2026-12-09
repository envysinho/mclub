import { useCallback, useEffect, useRef, useState } from "react";
import type { SupportUnreadResponse } from "@/types/api";
import { getSupportUnread } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

const POLL_MS = 20_000;

/**
 * Unread support messages for the badge in the profile menu. `agent` is true for the support
 * account, whose count covers every conversation. Polls while the page is visible;
 * `onIncrease(result)` fires when the number goes up (never on the first load).
 */
export function useSupportUnread({
  enabled,
  userKey,
  onIncrease,
}: {
  enabled: boolean;
  userKey?: string | number | null;
  onIncrease?: (result: SupportUnreadResponse) => void;
}) {
  const { logout } = useAuth();
  // `logout` is a new function on every render of the auth context: keep it out of the deps.
  const logoutRef = useRef(logout);
  logoutRef.current = logout;
  const [state, setState] = useState({ agent: false, unread: 0, proxy: false });
  const previousRef = useRef<number | null>(null);
  const onIncreaseRef = useRef(onIncrease);
  onIncreaseRef.current = onIncrease;

  const refresh = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const result = await getSupportUnread(() => logoutRef.current());
      const previous = previousRef.current;
      previousRef.current = result.unread;
      if (previous !== null && result.unread > previous) onIncreaseRef.current?.(result);
      setState({ agent: result.agent, unread: result.unread, proxy: Boolean(result.proxy) });
    } catch {
      // Keep the last known value; the next tick tries again.
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      previousRef.current = null;
      setState({ agent: false, unread: 0, proxy: false });
      return undefined;
    }
    // A different person (e.g. "Entrar como") starts from a clean count: no false "new message".
    previousRef.current = null;
    setState({ agent: false, unread: 0, proxy: false });
    refresh();
    const timer = setInterval(refresh, POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, userKey, refresh]);

  return { ...state, refresh };
}
