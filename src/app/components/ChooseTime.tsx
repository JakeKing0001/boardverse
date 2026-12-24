"use client";

import {
    Bot,
    CalendarDays,
    Hourglass,
    Users,
    X,
    Zap,
    type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useEffect, useMemo, useState } from 'react';
import {
    normalizeStockfishDifficulty,
    STOCKFISH_LEVELS,
} from '../../lib/stockfish';
import NavBar from './NavBar';
import { usePieceContext } from './PieceContext';

type GameMode = 'ai' | 'multiplayer';

interface TimeOption {
    value: string;
    label: string;
    seconds: number;
    recommended?: boolean;
}

interface TimeCategory {
    id: 'quick' | 'standard' | 'daily';
    label: string;
    description: string;
    icon: LucideIcon;
    options: TimeOption[];
}

const formatDuration = (totalSeconds: number) => {
    if (totalSeconds <= 0) return '0 s';

    const units = [
        { seconds: 86_400, suffix: 'g' },
        { seconds: 3_600, suffix: 'h' },
        { seconds: 60, suffix: 'min' },
        { seconds: 1, suffix: 's' },
    ];
    const parts: string[] = [];
    let remaining = totalSeconds;

    for (const unit of units) {
        const amount = Math.floor(remaining / unit.seconds);
        if (amount > 0) {
            parts.push(`${amount} ${unit.suffix}`);
            remaining %= unit.seconds;
        }
        if (parts.length === 2) break;
    }

    return parts.join(' ');
};

