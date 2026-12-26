import type { Ref } from 'react';
import PieceScene from './PieceScene';

interface LessonCoachProps {
  text: string;
  /** Colora la casa del cavallo secondo la risposta. */
  mood?: 'play' | 'right' | 'wrong';
  headingRef?: Ref<HTMLHeadingElement>;
}

const TONES = { play: 'gold', right: 'green', wrong: 'dark' } as const;

/** Il cavallo del logo fa la domanda in un fumetto. */
export default function LessonCoach({ text, mood = 'play', headingRef }: LessonCoachProps) {
  return (
    <div className="lesson-coach">
      <PieceScene key={mood} squares={[{ piece: 'N', tone: TONES[mood] }]} className={`lesson-coach-tile is-${mood}`} />
      <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined} className="lesson-ask outline-none">{text}</h1>
    </div>
  );
}
