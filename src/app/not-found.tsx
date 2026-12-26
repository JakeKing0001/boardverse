"use client";

import Link from "next/link";
import { usePieceContext } from "./components/PieceContext";
import PieceScene from "./components/PieceScene";

export default function NotFound() {
  const { t } = usePieceContext();

  return (
    <main className="bv-page bv-auth-page text-[var(--bv-text)]">
      <div className="bv-auth-card bv-glass-strong">
        <PieceScene
          squares={[{ tone: "dark" }, { tone: "light" }, { tone: "dark" }, { piece: "n", tone: "gold" }]}
          className="auth-rank"
        />
        <p className="text-lg font-bold text-[var(--bv-muted)]">404</p>
        <h1 className="bv-page-title mt-1">{t.pageNotFound}</h1>
        <p className="bv-lead mt-3">{t.pageNotFoundNote}</p>
        <Link href="/" className="bv-button-primary mt-7 px-5">
          {t.backHome}
        </Link>
      </div>
    </main>
  );
}
