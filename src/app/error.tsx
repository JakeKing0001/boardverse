"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled BoardVerse page error:", error);
  }, [error]);

  return (
    <main className="bv-page flex min-h-screen items-center justify-center p-6 text-[var(--bv-text)]">
      <div className="w-full max-w-md text-center">
        <h1 className="bv-page-title">La pagina si è bloccata</h1>
        <p className="bv-lead mx-auto mt-3">Prova a ricaricarla.</p>
        <button
          type="button"
          onClick={reset}
          className="bv-button-primary mt-6 px-5"
        >
          Riprova
        </button>
      </div>
    </main>
  );
}
