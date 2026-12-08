"use client";

import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  RouteSkeletonByKind,
  resolveRouteSkeletonKind,
  resolveRouteSurface,
  type RouteSkeletonKind,
  type RouteSurface,
} from "./RouteSkeletons";

const INSTANT_NAV_EVENT = "brhid:instant-nav";

const NON_PAGE_EXT_RE =
  /\.(xml|json|txt|rss|png|jpe?g|webp|avif|gif|svg|ico|pdf|csv|zip|mp3|mp4|woff2?)$/i;

interface PendingTarget {
  href: string;
  pathname: string;
  kind: RouteSkeletonKind;
  surface: RouteSurface;
}

interface InstantNavigationContextValue {
  startNavigation: (href: string) => void;
  navigateInstant: (
    href: string,
    options?: { replace?: boolean; scroll?: boolean },
  ) => void;
  cancelNavigation: () => void;
  isNavigating: boolean;
  hasNavigated: boolean;
  pendingHref: string | null;
  pendingPathname: string | null;
  pendingKind: RouteSkeletonKind | null;
  pendingSurface: RouteSurface | null;
}

const InstantNavigationContext = createContext<InstantNavigationContextValue>({
  startNavigation: () => {},
  navigateInstant: () => {},
  cancelNavigation: () => {},
  isNavigating: false,
  hasNavigated: false,
  pendingHref: null,
  pendingPathname: null,
  pendingKind: null,
  pendingSurface: null,
});

export function useInstantNavigation(): InstantNavigationContextValue {
  return useContext(InstantNavigationContext);
}

/** Fire instant skeleton programmatically from outside React context if ever needed */
export function triggerInstantNavigation(href: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(INSTANT_NAV_EVENT, { detail: { href } }));
}

function parseInternalUrl(
  href: string,
): { pathname: string; full: string; isCurrent: boolean } | null {
  if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
    return null;
  }
  try {
    const dest = new URL(href, window.location.href);
    if (dest.origin !== window.location.origin) return null;
    if (dest.pathname.startsWith("/api/") || NON_PAGE_EXT_RE.test(dest.pathname)) {
      return null;
    }
    const full = `${dest.pathname}${dest.search}`;
    const current = `${window.location.pathname}${window.location.search}`;
    return { pathname: dest.pathname, full, isCurrent: full === current };
  } catch {
    return null;
  }
}

/**
 * Isolated watcher wrapped in <Suspense> per Next.js 16 useSearchParams() requirement.
 * Fires on EVERY pathname OR search-param commit so query transitions (/indeks, /cari, ?page=2)
 * clear the instant skeleton reliably.
 */
