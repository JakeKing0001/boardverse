"use client";

import { RotateCcw, Trophy, X } from "lucide-react";
import type { ReactNode } from "react";

interface GameResultModalProps {
  title: string;
  description: ReactNode;
  primaryLabel?: string;
  onPrimary?: () => void | Promise<void>;
  secondaryLabel?: string;
  onSecondary?: () => void | Promise<void>;
  celebration?: boolean;
}

const CONFETTI_COLORS = ["#0b5d44", "#5cab86", "#f5b81f", "#a06a4a"];

const CONFETTI = Array.from({ length: 28 }, (_, index) => ({
  left: `${(index * 37 + 11) % 100}%`,
  size: 5 + ((index * 7) % 8),
  delay: `${((index * 13) % 20) / 10}s`,
  duration: `${2.4 + ((index * 11) % 20) / 10}s`,
  rotate: `${(index * 47) % 180}deg`,
}));

export default function GameResultModal({
  title,
  description,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  celebration = true,
}: GameResultModalProps) {
  return (
    <div
      className="bv-modal-backdrop fixed inset-0 z-[1000] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-result-title"
    >
      <section className="bv-glass-strong animate-fade-in relative w-full max-w-md overflow-hidden rounded-2xl p-6 text-[var(--bv-text)] shadow-2xl sm:p-8">
        {celebration && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden"
          >
            {CONFETTI.map((item, index) => (
              <span
                key={index}
                className="absolute -top-4 animate-fall rounded-sm"
                style={{
                  left: item.left,
                  width: item.size,
                  height: item.size * 1.7,
                  animationDelay: item.delay,
                  animationDuration: item.duration,
                  backgroundColor: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
                  transform: `rotate(${item.rotate})`,
                }}
              />
            ))}
          </div>
        )}

        <div className="relative z-10">
          {celebration && <Trophy className="mb-5 h-9 w-9 text-[var(--bv-accent)]" aria-hidden="true" />}
          <h2
            id="game-result-title"
            className="text-3xl font-bold tracking-tight"
          >
            {title}
          </h2>
          <div className="mt-3 text-base leading-relaxed text-[var(--bv-muted)]">
            {description}
          </div>

          <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row">
            {secondaryLabel && onSecondary && (
              <button
                type="button"
                onClick={onSecondary}
                className="bv-button-ghost flex-1"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                {secondaryLabel}
              </button>
            )}
            {primaryLabel && onPrimary && (
              <button
                type="button"
                onClick={onPrimary}
                className="bv-button-primary flex-1"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {primaryLabel}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