function CustomTimeForm({
    onClose,
    onSubmit,
}: {
    onClose: () => void;
    onSubmit: (totalSeconds: number) => void;
}) {
    const [values, setValues] = useState({
        days: '',
        hours: '',
        minutes: '',
        seconds: '',
    });
    const { t, darkMode } = usePieceContext();

    useEffect(() => {
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', closeOnEscape);
        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [onClose]);

    const totalSeconds =
        (parseInt(values.days, 10) || 0) * 86_400
        + (parseInt(values.hours, 10) || 0) * 3_600
        + (parseInt(values.minutes, 10) || 0) * 60
        + (parseInt(values.seconds, 10) || 0);
    const canSubmit = totalSeconds >= 30;

    const fields = [
        { id: 'days', label: t.days, max: 99 },
        { id: 'hours', label: t.hours, max: 23 },
        { id: 'minutes', label: t.minutes, max: 59 },
        { id: 'seconds', label: t.seconds, max: 59 },
    ] as const;

    const updateValue = (field: keyof typeof values, value: string, max: number) => {
        const digits = value.replace(/\D/g, '');
        setValues((current) => ({
            ...current,
            [field]: digits === '' ? '' : String(Math.min(Number(digits), max)),
        }));
    };

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (canSubmit) onSubmit(totalSeconds);
    };

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="custom-time-title"
                className="bv-glass-strong relative w-full max-w-xl rounded-2xl text-[var(--bv-text)] shadow-2xl"
            >
                <div className="p-6 sm:p-8">
                    <div className="flex items-start justify-between gap-5">
                        <h2 id="custom-time-title" className="text-2xl font-bold tracking-tight">
                            {t.customTimeTitle}
                        </h2>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label={t.cancel}
                            className={`rounded-full p-2 transition ${
                                darkMode
                                    ? 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                                    : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                            }`}
                        >
                            <X aria-hidden="true" className="h-5 w-5" />
                        </button>
                    </div>

                    <p className="mt-5 text-base text-[var(--bv-muted)]">
                        {t.timePerPlayer}
                        <strong className="mt-1 block text-3xl font-bold tabular-nums text-[var(--bv-text)]">
                            {formatDuration(totalSeconds)}
                        </strong>
                    </p>

                    <form onSubmit={handleSubmit} className="mt-6">
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            {fields.map((field) => (
                                <label key={field.id} htmlFor={`custom-${field.id}`} className="block">
                                    <span className={`mb-2 block text-sm font-semibold ${
                                        darkMode ? 'text-slate-400' : 'text-slate-500'
                                    }`}>
                                        {field.label}
                                    </span>
                                    <input
                                        id={`custom-${field.id}`}
                                        type="text"
                                        inputMode="numeric"
                                        autoComplete="off"
                                        value={values[field.id]}
                                        onChange={(event) => updateValue(field.id, event.target.value, field.max)}
                                        placeholder="00"
                                        className={`w-full rounded-2xl border px-4 py-3 text-center text-lg font-bold outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 ${
                                            darkMode
                                                ? 'border-white/10 bg-slate-950/60 text-white placeholder:text-slate-600'
                                                : 'border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-300'
                                        }`}
                                    />
                                </label>
                            ))}
                        </div>

                        <p className={`mt-3 text-sm ${canSubmit ? 'text-emerald-500' : darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                            {canSubmit ? t.timeCustomDescription : t.timeMinimumHint}
                        </p>

                        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row">
                            <button
                                type="button"
                                onClick={onClose}
                                className="bv-button-ghost flex-1"
                            >
                                {t.cancel}
                            </button>
                            <button
                                type="submit"
                                disabled={!canSubmit}
                                className="bv-button-primary flex-1"
                            >
                                {t.timeStartCustom}
                            </button>
                        </div>
                    </form>
                </div>
            </section>
        </div>
    );
}

export default function ChooseTime() {
    const [showCustomForm, setShowCustomForm] = useState(false);
    const { t, setTime, mode, setMode } = usePieceContext();
    const searchParams = useSearchParams();
    const router = useRouter();

    const modeFromQuery = searchParams.get('mode');
    const selectedMode: GameMode = modeFromQuery === 'ai' || modeFromQuery === 'multiplayer'
        ? modeFromQuery
        : mode === 'ai' || mode === 'multiplayer'
            ? mode
            : 'multiplayer';
    const [difficulty, setDifficulty] = useState(() => (
        normalizeStockfishDifficulty(searchParams.get('difficulty'))
    ));
    const difficultyConfig = STOCKFISH_LEVELS[difficulty - 1];
    const difficultyLabel = t[difficultyConfig.key];
    const difficultyQuery = selectedMode === 'ai' ? `&difficulty=${difficulty}` : '';

    useEffect(() => {
        setMode(selectedMode);
    }, [selectedMode, setMode]);

    const categories = useMemo<TimeCategory[]>(() => [
        {
            id: 'quick',
            label: t.quick,
            description: t.timeQuickDescription,
            icon: Zap,
            options: [
                { value: '30s', label: '30 sec', seconds: 30 },
                { value: '1m', label: '1 min', seconds: 60 },
                { value: '2m', label: '2 min', seconds: 120 },
                { value: '3m', label: '3 min', seconds: 180 },
            ],
        },
        {
            id: 'standard',
            label: t.standard,
            description: t.timeStandardDescription,
            icon: Hourglass,
            options: [
                { value: '5m', label: '5 min', seconds: 300 },
                { value: '10m', label: '10 min', seconds: 600, recommended: true },
                { value: '15m', label: '15 min', seconds: 900 },
                { value: '20m', label: '20 min', seconds: 1_200 },
                { value: '30m', label: '30 min', seconds: 1_800 },
                { value: '60m', label: '60 min', seconds: 3_600 },
            ],
        },
        {
            id: 'daily',
            label: t.daily,
            description: t.timeDailyDescription,
            icon: CalendarDays,
            options: [
                { value: '1d', label: `1 ${t.daySingular}`, seconds: 86_400 },
                { value: '2d', label: `2 ${t.dayPlural}`, seconds: 172_800 },
                { value: '3d', label: `3 ${t.dayPlural}`, seconds: 259_200 },
                { value: '5d', label: `5 ${t.dayPlural}`, seconds: 432_000 },
                { value: '14d', label: `14 ${t.dayPlural}`, seconds: 1_209_600 },
            ],
        },
    ], [t]);

    const startCustomGame = (totalSeconds: number) => {
        setTime(totalSeconds);
        setShowCustomForm(false);
        router.push(`/chessboard?mode=${selectedMode}&time=${totalSeconds}${difficultyQuery}`);
    };

    const ModeIcon = selectedMode === 'ai' ? Bot : Users;

    return (
        <div className="bv-page">
            <div className="bv-nav-slot">
                <NavBar current={1} />
            </div>
            <main className="bv-page-with-nav min-h-screen text-[var(--bv-text)]">
                <div className="bv-shell py-10 sm:py-14">
                    <header>
                        <p className="bv-eyebrow">
                            <ModeIcon aria-hidden="true" className="h-4 w-4" />
                            <span>{selectedMode === 'ai' ? t.ai : t.multiplayer}</span>
                        </p>
                        <h1 className="bv-page-title mt-2">{t.chooseTimeTitle}</h1>
                        <p className="bv-lead mt-3">{t.chooseTimeDescription}</p>
                    </header>

                    {selectedMode === 'ai' && (
                        <section className="bv-glass mt-8 rounded-2xl p-5 sm:p-6">
                            <div className="flex flex-col gap-5">
                                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                                    <div>
                                        <h2 className="text-xl font-bold">{t.stockfishDifficulty}</h2>
                                        <p className="mt-1 max-w-xl text-base leading-6 text-[var(--bv-muted)]">
                                            {t.stockfishDifficultyDescription}
                                        </p>
                                    </div>
                                    <output htmlFor="stockfish-difficulty" className="shrink-0 text-lg font-bold">
                                        <span>{difficultyLabel}</span>{' '}
                                        <span className="font-normal text-[var(--bv-muted)]">{difficulty}/5</span>
                                    </output>
                                </div>

                                <div>
                                    <input
                                        id="stockfish-difficulty"
                                        type="range"
                                        min="1"
                                        max="5"
                                        step="1"
                                        value={difficulty}
                                        onChange={(event) => setDifficulty(normalizeStockfishDifficulty(event.target.value))}
                                        aria-label={t.stockfishDifficulty}
                                        aria-valuetext={`${difficultyLabel}, ${difficulty} / 5`}
                                        className="stockfish-range w-full"
                                    />
                                    <div aria-hidden="true" className="mt-2 flex justify-between px-2 text-sm font-semibold text-[var(--bv-muted)]">
                                        {STOCKFISH_LEVELS.map((level) => (
                                            <span
                                                key={level.level}
                                                className={level.level === difficulty ? 'text-[var(--bv-primary)]' : ''}
                                            >
                                                {level.level}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </section>
                    )}

                    <div className="mt-8 grid gap-5 lg:grid-cols-3">
                        {categories.map((category) => {
                            const Icon = category.icon;

                            return (
                                <section key={category.id} className="bv-glass rounded-2xl p-5">
                                    <h2 className="flex items-center gap-2 text-xl font-bold">
                                        <Icon aria-hidden="true" className="h-5 w-5 text-[var(--bv-primary)]" />
                                        {category.label}
                                    </h2>
                                    <p className="mt-1 text-base leading-6 text-[var(--bv-muted)]">
                                        {category.description}
                                    </p>

                                    <div className="mt-5 grid grid-cols-2 gap-2.5">
                                        {category.options.map((option) => (
                                            <Link
                                                key={option.value}
                                                href={`/chessboard?mode=${selectedMode}&time=${option.seconds}${difficultyQuery}`}
                                                onClick={() => setTime(option.seconds)}
                                                aria-label={`${option.label} — ${t.timePerPlayer}`}
                                                className="flex min-h-14 flex-wrap items-center justify-between gap-x-2 rounded-xl border border-[var(--bv-line)] px-4 py-2.5 text-lg font-semibold transition-colors hover:border-[var(--bv-primary)] hover:text-[var(--bv-primary)]"
                                            >
                                                <span>{option.label}</span>
                                                {option.recommended && (
                                                    <span className="text-sm font-semibold text-[var(--bv-primary)]">
                                                        {t.timeRecommended}
                                                    </span>
                                                )}
                                            </Link>
                                        ))}
                                    </div>
                                </section>
                            );
                        })}
                    </div>

                    <section className="bv-glass mt-5 flex flex-col items-start justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
                        <div>
                            <h2 className="text-xl font-bold">{t.customTimeTitle}</h2>
                            <p className="mt-1 text-base leading-6 text-[var(--bv-muted)]">{t.timeCustomDescription}</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowCustomForm(true)}
                            className="bv-button-ghost w-full shrink-0 sm:w-auto"
                        >
                            {t.customTimeButton}
                        </button>
                    </section>
                </div>
            </main>

            {showCustomForm && (
                <CustomTimeForm
                    onClose={() => setShowCustomForm(false)}
                    onSubmit={startCustomGame}
                />
            )}
        </div>
    );
}
