import type { Metadata } from 'next';
import PrivacyPage from '../components/PrivacyPage';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'Quali dati salva BoardVerse, chi li vede, dove stanno e come cancellarli.',
};

export default function Page() {
  return <PrivacyPage />;
}
