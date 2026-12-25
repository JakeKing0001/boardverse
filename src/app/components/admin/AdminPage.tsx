"use client";

import { useState } from 'react';
import NotFound from '../../not-found';
import NavBar from '../NavBar';
import { useNotifications } from '../Notifications';
import { usePieceContext } from '../PieceContext';
import AdminChallenges from './AdminChallenges';
import AdminLog from './AdminLog';
import AdminMembers from './AdminMembers';
import AdminNumbers from './AdminNumbers';
import AdminReports from './AdminReports';

const TABS = [
  { id: 'reports', label: 'adminReports', Panel: AdminReports },
  { id: 'members', label: 'adminMembers', Panel: AdminMembers },
  { id: 'challenges', label: 'challenge', Panel: AdminChallenges },
  { id: 'numbers', label: 'adminNumbers', Panel: AdminNumbers },
  { id: 'log', label: 'adminLog', Panel: AdminLog },
] as const;

/** Pagina di chi amministra il sito. I permessi li controlla il database, qui si nasconde solo la pagina. */
export default function AdminPage() {
  const { t, user } = usePieceContext();
  const { openReports } = useNotifications();
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]['id']>('reports');

  if (!user?.is_admin) return <NotFound />;

  return (
    <div className="bv-page">
      <div className="bv-nav-slot">
        <NavBar current={-1} />
      </div>

      <main className="bv-page-with-nav min-h-screen">
        <div className="bv-shell max-w-4xl py-10 sm:py-12">
          <h1 className="bv-page-title">{t.admin}</h1>
          <div className="bv-tabs mt-6">
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={activeTab === id}
                onClick={() => setActiveTab(id)}
                className={`flex-1 px-4 py-2.5 font-semibold ${activeTab === id ? 'bg-[var(--bv-surface)] text-[var(--bv-primary)]' : 'text-[var(--bv-muted)]'}`}
              >
                {t[label]}{id === 'reports' && openReports > 0 && ` (${openReports})`}
              </button>
            ))}
          </div>
          {TABS.map(({ id, Panel }) => activeTab === id && <Panel key={id} />)}
        </div>
      </main>
    </div>
  );
}
