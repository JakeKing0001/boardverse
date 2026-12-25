"use client";

import Image from "next/image";
import Link from "next/link";
import NavBar from "./NavBar";
import { usePieceContext } from "./PieceContext";

export default function AboutPage() {
  const { t } = usePieceContext();

  return (
    <div className="bv-page">
      <div className="bv-nav-slot">
        <NavBar current={4} />
      </div>

      <main className="bv-page-with-nav">
        <div className="bv-shell max-w-3xl py-10 sm:py-14">
          <h1 className="bv-page-title">{t.aboutUs}</h1>
          <div className="mt-6 space-y-4 text-lg leading-8">
            <p>{t.storyIntro}</p>
            <p>{t.storyBody}</p>
          </div>

          <section
            aria-labelledby="about-author"
            className="bv-glass mt-10 flex flex-col gap-5 rounded-2xl p-5 sm:flex-row sm:items-center sm:p-6"
          >
            <Image
              src="/Pesino Davide.jpeg"
              alt=""
              width={112}
              height={112}
              className="h-28 w-28 shrink-0 rounded-xl object-cover"
            />
            <div>
              <h2 id="about-author" className="text-xl font-bold">Davide Pesino</h2>
              <p className="mt-1 text-base leading-7 text-[var(--bv-muted)]">{t.authorBio}</p>
            </div>
          </section>

          <p className="mt-6 text-base leading-7 text-[var(--bv-muted)]">
            {t.engineCredit}{' '}
            <a
              href="https://github.com/nmrugg/stockfish.js/tree/v19.0.2"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-[var(--bv-primary)] underline underline-offset-4"
            >
              {t.sourceCode}
            </a>
          </p>

          <p className="mt-4 text-base leading-7">
            <Link href="/privacy" className="font-semibold text-[var(--bv-primary)] underline underline-offset-4">
              {t.privacyRead}
            </Link>
          </p>

          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <Link href="/gameMode" className="bv-button-primary px-6">
              {t.play}
            </Link>
            <Link href="/register" className="bv-button-ghost px-6">
              {t.signUp}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
