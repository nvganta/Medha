import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";

const base = import.meta.env.BASE_URL.replace(/\/$/, "");

/**
 * Wouter 3.13 has no blocker API, so we intercept same-origin anchor clicks in
 * the capture phase (before wouter's Link handler) and the unload event.
 * Browser back cannot be cancelled reliably; callers auto-save on unmount for that.
 */
export function useLeaveGuard(active: boolean) {
  const [pending, setPending] = useState<string | null>(null);
  const [, navigate] = useLocation();
  const activeRef = useRef(active); activeRef.current = active;

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!activeRef.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault(); e.stopPropagation();
      const path = url.pathname.startsWith(base) ? url.pathname.slice(base.length) || "/" : url.pathname;
      setPending(path + url.search);
    };
    const onUnload = (e: BeforeUnloadEvent) => { if (activeRef.current) { e.preventDefault(); e.returnValue = ""; } };
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    return () => { document.removeEventListener("click", onClick, true); window.removeEventListener("beforeunload", onUnload); };
  }, []);

  return {
    pending,
    stay: () => setPending(null),
    proceed: () => { const to = pending; setPending(null); if (to) navigate(to); },
  };
}
