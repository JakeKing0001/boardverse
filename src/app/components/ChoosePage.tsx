"use client";

import GameModeList from "./GameModeList";
import NavBar from "./NavBar";
import PageBand from "./PageBand";
import { usePieceContext } from "./PieceContext";
import SiteFooter from "./SiteFooter";

export default function ChoosePage() {
  const { t } = usePieceContext();

  return (
    <div className="bv-page">
      <div className="bv-nav-slot on-band">
        <NavBar current={1} />
      </div>

      <main className="bv-page-with-nav">
        <PageBand title={t.chooseMode} lead={t.chooseModeDescription} piece="R" width="" />
        <div className="bv-shell py-8 sm:py-10">
          <GameModeList />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
