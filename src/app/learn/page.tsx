import type { Metadata } from 'next';
import LearnPage from '../components/LearnPage';

export const metadata: Metadata = {
  title: 'Impara',
  description: 'Un corso di scacchi da zero al livello 1500: 199 unità con esercizi brevi, spiegazioni e partite.',
};

export default function Page() {
  return <LearnPage />;
}
