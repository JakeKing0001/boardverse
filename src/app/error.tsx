"use client";

import { useEffect } from "react";
import { usePieceContext } from "./components/PieceContext";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = usePieceContext();

  useEffect(() => {
    console.error("Unhandled BoardVerse page error:", error);
  }, [error]);

  return (
    <main className="bv-page flex min-h-screen items-center justify-center p-6 text-[var(--bv-text)]">
      <div className="w-full max-w-md text-center">
        <h1 className="bv-page-title">{t.pageCrashed}</h1>
        <p className="bv-lead mx-auto mt-3">{t.pageCrashedNote}</p>
        <button
          type="button"
          onClick={reset}
          className="bv-button-primary mt-6 px-5"
        >
          {t.retry}
        </button>
      </div>
    </main>
  );
}
