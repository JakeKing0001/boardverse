import { usePieceContext } from './PieceContext';

/** "Online" o ultimo accesso. Vuoto se il giocatore non mostra la propria presenza. */
export default function PresenceText({ online, lastSeen }: { online: boolean; lastSeen?: string | null }) {
  const { t, language } = usePieceContext();
  if (!online && !lastSeen) return null;

  return (
    <p className={`flex items-center gap-2 text-sm ${online ? 'font-semibold text-[var(--bv-primary)]' : 'text-[var(--bv-muted)]'}`}>
      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${online ? 'bg-[var(--bv-primary)]' : 'border-2 border-[var(--bv-muted)]'}`} />
      {online
        ? t.online
        : `${t.lastSeen}: ${new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(lastSeen!))}`}
    </p>
  );
}
