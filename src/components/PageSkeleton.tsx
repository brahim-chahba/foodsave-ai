/** Shown for a moment while the kitchen data loads from this browser. */
export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-[1280px] animate-pulse" aria-busy="true" aria-label="Loading your kitchen">
      <div className="h-4 w-40 rounded bg-line" />
      <div className="mt-3 h-12 w-[min(560px,90%)] rounded-xl bg-line" />
      <div className="mt-8 h-[520px] rounded-[28px] bg-fridge/90" />
    </div>
  );
}
