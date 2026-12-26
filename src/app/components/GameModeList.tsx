"use client";

import Link from "next/link";
import { usePieceContext } from "./PieceContext";
import PieceScene, { type SceneSquare } from "./PieceScene";

interface GameMode {
  id: "multiplayer" | "ai" | "online" | "challenge";
  label: string;
  description: string;
  href: string;
  scene: SceneSquare[];
}

/** Le quattro modalità, usate in home e in /gameMode: ognuna ha due case della scacchiera. */
export default function GameModeList() {
  const { setMode, t } = usePieceContext();

  const modes: GameMode[] = [
    {
      id: "multiplayer",
      label: t.multiplayer,
      description: t.modeMultiplayerDescription,
      href: "/chooseTime?mode=multiplayer",
      scene: [{ piece: "P", tone: "dark" }, { piece: "p", tone: "light" }],
    },
    {
      id: "ai",
      label: t.ai,
      description: t.modeAiDescription,
      href: "/chooseTime?mode=ai",
      scene: [{ piece: "N", tone: "ink" }, { piece: "k", tone: "gold" }],
    },
    {
      id: "online",
      label: t.online,
      description: t.modeOnlineDescription,
      href: "/online",
      scene: [{ piece: "R", tone: "green" }, { piece: "r", tone: "light" }],
    },
    {
      id: "challenge",
      label: t.challenge,
      description: t.modeChallengeDescription,
      href: "/challenge",
      scene: [{ piece: "Q", tone: "dark" }, { piece: "k", tone: "gold" }],
    },
  ];

  return (
    <ul className="mode-grid">
      {modes.map((mode) => (
        <li key={mode.id}>
          <Link
            href={mode.href}
            aria-labelledby={`mode-${mode.id}-label`}
            aria-describedby={`mode-${mode.id}-description`}
            onClick={() => setMode(mode.id)}
            className="mode-card bv-glass bv-card"
            >
            <PieceScene squares={mode.scene} className="mode-card-scene" />
            <span className="mode-card-body">
              <span id={`mode-${mode.id}-label`} className="block text-xl font-bold tracking-tight">
                {mode.label}
              </span>
              <span id={`mode-${mode.id}-description`} className="mt-1 block text-base leading-6 text-[var(--bv-muted)]">
                {mode.description}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
