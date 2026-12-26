import type { Metadata } from 'next';
import LessonPage from '../../components/LessonPage';

export const metadata: Metadata = { title: 'Ripasso' };

export default function Page() {
  return <LessonPage source={{ kind: 'review' }} />;
}
