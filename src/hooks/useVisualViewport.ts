"use client";

import { useEffect, useState } from "react";

interface VisualViewportRect {
  height: number | null;
  offsetTop: number;
}

/**
 * Tracks the browser's visual viewport height and top offset so full-screen
 * chat shells stay pinned above the mobile virtual keyboard on both iOS
 * Safari and Android Chrome.
 */
export function useVisualViewport(): VisualViewportRect {
  const [rect, setRect] = useState<VisualViewportRect>({
    height: null,
    offsetTop: 0,
  });

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    let rafId: number | null = null;

    const update = () => {
      rafId = null;
      const nextHeight = Math.round(vv.height);
      const nextOffsetTop = Math.max(0, Math.round(vv.offsetTop));
      setRect((prev) =>
        prev.height === nextHeight && prev.offsetTop === nextOffsetTop
          ? prev
          : { height: nextHeight, offsetTop: nextOffsetTop }
      );
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(update);
    };

    scheduleUpdate();
    vv.addEventListener("resize", scheduleUpdate);
    vv.addEventListener("scroll", scheduleUpdate);
    window.addEventListener("orientationchange", scheduleUpdate);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      vv.removeEventListener("resize", scheduleUpdate);
      vv.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("orientationchange", scheduleUpdate);
    };
  }, []);

  return rect;
}
