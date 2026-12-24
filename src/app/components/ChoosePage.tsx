"use client";

import GameModeList from "./GameModeList";
import NavBar from "./NavBar";
import { usePieceContext } from "./PieceContext";

export default function ChoosePage() {
  const { t } = usePieceContext();

  return (
    <div className="bv-page">
      <div className="bv-nav-slot">
        <NavBar current={1} />
      </div>

      <main className="bv-page-with-nav">
        <div className="bv-shell max-w-4xl py-10 sm:py-14">
          <h1 className="bv-page-title">{t.chooseMode}</h1>
          <p className="bv-lead mb-8 mt-3">{t.chooseModeDescription}</p>
          <GameModeList />
        </div>
      </main>
    </div>
  );
}
