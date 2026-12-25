import type { Metadata } from 'next';
import PlayerPage from '../../components/PlayerPage';

export const metadata: Metadata = {
  title: 'Giocatore',
  description: 'Punteggio, risultati e partite online di un giocatore.',
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PlayerPage playerId={Number((await params).id)} />;
}
