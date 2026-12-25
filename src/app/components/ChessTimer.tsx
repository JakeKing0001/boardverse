import React, { useEffect, useState } from 'react';
import type { GameClocks } from '../../lib/gameRecord';
import { usePieceContext } from './PieceContext';

interface ChessTimerProps {
  isWhite: boolean;
  initialTime: number;
  role: 'host' | 'guest' | 'spectator';
  immersive?: boolean;
  /** Partita da rivedere: gli orologi lasciano il posto alla scacchiera, senza azzerarsi. */
  isReview?: boolean;
  /** Falso a partita finita: gli orologi restano fermi. */
  running?: boolean;
  /** Tempi ricavati dalle mosse salvate, per le partite online. */
  clocks?: GameClocks;
  /** Differenza in millisecondi tra l'ora del server e quella del dispositivo. */
  serverOffset?: number;
}

const formatClock = (time: number, dayLetter: string) => {
  const safeTime = Math.max(0, time);
  const days = Math.floor(safeTime / 86_400);
  const hours = Math.floor((safeTime % 86_400) / 3_600);
  const minutes = Math.floor((safeTime % 3_600) / 60);
  const seconds = safeTime % 60;

  if (days > 0) return `${days} ${dayLetter} ${String(hours).padStart(2, '0')}h`;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

function TimerCard({
  label,
  color,
  value,
  active,
}: {
  label: string;
  color: 'white' | 'black';
  value: number;
  active: boolean;
}) {
  const { t } = usePieceContext();
  const isBlackCard = color === 'black';
  return (
    <div
      className={`pointer-events-auto min-w-[8.5rem] rounded-2xl border p-3 shadow-xl transition sm:min-w-[10rem] sm:p-4 ${
        isBlackCard
          ? 'border-slate-700 bg-slate-950 text-white'
          : 'border-slate-300 bg-white text-slate-950'
      } ${active ? 'ring-2 ring-[var(--bv-accent)]' : 'opacity-80'}`}
    >
      <div className="flex items-center gap-2 text-sm font-semibold">
        <span className={`h-2 w-2 rounded-full ${active ? 'bg-[var(--bv-accent)]' : 'bg-slate-400'}`} />
        {label}
      </div>
      <time className="mt-1.5 block font-mono text-xl font-black tabular-nums sm:text-2xl">
        {formatClock(value, t.dayLetter)}
      </time>
    </div>
  );
}

const ChessTimer: React.FC<ChessTimerProps> = ({
  isWhite,
  initialTime,
  role,
  immersive = false,
  isReview = false,
  running = true,
  clocks,
  serverOffset = 0,
}) => {
  const [localWhiteTime, setLocalWhiteTime] = useState(initialTime);
  const [localBlackTime, setLocalBlackTime] = useState(initialTime);
  const [now, setNow] = useState(() => Date.now());
  const { t, setIsGameOver } = usePieceContext();
  const synced = clocks !== undefined;

  useEffect(() => {
    if (!running) return;
    setNow(Date.now());

    const interval = window.setInterval(() => {
      if (synced) {
        setNow(Date.now());
      } else if (isWhite) {
        setLocalWhiteTime((previous) => Math.max(0, previous - 1));
      } else {
        setLocalBlackTime((previous) => Math.max(0, previous - 1));
      }
    }, 1_000);

    return () => window.clearInterval(interval);
  }, [clocks, isWhite, running, synced]);

  const elapsed = running && clocks?.runningSince
    ? Math.max(0, Math.floor((now + serverOffset - clocks.runningSince) / 1_000))
    : 0;
  const whiteTime = clocks
    ? Math.max(0, clocks.white - (clocks.turn === 'w' ? elapsed : 0))
    : localWhiteTime;
  const blackTime = clocks
    ? Math.max(0, clocks.black - (clocks.turn === 'b' ? elapsed : 0))
    : localBlackTime;

  useEffect(() => {
    if (!running) return;
    if (whiteTime === 0) setIsGameOver('black');
    else if (blackTime === 0) setIsGameOver('white');
  }, [blackTime, running, setIsGameOver, whiteTime]);

  const blackTimer = <TimerCard label={t.black} color="black" value={blackTime} active={!isWhite} />;
  const whiteTimer = <TimerCard label={t.white} color="white" value={whiteTime} active={isWhite} />;
  const orderedTimers = role === 'guest'
    ? [<React.Fragment key="white">{whiteTimer}</React.Fragment>, <React.Fragment key="black">{blackTimer}</React.Fragment>]
    : [<React.Fragment key="black">{blackTimer}</React.Fragment>, <React.Fragment key="white">{whiteTimer}</React.Fragment>];

  if (immersive && isReview) return null;

  return (
    <div className={immersive
      ? 'board-3d-timers'
      : `${isReview ? 'hidden xl:flex' : 'flex'} pointer-events-none fixed inset-x-2 bottom-2 z-40 items-end justify-between gap-2 xl:absolute xl:inset-y-0 xl:left-auto xl:right-8 xl:flex-col xl:justify-center xl:gap-8`}>
      {orderedTimers}
    </div>
  );
};

export default ChessTimer;
