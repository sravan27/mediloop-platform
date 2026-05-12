/**
 * Thin top banner when the browser reports offline (best-effort).
 */
export function OfflineBanner() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-[100] w-full border-b border-destructive/30 bg-destructive/90 px-4 py-2 text-center text-sm font-medium text-destructive-foreground"
    >
      No internet connection. Some actions may not work until you are back online.
    </div>
  );
}
