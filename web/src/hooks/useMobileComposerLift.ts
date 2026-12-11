import { useEffect, type RefObject } from 'react';

export function getComputedTransformMetrics(el: HTMLElement): {
  translateY: number;
  scale: number;
} {
  const tr = window.getComputedStyle(el).transform;
  if (!tr || tr === 'none') return { translateY: 0, scale: 1 };
  try {
    const m = new DOMMatrix(tr);
    return {
      translateY: Number.isFinite(m.m42) ? m.m42 : 0,
      scale: Number.isFinite(m.a) && m.a > 0 ? m.a : 1,
    };
  } catch {
    return { translateY: 0, scale: 1 };
  }
}

interface UseMobileComposerLiftOptions {
  stageRef: RefObject<HTMLDivElement | null>;
  targetRef: RefObject<HTMLDivElement | null>;
  /** Element whose bottom padding transitions continuously from 68px -> 8px on mobile keyboard open. */
  paddingRef?: RefObject<HTMLDivElement | null>;
  enabled?: boolean;
  /** Cap upward open travel distance (px) so Android compositor never clips/ghosts shadows at keyboard edge. */
  maxOpenLiftPx?: number;
}

/**
 * Smoothly animates a mobile chat composer (or centered empty block) both UP when the Android
 * soft keyboard opens (crisp capped 260ms spring with zero shadow ghosting) and DOWN when it closes
 * (full TRUE FLIP 360ms spring back to resting position).
 */
export function useMobileComposerLift({
  stageRef,
  targetRef,
  paddingRef,
  enabled = true,
  maxOpenLiftPx = 56,
}: UseMobileComposerLiftOptions): void {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof ResizeObserver === 'undefined') {
      return;
    }
    const stage = stageRef.current;
    if (!stage) return;

    let restHeight = stage.clientHeight;
    let lastHeight = stage.clientHeight;
    let lastNaturalTop = targetRef.current?.getBoundingClientRect().top ?? 0;
    let rafId: number | null = null;

    const settleTimer = window.setTimeout(() => {
      if (window.innerWidth >= 768) return;
      if (Math.abs(stage.clientHeight - restHeight) < 24 && targetRef.current) {
        lastNaturalTop = targetRef.current.getBoundingClientRect().top;
      }
    }, 360);

    const ro = new ResizeObserver(() => {
      const targetEl = targetRef.current;
      const padEl = paddingRef?.current ?? null;

      if (window.innerWidth >= 768) {
        if (padEl) padEl.style.paddingBottom = '';
        if (targetEl) {
          targetEl.style.transition = '';
          targetEl.style.transform = '';
        }
        return;
      }

      const h = stage.clientHeight;
      const deltaH = h - lastHeight;
      if (Math.abs(deltaH) < 6) return;
      lastHeight = h;

      if (!targetEl) return;

      const metrics = getComputedTransformMetrics(targetEl);
      const prevVisualTop = lastNaturalTop + metrics.translateY;

      if (rafId !== null) window.cancelAnimationFrame(rafId);

      if (h >= restHeight - 20) {
        restHeight = Math.max(restHeight, h);
      }

      const drop = Math.max(0, restHeight - h);
      const progress = Math.min(1, drop / 220);

      if (padEl) {
        padEl.style.paddingBottom = `${Math.round(68 - 60 * progress)}px`;
      }

      targetEl.style.transition = 'none';
      targetEl.style.transform = 'none';
      const naturalTop = targetEl.getBoundingClientRect().top;
      lastNaturalTop = naturalTop;

      if (deltaH < 0 && Math.abs(deltaH) > 70) {
        // Keyboard opening (single-step resize): crisp upward spring capped cleanly to avoid ghosting
        const rawInvert = Math.max(0, prevVisualTop - naturalTop);
        const cappedInvert = Math.min(maxOpenLiftPx, rawInvert > 0 ? rawInvert : maxOpenLiftPx);
        targetEl.style.transform = `translate3d(0, ${cappedInvert}px, 0)`;
        void targetEl.offsetHeight;

        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          targetEl.style.transition = 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)';
          targetEl.style.transform = 'translate3d(0, 0, 0)';
        });
      } else if (deltaH > 70) {
        // Keyboard closing (single-step resize): full silky FLIP glide back down
        const invertY = prevVisualTop - naturalTop;
        targetEl.style.transform = `translate3d(0, ${invertY}px, 0)`;
        void targetEl.offsetHeight;

        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          targetEl.style.transition = 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)';
          targetEl.style.transform = 'translate3d(0, 0, 0)';
        });
      } else {
        // Multi-frame smooth IME animation: stay 1:1 locked with keyboard frames
        targetEl.style.transform = 'translate3d(0, 0, 0)';
      }
    });

    ro.observe(stage);
    return () => {
      window.clearTimeout(settleTimer);
      ro.disconnect();
      if (paddingRef?.current) {
        paddingRef.current.style.paddingBottom = '';
      }
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [stageRef, targetRef, paddingRef, enabled, maxOpenLiftPx]);
}
