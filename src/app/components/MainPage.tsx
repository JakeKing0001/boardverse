"use client";

import Image from "next/image";
import Link from "next/link";
import DailyChallengeCard from "./DailyChallengeCard";
import GameModeList from "./GameModeList";
import HomePuzzle from "./HomePuzzle";
import NavBar from "./NavBar";
import { usePieceContext } from "./PieceContext";

const MainPage = () => {
  const { t } = usePieceContext();

  return (
    <div className="bv-page">
      <div className="bv-nav-slot">
        <NavBar current={0} />
      </div>

      <main className="bv-page-with-nav pb-16">
        <section className="bv-shell grid items-center gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-16 lg:py-14">
          <div>
            <h1 className="bv-title">{t.homeTitle}</h1>
            <p className="bv-lead mt-5">{t.homeHeroDescription}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/gameMode" className="bv-button-primary px-6">
                {t.play}
              </Link>
              <Link href="/challenge" className="bv-button-ghost px-6">
                {t.challenge}
              </Link>
            </div>
          </div>

          <HomePuzzle />
        </section>

        <div className="bv-shell">
          <DailyChallengeCard />
        </div>

        <section className="bv-shell py-8" aria-labelledby="home-modes-title">
          <h2 id="home-modes-title" className="mb-4 text-2xl font-bold tracking-tight">
            {t.gameTypes}
          </h2>
          <GameModeList />
        </section>

        <section
          className="bv-shell grid items-center gap-6 py-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-12"
          aria-labelledby="home-3d-title"
        >
          <Image
            src="/board-3d-view.jpg"
            alt={t.home3DImageAlt}
            width={1280}
            height={720}
            sizes="(min-width: 1024px) 41rem, 100vw"
            className="w-full rounded-2xl border border-[var(--bv-line)]"
          />
          <div>
            <h2 id="home-3d-title" className="text-2xl font-bold tracking-tight">
              {t.homeFeature3D}
            </h2>
            <p className="mt-3 max-w-md text-base leading-7 text-[var(--bv-muted)]">
              {t.homeFeature3DDescription}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};

export default MainPage;
