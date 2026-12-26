import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getUnit, lessonKind } from '../../../../lib/learn/course';
import LessonPage from '../../../components/LessonPage';

export const metadata: Metadata = { title: 'Lezione' };

export default async function Page({ params }: { params: Promise<{ unit: string; lesson: string }> }) {
  const { unit, lesson } = await params;
  const [unitNumber, lessonNumber] = [Number(unit), Number(lesson)];
  if (!getUnit(unitNumber) || !lessonKind(unitNumber, lessonNumber)) notFound();
  return <LessonPage key={`${unit}-${lesson}`} source={{ kind: 'lesson', unit: unitNumber, lesson: lessonNumber }} />;
}
