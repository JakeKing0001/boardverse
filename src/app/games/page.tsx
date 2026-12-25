import type { Metadata } from 'next';
import MyGames from '../components/MyGames';

export const metadata: Metadata = {
  title: 'Le mie partite',
  description: 'Partite online finite, da rivedere e analizzare.',
};

export default function Page() {
  return <MyGames />;
}
