"use client";

import { ArrowRight, Bot, Globe2, Puzzle, UsersRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePieceContext } from "./PieceContext";

interface GameMode {
  id: "multiplayer" | "ai" | "online" | "challenge";
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
}

/** Le quattro modalità come elenco di collegamenti, usato in home e in /gameMode. */
export default function GameModeList() {
  const { setMode, t } = usePieceContext();

  const modes: GameMode[] = [
    {
      id: "multiplayer",
      label: t.multiplayer,
      description: t.modeMultiplayerDescription,
      href: "/chooseTime?mode=multiplayer",
      icon: UsersRound,
    },
    {
      id: "ai",
      label: t.ai,
      description: t.modeAiDescription,
      href: "/chooseTime?mode=ai",
      icon: Bot,
    },
    {
      id: "online",
      label: t.online,
      description: t.modeOnlineDescription,
      href: "/online",
      icon: Globe2,
    },
    {
      id: "challenge",
      label: t.challenge,
      description: t.modeChallengeDescription,
      href: "/challenge",
      icon: Puzzle,
    },
  ];

  return (
    <ul className="bv-row-list">
      {modes.map((mode) => {
        const Icon = mode.icon;
        return (
          <li key={mode.id}>
            <Link
              href={mode.href}
              aria-labelledby={`mode-${mode.id}-label`}
              aria-describedby={`mode-${mode.id}-description`}
              onClick={() => setMode(mode.id)}
              className="bv-row bv-row-wide"
            >
              <Icon aria-hidden="true" className="h-6 w-6 text-[var(--bv-primary)]" />
              <span className="bv-row-body block">
                <span id={`mode-${mode.id}-label`} className="block text-lg font-bold">
                  {mode.label}
                </span>
                <span id={`mode-${mode.id}-description`} className="block text-base leading-6 text-[var(--bv-muted)]">
                  {mode.description}
                </span>
              </span>
              <ArrowRight aria-hidden="true" className="bv-row-arrow h-5 w-5" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
