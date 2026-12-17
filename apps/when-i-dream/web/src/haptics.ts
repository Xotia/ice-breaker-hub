/**
 * Thin wrapper around `navigator.vibrate` — feature-detected and a silent no-op wherever the
 * API is unsupported (desktop browsers, iOS Safari as of writing). Keeps every call site free
 * of the `"vibrate" in navigator` check.
 */
export function vibrate(pattern: number | number[]): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    navigator.vibrate(pattern);
  }
}
