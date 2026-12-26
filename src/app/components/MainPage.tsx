"use client";

import Image from "next/image";
import Link from "next/link";
import DailyChallengeCard from "./DailyChallengeCard";
import GameModeList from "./GameModeList";
import HomePuzzle from "./HomePuzzle";
import NavBar from "./NavBar";
import PieceScene, { type SceneSquare } from "./PieceScene";
import SiteFooter from "./SiteFooter";
import { usePieceContext } from "./PieceContext";

// Le sette sezioni del corso: a ogni sezione il pezzo cresce.
const COURSE_SQUARES: SceneSquare[] = [
  { piece: "P", tone: "green" },
  { piece: "n", tone: "light" },
  { piece: "B", tone: "green" },
  { piece: "r", tone: "light" },
  { piece: "Q", tone: "green" },
  { piece: "K", tone: "gold" },
];

const MainPage = () => {
  const { t } = usePieceContext();

  return (
    <div className="bv-page">
      <div className="bv-nav-slot on-band">
        <NavBar current={0} />
      </div>

      <main className="bv-page-with-nav pb-12">
        <section className="home-hero on-band">
          <div className="bv-shell grid items-center gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-16 lg:py-14">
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
          </div>
        </section>

        <section className="bv-shell pb-6 pt-10" aria-labelledby="home-modes-title">
          <h2 id="home-modes-title" className="mb-4 text-2xl font-bold tracking-tight">
            {t.gameTypes}
          </h2>
          <GameModeList />
        </section>

        <div className="bv-shell feature-grid py-4">
          <Link href="/learn" className="feature-card bv-glass bv-card">
            <PieceScene squares={COURSE_SQUARES} className="w-full" />
            <span className="block p-5 sm:p-6">
              <span className="block text-2xl font-bold tracking-tight">{t.learnTitle}</span>
              <span className="mt-2 block text-base leading-7 text-[var(--bv-muted)]">{t.learnDescription}</span>
            </span>
          </Link>
          <DailyChallengeCard />
        </div>

        <section
          className="bv-shell grid items-center gap-6 py-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-12"
          aria-labelledby="home-3d-title"
        >
          <Image
            src="/board-3d.jpg"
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
      <SiteFooter />
    </div>
  );
};

export default MainPage;
