"use client";

import { X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { getCourseContent } from '../../../services/learn';
import { formatText } from '../../lib/formatText';
import { getUnit, lessonHref, lessonKind, TEST_LESSON, TEST_MISTAKES } from '../../lib/learn/course';
import { readPosition, solverColor, startExercise, tourPiece, type Exercise, type MatchSetup } from '../../lib/learn/exercise';
import { addStudyDay, dueReviews, finishLesson, localDay, nextLesson, recordAnswer, skipToSection } from '../../lib/learn/progress';
import { unitTitle, type CourseTexts } from '../../lib/learn/texts';
import { pieceImageUrl } from '../../lib/pieceImages';
import LessonCoach from './LessonCoach';
import LessonExercise from './LessonExercise';
import LessonMatch from './LessonMatch';
import PieceScene, { type SceneSquare } from './PieceScene';
import PuzzleBoard from './PuzzleBoard';
import { useCourseTexts, useLearnProgress } from './useCourse';

export type LessonSource =
  | { kind: 'lesson'; unit: number; lesson: number }
  /** Prova per cominciare da una sezione, da 2 a 7. */
  | { kind: 'placement'; section: number }
  | { kind: 'review' };

interface Item {
  /** `unità.lezione.esercizio`; vuoto nella prova di livello, che non entra nel ripasso. */
  id: string;
  topic: string;
  exercise: Exercise;
}

interface LoadedLesson {
  items: Item[];
  cards: string[];
  match: MatchSetup | null;
}

// Schermata finale: il pedone è arrivato in fondo; con la prova dell'unità diventa donna.
const DONE_SQUARES: SceneSquare[] = [{ tone: 'light' }, { piece: 'P', tone: 'gold' }, { tone: 'light' }];
const UNIT_SQUARES: SceneSquare[] = [{ piece: 'N', tone: 'dark' }, { piece: 'Q', tone: 'gold' }, { piece: 'N', tone: 'dark' }];
const FAILED_SQUARES: SceneSquare[] = [{ tone: 'light' }, { piece: 'P', tone: 'dark' }, { tone: 'light' }];

const REVIEW_SIZE = 8;
/** Aiuto già aperto nei primi esercizi di un argomento: prima pezzo e casa, poi solo il pezzo. */
const GUIDED_HINTS = [3, 2];

async function loadLesson(source: LessonSource, texts: CourseTexts, due: string[], signal: AbortSignal): Promise<LoadedLesson> {
  if (source.kind === 'placement') {
    const [{ x = [] }] = (await getCourseContent(`s${source.section}`, signal)).lessons;
    return { items: x.map((exercise) => ({ id: '', topic: 'mix', exercise })), cards: [], match: null };
  }

  if (source.kind === 'review') {
    const ids = due.slice(0, REVIEW_SIZE).map((id) => id.split('.').map(Number));
    const units = [...new Set(ids.map(([unit]) => unit))];
    const contents = new Map(await Promise.all(units.map(async (unit) => [unit, await getCourseContent(`u${unit}`, signal)] as const)));
    const items = ids.flatMap(([unit, lesson, index]) => {
      const exercise = contents.get(unit)?.lessons[lesson - 1]?.x?.[index - 1];
      return exercise ? [{ id: `${unit}.${lesson}.${index}`, topic: getUnit(unit)!.topic, exercise }] : [];
    });
    return { items, cards: [], match: null };
  }

  const { topic } = getUnit(source.unit)!;
  const lesson = (await getCourseContent(`u${source.unit}`, signal)).lessons[source.lesson - 1];
  const topicCards = lessonKind(source.unit, source.lesson) === 'discover' && !lesson.cards ? texts.topics[topic].slice(1, 3) : [];
  return {
    items: (lesson.x ?? []).map((exercise, index) => ({ id: `${source.unit}.${source.lesson}.${index + 1}`, topic, exercise })),
    cards: [...(lesson.cards ?? []).map((key) => texts.cards[key]), ...topicCards].filter(Boolean),
    match: lesson.match ?? null,
  };
}

/** Una lezione: schede, esercizi o partita, risultato. Gli errori tornano in fondo alla lezione. */
export default function LessonPage({ source }: { source: LessonSource }) {
  const texts = useCourseTexts();
  const { progress, isSaved, save } = useLearnProgress();
  const [lesson, setLesson] = useState<LoadedLesson | null>(null);
  const [hasError, setHasError] = useState(false);
  const [reload, setReload] = useState(0);
  const [queue, setQueue] = useState<Item[]>([]);
  const [position, setPosition] = useState(0);
  const [showsCards, setShowsCards] = useState(false);
  const [answers, setAnswers] = useState<{ id: string; isRight: boolean }[]>([]);
  const [isFinished, setIsFinished] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const sourceKey = source.kind === 'lesson' ? `${source.unit}.${source.lesson}` : source.kind === 'placement' ? `s${source.section}` : 'review';
  const isReady = Boolean(texts && progress);

  useEffect(() => {
    if (!texts || !progress) return;
    const request = new AbortController();
    setHasError(false);
    loadLesson(source, texts, dueReviews(progress, localDay()), request.signal)
      .then((loaded) => {
        setLesson(loaded);
        setQueue(loaded.items);
        setPosition(0);
        setAnswers([]);
        setIsFinished(false);
        setShowsCards(loaded.cards.length > 0);
      })
      .catch((error) => {
        if (request.signal.aborted) return;
        console.warn('Lezione non caricata:', error);
        setHasError(true);
      });
    return () => request.abort();
    // Testi e progressi servono pronti, ma quando cambiano la lezione in corso non riparte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, reload, sourceKey]);

  useEffect(() => {
    if (isFinished) heading.current?.focus({ preventScroll: true });
  }, [isFinished]);

  const isTest = source.kind === 'placement' || (source.kind === 'lesson' && source.lesson === TEST_LESSON);
  const firstAnswers = useMemo(() => answers.slice(0, lesson?.items.length ?? 0), [answers, lesson]);
  const mistakes = firstAnswers.filter((answer) => !answer.isRight).length;
  const hasFailed = isTest && mistakes > TEST_MISTAKES;

  if (!texts || !progress) return <LessonShell />;
  const { ui } = texts;

  const finish = (finalAnswers: typeof answers) => {
    const today = localDay();
    const total = lesson!.items.length;
    const wrong = finalAnswers.slice(0, total).filter((answer) => !answer.isRight).length;
    // Vale la prima risposta: riuscirci al secondo giro non toglie l'esercizio dal ripasso.
    let next = finalAnswers.slice(0, total).reduce(
      (current, answer) => (answer.id ? recordAnswer(current, answer.id, answer.isRight, today) : current), progress,
    );
    if (!isTest || wrong <= TEST_MISTAKES) {
      if (source.kind === 'lesson') next = finishLesson(next, source.unit, source.lesson, today);
      if (source.kind === 'placement') next = skipToSection(next, source.section - 1, today);
      if (source.kind === 'review') next = addStudyDay(next, today);
    }
    setIsFinished(true);
    void save(next);
  };

  const answerItem = (isRight: boolean) => {
    const item = queue[position];
    const nextAnswers = [...answers, { id: item.id, isRight }];
    const isFirstRound = position < lesson!.items.length;
    const nextQueue = !isRight && isFirstRound && !isTest ? [...queue, item] : queue;
    setAnswers(nextAnswers);
    setQueue(nextQueue);
    setPosition(position + 1);
    const failed = isTest && nextAnswers.filter((answer) => !answer.isRight).length > TEST_MISTAKES;
    if (failed || position + 1 >= nextQueue.length) finish(nextAnswers);
  };

  const unit = source.kind === 'lesson' ? getUnit(source.unit)! : null;
  const title = unit ? unitTitle(texts, unit) : source.kind === 'placement' ? ui.placement : ui.review;
  const subtitle = source.kind === 'lesson'
    ? `${formatText(ui.unit, { n: source.unit })} · ${ui[`kind_${lessonKind(source.unit, source.lesson)}`]}`
    : source.kind === 'placement' ? formatText(ui.section, { n: source.section }) : '';
  const share = isFinished ? 1 : queue.length ? position / queue.length : 0;
  const shell = { ui, title, subtitle, share, note: isTest ? formatText(ui.mistakes, { n: mistakes, max: TEST_MISTAKES }) : '' };

  if (hasError) {
    return (
      <LessonShell {...shell}>
        <div className="lesson-message" role="alert">
          <p className="text-lg">{ui.loadError}</p>
          <button type="button" onClick={() => setReload(reload + 1)} className="bv-button-primary">{ui.retry}</button>
        </div>
      </LessonShell>
    );
  }
  if (!lesson) return <LessonShell {...shell}><p role="status" className="lesson-message">{ui.loading}</p></LessonShell>;

  if (isFinished) {
    const following = nextLesson(progress);
    const isUnitTest = source.kind === 'lesson' && isTest;
    const doneTitle = hasFailed ? ui.failedTitle
      : source.kind === 'placement' ? formatText(ui.placementDone, { n: source.section })
        : isUnitTest ? ui.doneUnit : source.kind === 'review' ? ui.doneReview : ui.doneLesson;
    return (
      <LessonShell {...shell}>
        <div className="lesson-message">
          <PieceScene
            squares={hasFailed ? FAILED_SQUARES : isUnitTest || source.kind === 'placement' ? UNIT_SQUARES : DONE_SQUARES}
            className="lesson-trophy"
          />
          <h1 ref={heading} tabIndex={-1} className="bv-page-title outline-none">{doneTitle}</h1>
          <div className="space-y-2 text-lg text-[var(--bv-muted)]">
            {hasFailed && <p>{ui.failedText}</p>}
            {!hasFailed && lesson.items.length > 0 && (
              <p>{formatText(ui.score, { n: lesson.items.length - mistakes, total: lesson.items.length })}</p>
            )}
            {mistakes > 0 && source.kind !== 'placement' && <p>{ui.toReview}</p>}
            {!isSaved && <p role="alert">{ui.saveFailed}</p>}
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            {hasFailed ? (
              <button type="button" onClick={() => setReload(reload + 1)} className="bv-button-primary px-6">{ui.retry}</button>
            ) : following && (
              <Link href={lessonHref(following.unit, following.lesson)} className="bv-button-primary px-6">{ui.nextLesson}</Link>
            )}
            <Link href="/learn" className="bv-button-ghost px-6">{ui.back}</Link>
          </div>
        </div>
      </LessonShell>
    );
  }

  if (showsCards) {
    const sample = lesson.items[0]?.exercise;
    const chess = readPosition(sample ? startExercise(sample).fen : lesson.match!.f);
    // Sotto la spiegazione di un pezzo si vede dove può andare.
    const shown = sample?.k === 'tour' ? tourPiece(sample.f) : null;
    const reachable = shown ? chess.moves({ square: shown, verbose: true }).map((move) => move.to) : [];
    return (
      <LessonShell {...shell}>
        <div className="lesson-stage">
          <LessonCoach text={title} />
          <div className="lesson-board" aria-hidden="true">
            <PuzzleBoard
              position={chess}
              playable={null}
              selected={shown}
              targets={new Set(reachable)}
              lastMove={null}
              onSquare={() => undefined}
              isFlipped={(sample ? solverColor(sample) : lesson.match!.me) === 'b'}
              hasCoordinates
            />
          </div>
          <div className="lesson-panel">
            <div className="space-y-4 text-lg leading-8">
              {lesson.cards.map((card) => <p key={card}>{card}</p>)}
            </div>
            <div className="lesson-actions">
              <button type="button" onClick={() => setShowsCards(false)} className="bv-button-primary">{ui.gotIt}</button>
            </div>
          </div>
        </div>
      </LessonShell>
    );
  }

  if (lesson.match) {
    return (
      <LessonShell {...shell}>
        <LessonMatch key={sourceKey} setup={lesson.match} level={unit!.section + 1} texts={texts} onWon={() => finish([])} />
      </LessonShell>
    );
  }

  if (queue.length === 0) {
    return (
      <LessonShell {...shell}>
        <div className="lesson-message">
          <h1 className="bv-page-title">{ui.reviewEmpty}</h1>
          <p className="text-lg text-[var(--bv-muted)]">{ui.reviewHelp}</p>
          <Link href="/learn" className="bv-button-primary px-6">{ui.back}</Link>
        </div>
      </LessonShell>
    );
  }

  const item = queue[position];
  const isDiscover = source.kind === 'lesson' && lessonKind(source.unit, source.lesson) === 'discover';

  return (
    <LessonShell {...shell}>
      <LessonExercise
        key={`${sourceKey}-${reload}-${position}`}
        exercise={item.exercise}
        texts={texts}
        topicHint={texts.topics[item.topic][3]}
        startHint={isDiscover ? GUIDED_HINTS[position] ?? 0 : 0}
        isTest={isTest}
        onDone={answerItem}
      />
    </LessonShell>
  );
}

interface LessonShellProps {
  ui?: CourseTexts['ui'];
  title?: string;
  subtitle?: string;
  share?: number;
  note?: string;
  children?: React.ReactNode;
}

/** Cornice della lezione: uscita, avanzamento e titolo, senza il menu del sito. */
function LessonShell({ ui, title, subtitle, share = 0, note, children }: LessonShellProps) {
  return (
    <div className="bv-page lesson-page">
      <header className="on-band">
        <div className="lesson-header">
          <Link href="/learn" aria-label={ui?.back ?? 'BoardVerse'} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-[var(--bv-surface-muted)]">
            <X aria-hidden="true" className="h-6 w-6" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-[var(--bv-muted)]">
              <span className="font-bold text-[var(--bv-text)]">{title}</span>
              {subtitle && ` · ${subtitle}`}
            </p>
            {/* Il pedone avanza a ogni esercizio e in fondo diventa donna. */}
            <div aria-hidden="true" className="lesson-progress" style={{ '--share': share } as CSSProperties}>
              <span />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={pieceImageUrl(share < 1 ? 'P' : 'Q')} alt="" draggable={false} />
            </div>
          </div>
          {note && <p className="shrink-0 text-sm font-semibold">{note}</p>}
        </div>
      </header>
      <main className="lesson-main">{children}</main>
    </div>
  );
}
