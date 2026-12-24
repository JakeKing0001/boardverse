import type { Metadata } from 'next';
import Challenge from '../components/Challenge';

export const metadata: Metadata = {
  title: 'Sfide',
  description: 'Problemi di matto in una, due o tre mosse.',
};

export default function ChallengePage() {
  return <Challenge />;
}
