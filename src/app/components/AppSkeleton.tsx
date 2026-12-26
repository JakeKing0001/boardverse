interface AppSkeletonProps {
  overlay?: boolean;
  label?: string;
}

export default function AppSkeleton({
  overlay = false,
  label = 'Caricamento di BoardVerse',
}: AppSkeletonProps) {
  return (
    <main
      className={`bv-page ${overlay ? 'fixed inset-0 z-[9999] overflow-y-auto' : 'min-h-screen'}`}
      aria-busy="true"
      aria-live="polite"
      aria-label={label}
    >
      <span className="sr-only">{label}</span>

      <div aria-hidden="true">
        <div className="bv-nav-slot on-band">
          <div className="mx-auto flex h-16 max-w-[74rem] items-center gap-3 px-3">
            <div className="bv-skeleton-block h-10 w-10 rounded-xl" />
            <div className="bv-skeleton-block ml-auto h-10 w-24 rounded-xl" />
          </div>
        </div>

        <section className="on-band">
          <div className="bv-shell grid items-center gap-10 pb-12 pt-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-16">
            <div className="space-y-4">
              <div className="bv-skeleton-block h-12 w-[88%] rounded-xl" />
              <div className="bv-skeleton-block h-12 w-[62%] rounded-xl" />
              <div className="bv-skeleton-block h-5 w-full max-w-lg rounded-md" />
              <div className="bv-skeleton-block h-5 w-[72%] max-w-md rounded-md" />
            </div>
            <div className="bv-skeleton-block aspect-square w-full rounded-xl" />
          </div>
        </section>
      </div>
    </main>
  );
}
