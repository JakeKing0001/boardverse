import type { Metadata } from 'next';
import LeaderboardPage from '../components/LeaderboardPage';

export const metadata: Metadata = {
  title: 'Classifica',
  description: 'I giocatori di BoardVerse per punteggio Elo.',
};

export default function Page() {
  return <LeaderboardPage />;
}
