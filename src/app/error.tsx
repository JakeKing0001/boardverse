"use client";

import { useEffect } from "react";
import { usePieceContext } from "./components/PieceContext";
import PieceScene from "./components/PieceScene";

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
    <main className="bv-page bv-auth-page text-[var(--bv-text)]">
      <div className="bv-auth-card bv-glass-strong">
        <PieceScene
          squares={[{ tone: "light" }, { tone: "dark" }, { piece: "k", tone: "gold", isFallen: true }, { tone: "dark" }]}
          className="auth-rank"
        />
        <h1 className="bv-page-title">{t.pageCrashed}</h1>
        <p className="bv-lead mt-3">{t.pageCrashedNote}</p>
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
