import type { Metadata } from 'next';
import { isTimeCategory } from '../../lib/timeCategory';
import LeaderboardPage from '../components/LeaderboardPage';

export const metadata: Metadata = {
  title: 'Classifica',
  description: 'I giocatori di BoardVerse per punteggio Elo nelle partite veloci, standard e quotidiane.',
};

export default async function Page({ searchParams }: { searchParams: Promise<{ category?: string | string[] }> }) {
  const { category } = await searchParams;
  return <LeaderboardPage initialCategory={isTimeCategory(category) ? category : 'standard'} />;
}
