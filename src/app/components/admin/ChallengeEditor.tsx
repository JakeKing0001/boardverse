import type { Square } from 'chess.js';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import {
  CHALLENGE_LANGUAGES,
  CHALLENGE_TEXTS,
  saveChallenge,
  type ChallengeDraft,
  type ChallengeLanguage,
} from '../../../../services/admin';
import type { ChallengeDifficulty } from '../../../../services/challenge';
import { askStockfish } from '../../../lib/engine';
import { formatText, localizeSan } from '../../../lib/formatText';
import { numberMoves, readSolution } from '../../../lib/solutionLine';
import { DIFFICULTY_LABELS } from '../challengeLabels';
import { TextField } from '../FormField';
import { usePieceContext } from '../PieceContext';
import PuzzleBoard from '../PuzzleBoard';

const LANGUAGE_NAMES: Record<ChallengeLanguage, string> = {
  it: 'Italiano', en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch',
};
const TEXT_FIELDS = {
  title: { label: 'editorTitle', maxLength: 80 },
  theme: { label: 'editorTheme', maxLength: 60 },
  description: { label: 'editorDescription', maxLength: 300 },
  hint: { label: 'editorHint', maxLength: 200 },
} as const;
const PROMOTIONS = ['q', 'r', 'b', 'n'] as const;
const CHECK_DEPTH = 16;

const NO_TEXTS = { title: '', theme: '', description: '', hint: '' };
const NEW_CHALLENGE: ChallengeDraft = {
  fen: '',
  moves: [],
  difficulty: 'beginner',
  rating: 800,
  texts: { it: NO_TEXTS, en: NO_TEXTS, es: NO_TEXTS, fr: NO_TEXTS, de: NO_TEXTS },
};

const isWritten = (draft: ChallengeDraft, language: ChallengeLanguage) => (
  CHALLENGE_TEXTS.every((name) => draft.texts[language]?.[name]?.trim())
);

