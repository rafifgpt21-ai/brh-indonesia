"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Minimal 2px top-of-viewport hairline progress bar for route transitions.
 * Debounced by 120ms so instant prefetched/cached transitions never flicker.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const showTimerRef = useRef<number | null>(null);
  const trickleTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const clearTimers = () => {
    if (showTimerRef.current) window.clearTimeout(showTimerRef.current);
    if (trickleTimerRef.current) window.clearInterval(trickleTimerRef.current);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    showTimerRef.current = null;
    trickleTimerRef.current = null;
    hideTimerRef.current = null;
  };

  // Finish progress bar whenever pathname commits
  useEffect(() => {
    if (!activeRef.current) return;
    activeRef.current = false;
    clearTimers();
    setProgress(100);
    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 180);
  }, [pathname]);

  useEffect(() => {
    const start = () => {
      clearTimers();
      activeRef.current = true;
      showTimerRef.current = window.setTimeout(() => {
        if (!activeRef.current) return;
        setVisible(true);
        setProgress(24);
        trickleTimerRef.current = window.setInterval(() => {
          setProgress((prev) => (prev < 86 ? prev + Math.max(2, (90 - prev) * 0.14) : prev));
        }, 180);
      }, 120);
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      try {
        const dest = new URL(anchor.href, window.location.href);
        if (dest.origin !== window.location.origin) return;
        if (dest.pathname === window.location.pathname && dest.search === window.location.search) return;
        start();
      } catch {
        // Ignore malformed URLs
      }
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clearTimers();
    };
  }, []);

  if (!visible) return null;

  return (
    <div className="nav-progress-track" aria-hidden="true">
      <div className="nav-progress-fill" style={{ width: `${progress}%` }} />
    </div>
  );
}
