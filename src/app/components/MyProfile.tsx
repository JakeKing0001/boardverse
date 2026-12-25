"use client";

import Link from 'next/link';
import NavBar from './NavBar';
import { usePieceContext } from './PieceContext';

const LANGUAGE_NAMES: Record<string, string> = {
  it: 'Italiano',
  en: 'English',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
};

/** Profilo dell'utente connesso. Mostra solo dati salvati nel suo account. */
export default function ProfilePage() {
  const { user, t, darkMode, language } = usePieceContext();

  if (!user) {
    return (
      <div className="bv-page">
        <div className="bv-nav-slot">
          <NavBar current={-1} />
        </div>
        <main className="bv-page-with-nav">
          <div className="bv-shell max-w-3xl py-10 sm:py-14">
            <h1 className="bv-page-title">{t.profile}</h1>
            <p className="bv-lead mt-3">{t.profileLoginNote}</p>
            <Link href="/login" className="bv-button-primary mt-6 px-6">{t.signin}</Link>
          </div>
        </main>
      </div>
    );
  }

  const enabled = (value?: boolean) => (value ? t.enabled : t.disabled);
  const details = [
    { label: t.location, value: user.location || t.notSpecified },
    {
      label: t.birthdate,
      value: user.birthdate
        ? new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(user.birthdate))
        : t.notSpecified,
    },
    { label: t.language, value: LANGUAGE_NAMES[language] ?? language },
    { label: t.theme, value: darkMode ? t.dark : t.light },
    { label: t.appNotifications, value: enabled(user.notifications_app) },
  ];

  return (
    <div className="bv-page">
      <div className="bv-nav-slot">
        <NavBar current={-1} />
      </div>

      <main className="bv-page-with-nav">
        <div className="bv-shell max-w-3xl py-10 sm:py-14">
          <header className="flex flex-col gap-5 sm:flex-row sm:items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={user.avatar || '/default_avatar.png'}
              alt=""
              className="h-28 w-28 shrink-0 rounded-xl border border-[var(--bv-line)] object-cover"
            />
            <div className="min-w-0">
              <h1 className="bv-page-title break-words">{user.username}</h1>
              {user.full_name && <p className="mt-1 text-lg text-[var(--bv-muted)]">{user.full_name}</p>}
            </div>
          </header>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/settingsProfile" className="bv-button-primary">{t.profileSettings}</Link>
            <Link href={`/player/${user.id}`} className="bv-button-ghost">{t.seeOwnPage}</Link>
            <Link href="/statistics" className="bv-button-ghost">{t.statistics}</Link>
            <Link href="/friends" className="bv-button-ghost">{t.friends}</Link>
          </div>

          <section className="mt-10" aria-labelledby="profile-bio">
            <h2 id="profile-bio" className="text-xl font-bold">{t.bio}</h2>
            <p className="mt-2 whitespace-pre-line text-base leading-7">{user.bio || t.notSpecified}</p>
          </section>

          <dl className="bv-row-list mt-8">
            {details.map((detail, index) => (
              <div
                key={detail.label}
                className={`flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-3.5 ${index > 0 ? 'border-t border-[var(--bv-line)]' : ''}`}
              >
                <dt className="text-base text-[var(--bv-muted)]">{detail.label}</dt>
                <dd className="text-base font-semibold">{detail.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </main>
    </div>
  );
}
