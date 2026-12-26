"use client";

import Link from 'next/link';
import ContactLink from './ContactLink';
import { usePieceContext } from './PieceContext';

/** Piede delle pagine da leggere o da scegliere: i collegamenti che non stanno nel menu. */
export default function SiteFooter() {
  const { t } = usePieceContext();
  const links = [
    { href: '/challenge', label: t.challenge },
    { href: '/about', label: t.about },
    { href: '/privacy', label: t.privacyRead },
  ];

  return (
    <footer className="site-footer on-band">
      <div className="bv-shell flex flex-col gap-5 py-8 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-lg font-bold tracking-tight">BoardVerse</p>
        <ul className="flex flex-wrap items-center gap-x-6 gap-y-2 text-base">
          {links.map(({ href, label }) => (
            <li key={href}><Link href={href} className="inline-block py-1 underline-offset-4 hover:underline">{label}</Link></li>
          ))}
          <li><ContactLink /></li>
        </ul>
      </div>
    </footer>
  );
}
