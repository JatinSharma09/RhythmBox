/**
 * Shared accessibility helpers for keyboard activation and range slider narration.
 */

/**
 * Returns ARIA and keyboard handler props so clickable card/row containers
 * behave properly for keyboard users without hijacking nested buttons or links.
 */
export function getInteractiveProps(onActivate, ariaLabel) {
  return {
    role: "button",
    tabIndex: 0,
    ...(ariaLabel ? { "aria-label": ariaLabel } : {}),
    onKeyDown: (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const closestInteractive = e.target.closest(
        "button, a, input, select, textarea"
      );
      if (closestInteractive && closestInteractive !== e.currentTarget) return;
      e.preventDefault();
      if (onActivate) onActivate(e);
    },
  };
}

/**
 * Formats seconds into an accessible spoken duration label (e.g. "2 minutes 15 seconds").
 */
export function formatDurationSpoken(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (mins === 0) return `${secs} second${secs === 1 ? "" : "s"}`;
  return `${mins} minute${mins === 1 ? "" : "s"} ${secs} second${secs === 1 ? "" : "s"}`;
}
