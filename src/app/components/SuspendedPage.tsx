"use client";

import Link from 'next/link';
import { supabase } from '../../../lib/supabase';
import { formatText } from '../../lib/formatText';
import type { UserProfile } from '../../types/domain';
import ContactLink from './ContactLink';
import DeleteAccount from './DeleteAccount';
import PageBand from './PageBand';
import { usePieceContext } from './PieceContext';

/** Prende il posto del sito finché l'account è sospeso. */
export default function SuspendedPage({ user }: { user: UserProfile }) {
  const { t, setIsLoggedIn } = usePieceContext();

  const logout = async () => {
    await supabase.auth.signOut();
    setIsLoggedIn(false);
  };

  return (
    <main className="bv-page min-h-screen text-[var(--bv-text)]">
      <PageBand title={t.suspendedTitle} piece="K" />
      <div className="bv-shell max-w-3xl pb-14 pt-2">
        {user.suspension_reason && (
          <p className="mt-6 whitespace-pre-line break-words text-lg">{formatText(t.suspendedReason, { reason: user.suspension_reason })}</p>
        )}
        <p className="mt-4 leading-7">{t.suspendedNote}</p>
        <p className="mt-2 leading-7">{t.decisionContact} <ContactLink /></p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button type="button" onClick={logout} className="bv-button-primary">{t.logout}</button>
          <Link href="/privacy" className="font-semibold underline underline-offset-4">{t.privacyRead}</Link>
        </div>
        {user.email && <DeleteAccount email={user.email} />}
      </div>
    </main>
  );
}
