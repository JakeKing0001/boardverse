import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SECTION_LEVELS } from '../../../../lib/learn/course';
import LessonPage from '../../../components/LessonPage';

export const metadata: Metadata = { title: 'Prova di livello' };

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const section = Number((await params).section);
  // La prima sezione comincia da zero: non c'è niente da saltare.
  if (!Number.isInteger(section) || section < 2 || section > SECTION_LEVELS.length) notFound();
  return <LessonPage source={{ kind: 'placement', section }} />;
}
