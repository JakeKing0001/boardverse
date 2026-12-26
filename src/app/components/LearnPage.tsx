"use client";

import { BookOpen, Check, ChevronDown, Flag, Flame, Repeat, RotateCcw, Swords, Target, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import { getDailyStreak } from '../../lib/dailyStreak';
import { formatText } from '../../lib/formatText';
import { lessonHref, lessonKind, LESSONS_PER_UNIT, SECTION_LEVELS, UNITS, type CourseUnit, type LessonKind } from '../../lib/learn/course';
import { countDoneLessons, dueReviews, isLessonDone, isUnitDone, localDay, nextLesson, type LearnProgress } from '../../lib/learn/progress';
import { unitTitle, type CourseTexts } from '../../lib/learn/texts';
import { pieceImageUrl } from '../../lib/pieceImages';
import NavBar from './NavBar';
import PageBand from './PageBand';
import PieceScene, { type SceneSquare } from './PieceScene';
import SiteFooter from './SiteFooter';
import { useCourseTexts, useLearnProgress } from './useCourse';

const KIND_ICONS: Record<LessonKind, LucideIcon> = {
  discover: BookOpen, practice: Target, match: Swords, review: Repeat, test: Flag,
};
// Due case di lato e una avanti: la mossa del cavallo.
const LANES = [3, 1, 3, 5, 3, 1, 3, 5, 3, 1];
// A ogni sezione il pezzo cresce, dal pedone ai due re.
const SECTION_SQUARES: SceneSquare[] = [
  { piece: 'P', tone: 'green' }, { piece: 'n', tone: 'light' }, { piece: 'B', tone: 'dark' }, { piece: 'r', tone: 'gold' },
  { piece: 'Q', tone: 'green' }, { piece: 'k', tone: 'light' }, { piece: 'K', tone: 'gold' },
];

type NextLesson = ReturnType<typeof nextLesson>;

/** Il corso: sezioni, unità e la prossima lezione da fare. */
export default function LearnPage() {
  const texts = useCourseTexts();
  const { progress, isSaved, isSignedIn } = useLearnProgress();

  return (
    <div className="bv-page">
      <div className="bv-nav-slot on-band">
        <NavBar current={6} />
      </div>
      <main className="bv-page-with-nav min-h-screen pb-12">
        {texts && progress && <Course texts={texts} progress={progress} isSaved={isSaved} isSignedIn={isSignedIn} />}
      </main>
      <SiteFooter />
    </div>
  );
}

interface CourseProps {
  texts: CourseTexts;
  progress: LearnProgress;
  isSaved: boolean;
  isSignedIn: boolean;
}

function Course({ texts, progress, isSaved, isSignedIn }: CourseProps) {
  const { ui } = texts;
  const next = nextLesson(progress);
  const currentSection = next ? UNITS[next.unit - 1].section : SECTION_LEVELS.length - 1;
  const [section, setSection] = useState(currentSection);
  const [openUnit, setOpenUnit] = useState<number | null>(next?.unit ?? null);

  const today = localDay();
  const streak = getDailyStreak(progress.days, today);
  const due = dueReviews(progress, today).length;
  const done = UNITS.reduce((sum, unit) => sum + countDoneLessons(progress, unit.number), 0);
  const units = UNITS.filter((unit) => unit.section === section);
  const canPlace = section > currentSection;

  return (
    <>
      <PageBand title={ui.title} lead={ui.lead} piece="N" width="">
        <div className="mt-5 flex flex-col gap-x-6 gap-y-3 sm:flex-row sm:items-center">
          {next ? (
            <Link href={lessonHref(next.unit, next.lesson)} className="bv-button-primary shrink-0 flex-col !gap-0 px-7 py-2.5">
              <span className="text-lg leading-6">{done === 0 ? ui.start : ui.resume}</span>
              <span className="text-sm font-medium">{formatText(ui.position, { unit: next.unit, lesson: next.lesson })}</span>
            </Link>
        ) : <p className="text-lg font-bold text-[var(--bv-primary)]">{ui.courseDone}</p>}
          <p className="inline-flex items-center gap-2 font-semibold">
            <Flame aria-hidden="true" className={`h-6 w-6 ${streak > 0 ? 'fill-[var(--bv-primary)] text-[var(--bv-primary)]' : ''}`} />
            {streak > 0 ? formatText(ui.streak, { n: streak }) : ui.streakNone}
          </p>
        </div>
      </PageBand>
      <div className="bv-shell py-8 sm:py-10">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-base text-[var(--bv-muted)]">
          <p>{formatText(ui.lessonsDone, { n: done, total: UNITS.length * LESSONS_PER_UNIT })}</p>
          {due > 0 && (
          <Link href="/learn/review" className="inline-flex items-center gap-2 py-2 font-bold text-[var(--bv-text)] underline underline-offset-4">
            <RotateCcw aria-hidden="true" className="h-5 w-5" />
            {formatText(ui.reviewDue, { n: due })}
          </Link>
        )}
        </div>
        {!isSaved && <p role="alert" className="mt-3 text-base">{ui.saveFailed}</p>}
        {!isSignedIn && (
        <p className="mt-3 text-base text-[var(--bv-muted)]">
          {ui.guestNote}{' '}
          <Link href="/login" className="font-bold text-[var(--bv-text)] underline underline-offset-4">{ui.guestSignIn}</Link>
        </p>
      )}

        <div className="mt-8 grid gap-8 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-10">
          <nav aria-label={ui.sections} className="course-sections">
            {texts.sections.map(([title], index) => (
              <button
                key={title}
                type="button"
                aria-current={index === section ? 'true' : undefined}
                onClick={() => {
                setSection(index);
                setOpenUnit(index === currentSection ? next?.unit ?? null : null);
              }}
                className="course-section"
            >
                <PieceScene squares={[SECTION_SQUARES[index]]} className="h-14 w-14 rounded-md" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-[var(--bv-muted)]">
                    {formatText(ui.section, { n: index + 1 })} · {formatText(ui.level, { n: SECTION_LEVELS[index] })}
                  </span>
                  <span className="block font-bold">{title}</span>
                  <span className="course-section-bar"><span style={{ width: `${sectionShare(progress, index)}%` }} /></span>
                </span>
              </button>
          ))}
          </nav>

          <section aria-labelledby="course-section-title" className="min-w-0">
            <h2 id="course-section-title" className="text-2xl font-bold tracking-tight">{texts.sections[section][0]}</h2>
            <p className="mt-2 text-base leading-7 text-[var(--bv-muted)]">{texts.sections[section][1]}</p>
            {canPlace && (
            <div className="mt-4 flex flex-col items-start gap-3">
              <p className="max-w-xl text-base leading-7">{ui.placementHelp}</p>
              <Link href={`/learn/placement/${section + 1}`} className="bv-button-ghost">{ui.placement}</Link>
            </div>
          )}

            <ol className="bv-row-list mt-6">
              {units.map((unit) => (
                <Unit
                  key={unit.number}
                  unit={unit}
                  texts={texts}
                  progress={progress}
                  next={next}
                  isOpen={openUnit === unit.number}
                  onToggle={() => setOpenUnit(openUnit === unit.number ? null : unit.number)}
              />
            ))}
            </ol>
          </section>
        </div>
      </div>
    </>
  );
}

/** Percentuale delle lezioni fatte in una sezione. */
function sectionShare(progress: LearnProgress, section: number): number {
  const units = UNITS.filter((unit) => unit.section === section);
  const done = units.reduce((sum, unit) => sum + countDoneLessons(progress, unit.number), 0);
  return Math.round((done / (units.length * LESSONS_PER_UNIT)) * 100);
}

interface UnitProps {
  unit: CourseUnit;
  texts: CourseTexts;
  progress: LearnProgress;
  next: NextLesson;
  isOpen: boolean;
  onToggle: () => void;
}

function Unit({ unit, texts, progress, next, isOpen, onToggle }: UnitProps) {
  const { ui } = texts;
  const isDone = isUnitDone(progress, unit.number);
  const status = isDone
    ? ui.unitDone
    : formatText(ui.unitProgress, { n: countDoneLessons(progress, unit.number), total: LESSONS_PER_UNIT });
  const lessons = Array.from({ length: LESSONS_PER_UNIT }, (_, index) => index + 1);
  const kinds = [...new Set(lessons.map((lesson) => lessonKind(unit.number, lesson)))];
  const panelId = `unit-${unit.number}`;

  return (
    <li>
      <button type="button" aria-expanded={isOpen} aria-controls={panelId} onClick={onToggle} className="bv-row w-full text-left">
        <span className={`grid h-10 w-10 place-items-center rounded-lg text-base font-bold ${isDone ? 'bg-[var(--bv-primary)] text-[var(--bv-on-primary)]' : next?.unit === unit.number ? 'bg-[var(--bv-accent)] text-[#14241d]' : 'bg-[var(--bv-bg-deep)]'}`}>
          {isDone ? <Check aria-hidden="true" className="h-5 w-5" /> : unit.number}
        </span>
        <span>
          <span className="block text-lg font-bold">{unitTitle(texts, unit)}</span>
          <span className="block text-base text-[var(--bv-muted)]">{status}</span>
        </span>
        <ChevronDown aria-hidden="true" className={`bv-row-arrow h-5 w-5 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div id={panelId} className="px-4 pb-6 sm:px-5">
          <p className="mb-5 max-w-xl text-base leading-7">{texts.topics[unit.topic][1]}</p>
          <div className="knight-board">
            <KnightTrail doneCount={countDoneLessons(progress, unit.number)} />
            <ol className="knight-path">
              {lessons.map((lesson) => {
              const kind = lessonKind(unit.number, lesson);
              const Icon = KIND_ICONS[kind];
              const isNext = next?.unit === unit.number && next.lesson === lesson;
              const isLessonFinished = isLessonDone(progress, unit.number, lesson);
              const label = [
                formatText(ui.lesson, { n: lesson }), ui[`kind_${kind}`],
                isLessonFinished ? ui.lessonDone : isNext ? ui.lessonNext : '',
              ].filter(Boolean).join(', ');
              return (
                <li key={lesson}>
                  <Link
                    href={lessonHref(unit.number, lesson)}
                    aria-label={label}
                    title={label}
                    className={`knight-step ${isLessonFinished ? 'is-done' : ''} ${isNext ? 'is-next' : ''}`}
                    style={{ '--step': lesson, '--lane': LANES[lesson - 1] } as CSSProperties}
                  >
                    {isNext
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={pieceImageUrl('n')} alt="" draggable={false} />
                      : <Icon aria-hidden="true" className="h-1/2 w-1/2" />}
                  </Link>
                </li>
              );
            })}
            </ol>
          </div>
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[var(--bv-muted)]">
            {kinds.map((kind) => {
              const Icon = KIND_ICONS[kind];
              return (
                <li key={kind} className="inline-flex items-center gap-1.5">
                  <Icon aria-hidden="true" className="h-4 w-4" />
                  {ui[`kind_${kind}`]}
                </li>
              );
            })}
          </ul>
          {!isDone && <p className="mt-3 text-sm text-[var(--bv-muted)]">{ui.testHelp}</p>}
        </div>
      )}
    </li>
  );
}

/** La traccia dei salti di cavallo: piena fin dove si è arrivati, poi a tratti. Una per il telefono e una per il computer. */
function KnightTrail({ doneCount }: { doneCount: number }) {
  const upright = LANES.map((lane, index) => `${lane - 0.5},${index + 0.5}`);
  const flat = LANES.map((lane, index) => `${index + 0.5},${lane - 0.5}`);
  const reached = Math.min(doneCount + 1, LANES.length);
  return [
    { points: upright, viewBox: '0 0 5 10', className: 'knight-trail is-upright' },
    { points: flat, viewBox: '0 0 10 5', className: 'knight-trail is-flat' },
  ].map(({ points, viewBox, className }) => (
    <svg key={viewBox} viewBox={viewBox} aria-hidden="true" className={className}>
      <polyline points={points.join(' ')} />
      <polyline points={points.slice(0, reached).join(' ')} className="is-reached" />
    </svg>
  ));
}
