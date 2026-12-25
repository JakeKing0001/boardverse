"use client";

import type { ReactNode } from "react";
import { formatText } from "../../lib/formatText";
import NavBar from "./NavBar";
import { usePieceContext } from "./PieceContext";

/** Da cambiare insieme ai testi `privacy…` dei file delle lingue. */
const UPDATED_ON = new Date(2026, 11, 25);
/** Indirizzo pubblico per le richieste sui dati. Finché è vuoto la riga non compare. */
const CONTACT_EMAIL: string = "";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="text-2xl font-bold tracking-tight">{title}</h2>
      <div className="mt-3 space-y-3 text-base leading-7">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  const { t, language } = usePieceContext();
  const services = [
    ["Supabase", t.privacySupabase],
    ["Vercel", t.privacyVercel],
    ["Brevo", t.privacyBrevo],
  ];

  return (
    <div className="bv-page">
      <div className="bv-nav-slot">
        <NavBar current={-1} />
      </div>

      <main className="bv-page-with-nav">
        <div className="bv-shell max-w-3xl py-10 sm:py-14">
          <h1 className="bv-page-title">{t.privacyRead}</h1>
          <p className="mt-6 text-lg leading-8">{t.privacyIntro}</p>
          <p className="mt-2 text-sm text-[var(--bv-muted)]">
            {formatText(t.privacyUpdated, { date: UPDATED_ON.toLocaleDateString(language, { dateStyle: "long" }) })}
          </p>

          <Section id="privacy-data" title={t.privacyDataTitle}>
            <ul className="list-disc space-y-2 pl-5">
              <li>{t.privacyDataAccount}</li>
              <li>{t.privacyDataProfile}</li>
              <li>{t.privacyDataPlay}</li>
              <li>{t.privacyDataAccess}</li>
            </ul>
            <p>{t.privacyDataUse}</p>
          </Section>

          <Section id="privacy-who" title={t.privacyWhoTitle}>
            <p>{formatText(t.privacyWhoText, { tab: t.privacy })}</p>
          </Section>

          <Section id="privacy-services" title={t.privacyServicesTitle}>
            <ul className="list-disc space-y-2 pl-5">
              {services.map(([name, text]) => (
                <li key={name}><strong>{name}</strong> {text}</li>
              ))}
            </ul>
          </Section>

          <Section id="privacy-browser" title={t.privacyBrowserTitle}>
            <p>{t.privacyBrowserText}</p>
          </Section>

          <Section id="privacy-delete" title={t.privacyDeleteTitle}>
            <p>{formatText(t.privacyDeleteText, { tab: t.personalData, button: t.deleteAccount })}</p>
          </Section>

          <Section id="privacy-rights" title={t.privacyRightsTitle}>
            <p>{t.privacyRightsText}</p>
            {CONTACT_EMAIL && (
              <p>
                {t.privacyContact}{" "}
                <a href={`mailto:${CONTACT_EMAIL}`} className="break-words font-semibold text-[var(--bv-primary)] underline underline-offset-4">
                  {CONTACT_EMAIL}
                </a>
              </p>
            )}
          </Section>
        </div>
      </main>
    </div>
  );
}
