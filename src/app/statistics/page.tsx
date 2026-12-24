import Statistics from '../components/Statistics';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Statistiche',
  description: 'Partite online concluse, vittorie e sfide risolte.',
};

export default function Page() {
  return <Statistics />;
}
