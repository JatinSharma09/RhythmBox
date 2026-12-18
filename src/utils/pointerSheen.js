/**
 * Creates a requestAnimationFrame-throttled pointermove handler for
 * High-tier desktop Liquid Glass specular sheen without React re-renders.
 */
export function createPointerSheenHandler() {
  let rafId = null;
  let pending = null;

  return (e) => {
    if (typeof document === "undefined" || !e?.currentTarget) return;
    const root = document.documentElement;
    if (root.dataset.surface !== "liquid" || root.dataset.glassTier !== "high") {
      return;
    }
    if (e.pointerType && e.pointerType !== "mouse") {
      return;
    }

    pending = {
      target: e.currentTarget,
      clientX: e.clientX,
      clientY: e.clientY,
    };

    if (rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      const sample = pending;
      pending = null;
      if (!sample?.target?.isConnected) return;
      const rect = sample.target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const xPct = Math.max(0, Math.min(100, ((sample.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(0, Math.min(100, ((sample.clientY - rect.top) / rect.height) * 100));
      sample.target.style.setProperty("--rb-px", `${xPct.toFixed(1)}%`);
      sample.target.style.setProperty("--rb-py", `${yPct.toFixed(1)}%`);
    });
  };
}
