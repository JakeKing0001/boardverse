"use client";

import type { ReactNode } from "react";
import { formatText } from "../../lib/formatText";
import ContactLink from "./ContactLink";
import NavBar from "./NavBar";
import PageBand from "./PageBand";
import { usePieceContext } from "./PieceContext";
import SiteFooter from "./SiteFooter";

/** Da cambiare insieme ai testi `privacy…` dei file delle lingue. */
const UPDATED_ON = new Date(2026, 11, 26);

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
      <div className="bv-nav-slot on-band">
        <NavBar current={-1} />
      </div>

      <main className="bv-page-with-nav">
        <PageBand title={t.privacyRead} piece="R" />
        <div className="bv-shell max-w-3xl py-10 sm:py-12">
          <p className="text-lg leading-8">{t.privacyIntro}</p>
          <p className="mt-2 text-sm text-[var(--bv-muted)]">
            {formatText(t.privacyUpdated, { date: UPDATED_ON.toLocaleDateString(language, { dateStyle: "long" }) })}
          </p>

          <Section id="privacy-data" title={t.privacyDataTitle}>
            <ul className="list-disc space-y-2 pl-5">
              <li>{t.privacyDataAccount}</li>
              <li>{t.privacyDataProfile}</li>
              <li>{t.privacyDataPlay}</li>
              <li>{t.privacyDataLearn}</li>
              <li>{t.privacyDataAccess}</li>
            </ul>
            <p>{t.privacyDataUse}</p>
          </Section>

          <Section id="privacy-who" title={t.privacyWhoTitle}>
            <p>{formatText(t.privacyWhoText, { tab: t.privacy })}</p>
          </Section>

          <Section id="privacy-moderation" title={t.privacyModerationTitle}>
            <p>{t.privacyModerationReports}</p>
            <p>{t.privacyModerationBlocks}</p>
            <p>{t.privacyModerationAdmin}</p>
            <p>{t.privacyModerationDelete}</p>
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
            <p>
              {t.privacyContact} <ContactLink />
            </p>
          </Section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
