"use client";

import { useState } from 'react';
import NotFound from '../../not-found';
import NavBar from '../NavBar';
import PageBand from '../PageBand';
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
      <div className="bv-nav-slot on-band">
        <NavBar current={-1} />
      </div>

      <main className="bv-page-with-nav min-h-screen">
        <PageBand title={t.admin} piece="K" width="max-w-4xl" />
        <div className="bv-shell max-w-4xl py-8 sm:py-10">
          <div className="bv-tabs">
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={activeTab === id}
                onClick={() => setActiveTab(id)}
                className="flex-1 px-4 py-2.5"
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
