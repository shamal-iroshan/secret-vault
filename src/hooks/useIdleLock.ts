import { useEffect, useRef } from "react";

const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;

/**
 * Calls `onLock` after `minutes` without user activity (0 disables), and
 * immediately when the page is hidden if `lockOnHide` is set. Time spent in a
 * background tab counts as idle, so returning after a long break locks too.
 */
export function useIdleLock(minutes: number, lockOnHide: boolean, onLock: () => void) {
  const lastActivity = useRef(0);
  const onLockRef = useRef(onLock);

  useEffect(() => {
    onLockRef.current = onLock;
  }, [onLock]);

  useEffect(() => {
    const timeoutMs = minutes * 60_000;
    lastActivity.current = Date.now();

    const markActive = () => {
      lastActivity.current = Date.now();
    };
    const check = () => {
      if (timeoutMs > 0 && Date.now() - lastActivity.current >= timeoutMs) {
        onLockRef.current();
      }
    };
    const onVisibility = () => {
      if (document.hidden && lockOnHide) onLockRef.current();
      else if (!document.hidden) check();
    };

    ACTIVITY_EVENTS.forEach((name) =>
      window.addEventListener(name, markActive, { passive: true }),
    );
    document.addEventListener("visibilitychange", onVisibility);
    const interval = window.setInterval(check, 10_000);

    return () => {
      ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, markActive));
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(interval);
    };
  }, [minutes, lockOnHide]);
}