interface ChallengeEditorProps {
  /** Nullo per una sfida nuova. */
  challenge: (ChallengeDraft & { position?: number | null }) | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Posizione, soluzione giocata sulla scacchiera e testi nelle cinque lingue. */
export default function ChallengeEditor({ challenge, onClose, onSaved }: ChallengeEditorProps) {
  const { t, language } = usePieceContext();
  const [draft, setDraft] = useState<ChallengeDraft>(challenge ?? NEW_CHALLENGE);
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<(typeof PROMOTIONS)[number]>('q');
  const [textLanguage, setTextLanguage] = useState<ChallengeLanguage>(language as ChallengeLanguage);
  /** Mosse al matto più breve secondo Stockfish, infinito se non è forzato; nullo finché non risponde. */
  const [shortestMate, setShortestMate] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const { fen, moves } = draft;
  const line = useMemo(() => readSolution(fen, moves), [fen, moves]);
  const mateIn = line?.isMate ? (moves.length + 1) / 2 : null;
  // Il matto deve darlo chi comincia, dopo un numero dispari di mosse.
  const isSolved = mateIn !== null && Number.isInteger(mateIn);
  const targets = useMemo(
    () => new Set<string>(selected && line ? line.position.moves({ square: selected, verbose: true }).map(({ to }) => to) : []),
    [line, selected],
  );
  const canPromote = useMemo(() => Boolean(line?.position.moves({ verbose: true }).some((move) => move.promotion)), [line]);
  const lastMove = line?.moves.at(-1) ?? null;

  useEffect(() => {
    setShortestMate(null);
    if (!isSolved) return;
    const controller = new AbortController();
    askStockfish(fen, CHECK_DEPTH, controller.signal)
      .then(({ mate }) => {
        if (controller.signal.aborted) return;
        // Il punteggio è visto dal Bianco: conta solo un matto di chi muove.
        const ownMate = mate === null ? 0 : mate * (fen.split(' ')[1] === 'w' ? 1 : -1);
        setShortestMate(ownMate > 0 ? ownMate : Infinity);
      })
      .catch((engineError) => {
        // Il controllo è un aiuto in più: senza motore la sfida si salva lo stesso.
        if (!controller.signal.aborted) console.error('Unable to check the challenge:', engineError);
      });
    return () => controller.abort();
  }, [fen, isSolved]);

  const change = (values: Partial<ChallengeDraft>) => {
    setDraft((current) => ({ ...current, ...values }));
    setError('');
  };

  const setMoves = (next: string[]) => {
    setSelected(null);
    change({ moves: next });
  };

  const handleSquare = (square: Square) => {
    if (!line || line.position.isGameOver()) return;
    if (selected && targets.has(square)) {
      const isPromotion = line.position.moves({ square: selected, verbose: true })
        .some((move) => move.to === square && move.promotion);
      setMoves([...moves, `${selected}${square}${isPromotion ? promotion : ''}`]);
      return;
    }
    const isOwn = line.position.get(square)?.color === line.position.turn();
    setSelected(isOwn && square !== selected ? square : null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!line) return setError(t.editorFenInvalid);
    if (!isSolved) return setError(t.editorNotMate);
    const missing = CHALLENGE_LANGUAGES.filter((code) => !isWritten(draft, code));
    if (missing.length > 0) {
      setTextLanguage(missing[0]);
      return setError(formatText(t.editorTextsMissing, { languages: missing.map((code) => LANGUAGE_NAMES[code]).join(', ') }));
    }

    setIsSaving(true);
    try {
      await saveChallenge(draft);
      toast.success(t.editorSaved);
      onSaved();
    } catch (saveError) {
      console.error('Unable to save the challenge:', saveError);
      const isTaken = (saveError as { code?: string }).code === '23505';
      setError(isTaken ? t.editorDuplicate : t.adminActionError);
      setIsSaving(false);
    }
  };

  const solution = line && numberMoves(line.moves, line.moves.map(({ san }) => localizeSan(san, t.sanPieces)));
  const texts = draft.texts[textLanguage] ?? NO_TEXTS;

  return (
    <form onSubmit={handleSubmit} noValidate className="bv-form mt-6 space-y-8">
      <h2 className="text-2xl font-bold">
        {challenge ? formatText(t.editorEdit, { n: challenge.position ?? '' }) : t.editorNew}
      </h2>

      <div className="grid gap-6 md:grid-cols-2">
        <div>
          {line ? (
            <PuzzleBoard
              position={line.position}
              playable={line.position.isGameOver() ? null : line.position.turn()}
              selected={selected}
              targets={targets}
              lastMove={lastMove}
              onSquare={handleSquare}
            />
          ) : (
            <p className="grid aspect-square place-items-center rounded-lg border border-dashed border-[var(--bv-line-strong)] p-6 text-center text-[var(--bv-muted)]">
              {fen ? t.editorFenInvalid : t.editorFenEmpty}
            </p>
          )}
        </div>
        <div className="space-y-5">
          <TextField
            id="challenge-fen"
            label={t.editorFen}
            value={fen}
            onChange={(value) => { setSelected(null); change({ fen: value.trim(), moves: [] }); }}
            spellCheck={false}
            autoComplete="off"
          />
          <p className="text-sm leading-6 text-[var(--bv-muted)]">{t.editorFenHelp}</p>
          <div role="status">
            <p className="font-semibold">{t.editorSolution}</p>
            <p>{solution || t.editorSolutionEmpty}</p>
            {isSolved && <p className="font-semibold text-[var(--bv-primary)]">{formatText(t.mateIn, { n: mateIn })}</p>}
            {isSolved && shortestMate !== null && (
              <p className={shortestMate === mateIn ? 'text-[var(--bv-muted)]' : 'text-[var(--bv-danger)]'}>
                {shortestMate === mateIn && t.editorNoShorterMate}
                {shortestMate < mateIn && formatText(t.editorShorterMate, { n: shortestMate })}
                {shortestMate > mateIn && t.editorNotForced}
              </p>
            )}
          </div>
          {canPromote && (
            <div className="space-y-2">
              <label htmlFor="challenge-promotion" className="block text-sm">{t.editorPromotion}</label>
              <select
                id="challenge-promotion"
                value={promotion}
                onChange={(event) => setPromotion(event.target.value as typeof promotion)}
              >
                {PROMOTIONS.map((piece) => <option key={piece} value={piece}>{t[`piece_${piece}`]}</option>)}
              </select>
            </div>
          )}
          <button type="button" disabled={moves.length === 0} onClick={() => setMoves(moves.slice(0, -1))} className="bv-button-ghost text-sm">
            {t.editorUndo}
          </button>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="challenge-difficulty" className="block text-sm">{t.editorDifficulty}</label>
              <select
                id="challenge-difficulty"
                value={draft.difficulty}
                onChange={(event) => change({ difficulty: event.target.value as ChallengeDifficulty })}
              >
                {Object.entries(DIFFICULTY_LABELS).map(([value, label]) => <option key={value} value={value}>{t[label]}</option>)}
              </select>
            </div>
            <TextField
              id="challenge-rating"
              label="Rating"
              type="number"
              min={400}
              max={3000}
              step={10}
              value={String(draft.rating || '')}
              onChange={(value) => change({ rating: Number(value) })}
              error={draft.rating >= 400 && draft.rating <= 3000 ? undefined : t.editorRatingRange}
            />
          </div>
        </div>
      </div>

      <fieldset>
        <legend className="text-xl font-bold">{t.editorTexts}</legend>
        <div className="bv-tabs mt-3">
          {CHALLENGE_LANGUAGES.map((code) => (
            <button
              key={code}
              type="button"
              aria-pressed={textLanguage === code}
              onClick={() => setTextLanguage(code)}
              className={`flex-1 px-3 py-2 font-semibold ${textLanguage === code ? 'bg-[var(--bv-surface)] text-[var(--bv-primary)]' : 'text-[var(--bv-muted)]'}`}
            >
              {LANGUAGE_NAMES[code]}{isWritten(draft, code) && ' ✓'}
            </button>
          ))}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2" lang={textLanguage}>
          {CHALLENGE_TEXTS.map((name) => (
            <TextField
              key={name}
              id={`challenge-${name}`}
              label={t[TEXT_FIELDS[name].label]}
              value={texts[name]}
              maxLength={TEXT_FIELDS[name].maxLength}
              onChange={(value) => change({ texts: { ...draft.texts, [textLanguage]: { ...texts, [name]: value } } })}
            />
          ))}
        </div>
      </fieldset>

      {error && <p role="alert" className="font-semibold text-[var(--bv-danger)]">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} className="bv-button-ghost">{t.cancel}</button>
        <button type="submit" disabled={isSaving} className="bv-button-primary">{t.editorSave}</button>
      </div>
    </form>
  );
}