function RouteCommitWatcher({ onCommit }: { onCommit: (routeKey: string) => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const routeKey = search ? `${pathname}?${search}` : pathname;
  const prevKeyRef = useRef<string>(routeKey);

  useEffect(() => {
    if (prevKeyRef.current !== routeKey) {
      prevKeyRef.current = routeKey;
      onCommit(routeKey);
    }
  }, [routeKey, onCommit]);

  return null;
}

export function InstantNavigationProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const currentPathname = usePathname() || "/";
  const currentSurface = resolveRouteSurface(currentPathname);

  const [pending, setPending] = useState<PendingTarget | null>(null);
  const [hasNavigated, setHasNavigated] = useState(false);
  const [barVisible, setBarVisible] = useState(false);
  const [barProgress, setBarProgress] = useState(0);

  const activeRef = useRef(false);
  const trickleRef = useRef<number | null>(null);
  const hideRef = useRef<number | null>(null);
  const watchdogRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (trickleRef.current) window.clearInterval(trickleRef.current);
    if (hideRef.current) window.clearTimeout(hideRef.current);
    if (watchdogRef.current) window.clearTimeout(watchdogRef.current);
    trickleRef.current = null;
    hideRef.current = null;
    watchdogRef.current = null;
  }, []);

  const cancelNavigation = useCallback(() => {
    activeRef.current = false;
    clearTimers();
    setPending(null);
    setBarVisible(false);
    setBarProgress(0);
  }, [clearTimers]);

  const finishNavigation = useCallback(() => {
    if (!activeRef.current) return;
    activeRef.current = false;
    clearTimers();
    setPending(null);
    setBarProgress(100);
    hideRef.current = window.setTimeout(() => {
      setBarVisible(false);
      setBarProgress(0);
    }, 170);
  }, [clearTimers]);

  const startNavigation = useCallback(
    (href: string) => {
      if (typeof window === "undefined") return;
      const target = parseInternalUrl(href);
      if (!target) return;

      // If user clicks back to the already-committed page while another route is in-flight,
      // smoothly snap back to the current route instead of trapping on a skeleton.
      if (target.isCurrent) {
        if (activeRef.current) cancelNavigation();
        return;
      }

      clearTimers();
      activeRef.current = true;
      setHasNavigated(true);
      setPending({
        href: target.full,
        pathname: target.pathname,
        kind: resolveRouteSkeletonKind(target.pathname),
        surface: resolveRouteSurface(target.pathname),
      });
      setBarVisible(true);
      setBarProgress(22);

      trickleRef.current = window.setInterval(() => {
        setBarProgress((prev) => (prev < 88 ? prev + Math.max(2, (92 - prev) * 0.16) : prev));
      }, 150);

      // Safety watchdog so a dropped/cancelled navigation can never trap the user
      watchdogRef.current = window.setTimeout(() => {
        if (activeRef.current) {
          cancelNavigation();
        }
      }, 12000);
    },
    [clearTimers, cancelNavigation],
  );

  const navigateInstant = useCallback(
    (href: string, options?: { replace?: boolean; scroll?: boolean }) => {
      const target = parseInternalUrl(href);
      if (!target || target.isCurrent) {
        if (target?.isCurrent && activeRef.current) cancelNavigation();
        if (options?.replace) {
          router.replace(href, { scroll: options.scroll });
        } else {
          router.push(href, { scroll: options?.scroll });
        }
        return;
      }
      startNavigation(target.full);
      if (options?.replace) {
        router.replace(target.full, { scroll: options.scroll });
      } else {
        router.push(target.full, { scroll: options?.scroll });
      }
    },
    [router, startNavigation, cancelNavigation],
  );

  // Global capture-phase click listener + custom event + popstate/Escape safety
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      if (anchor.dataset.noInstantSkeleton === "true") return;
      const rawHref = anchor.getAttribute("href");
      if (!rawHref) return;
      startNavigation(anchor.href);
    };

    const onCustomEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ href?: string }>).detail;
      if (detail?.href) startNavigation(detail.href);
    };

    const onPopState = () => {
      if (activeRef.current) finishNavigation();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && activeRef.current) {
        cancelNavigation();
      }
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener(INSTANT_NAV_EVENT, onCustomEvent);
    window.addEventListener("popstate", onPopState);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(INSTANT_NAV_EVENT, onCustomEvent);
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("keydown", onKeyDown);
      clearTimers();
    };
  }, [startNavigation, finishNavigation, cancelNavigation, clearTimers]);

  const contextValue = useMemo<InstantNavigationContextValue>(
    () => ({
      startNavigation,
      navigateInstant,
      cancelNavigation,
      isNavigating: pending !== null,
      hasNavigated,
      pendingHref: pending?.href ?? null,
      pendingPathname: pending?.pathname ?? null,
      pendingKind: pending?.kind ?? null,
      pendingSurface: pending?.surface ?? null,
    }),
    [startNavigation, navigateInstant, cancelNavigation, pending, hasNavigated],
  );

  // Only cover the full viewport when crossing shells (Portal <-> Ruang Redaksi / Login).
  // Within-portal transitions keep the real sticky top navigation bar live & interactive
  // while PortalChrome smoothly swaps ONLY the <main> stage content!
  const showCrossShellOverlay =
    pending !== null && !(currentSurface === "portal" && pending.surface === "portal");

  const isRedaksiOverlay =
    pending?.surface === "redaksi" || pending?.surface === "redaksi-auth";

  return (
    <InstantNavigationContext.Provider value={contextValue}>
      <Suspense fallback={null}>
        <RouteCommitWatcher onCommit={finishNavigation} />
      </Suspense>

      {barVisible && (
        <div className="nav-progress-track" aria-hidden="true">
          <div className="nav-progress-fill" style={{ width: `${barProgress}%` }} />
        </div>
      )}

      {children}

      {showCrossShellOverlay && pending && (
        <div
          className="instant-nav-overlay"
          data-surface={isRedaksiOverlay ? "redaksi" : "portal"}
          role="status"
          aria-live="polite"
        >
          <RouteSkeletonByKind kind={pending.kind} />
        </div>
      )}
    </InstantNavigationContext.Provider>
  );
}
