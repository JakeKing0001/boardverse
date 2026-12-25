"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import toast from "react-hot-toast";
import App from "../components/App";
import { usePieceContext } from "../components/PieceContext";
import { supabase } from "../../../lib/supabase";
import { cancelWaitingGame, getGame } from "../../../services/games";
import { formatText } from "../../lib/formatText";
import type { GameSummary } from "../../types/domain";


/**
 * Renders the main content for the chessboard page, handling different game modes and loading states.
 *
 * This component:
 * - Reads query parameters from the URL to determine the game mode, game ID, time, FEN challenge, and check moves.
 * - For online games, fetches the game data from Supabase and subscribes to real-time updates for the game.
 * - Polls for a guest player to join if the game is waiting for an opponent, and lets the host withdraw it.
 * - Displays appropriate loading or waiting messages based on the game state.
 * - Renders the main `App` component with the relevant props once the game is ready.
 *
 * @returns {JSX.Element} The rendered chessboard page content, including loading and waiting states.
 */
function ChessboardPageContent() {
  const { t, user, allUsers, refreshSocial } = usePieceContext();
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode") || "defaultMode";
  const gameId = searchParams.get("gameId") || "";
  const time = parseInt(searchParams.get("time") || "0", 10);
  const fen_challenge = searchParams.get("fen_challenge") || "defaultFen";
  const check_moves = parseInt(searchParams.get("check_moves") || "0", 10);

  const [game, setGame] = useState<GameSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshGame = useCallback(async () => {
    try {
      const current = await getGame(gameId);
      if (current) setGame(current);
      return current;
    } catch (error) {
      console.error("Unable to reload the game:", error);
      return null;
    }
  }, [gameId]);

  useEffect(() => {
    if (mode === "online" && gameId) {
      void refreshGame().then((current) => {
        if (!current) setLoadError("gameNotFound");
      });

      const channel = supabase
        .channel("game-listen")
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${gameId}` },
          (payload) => {
            setGame(payload.new as GameSummary);
          }
        )
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "games", filter: `id=eq.${gameId}` },
          (payload) => {
            setGame(payload.new as GameSummary);
          }
        )
        .subscribe();

      // Con il telefono in standby il canale realtime può perdere aggiornamenti.
      const handleVisibility = () => {
        if (document.visibilityState === "visible") void refreshGame();
      };
      document.addEventListener("visibilitychange", handleVisibility);

      return () => {
        document.removeEventListener("visibilitychange", handleVisibility);
        supabase.removeChannel(channel);
      };
    }
  }, [mode, gameId, refreshGame]);

  const isWaiting = mode === "online" && Boolean(gameId) && !game?.guest_id;
  useEffect(() => {
    if (!isWaiting) return;
    const interval = setInterval(refreshGame, 2000);
    return () => clearInterval(interval);
  }, [isWaiting, refreshGame]);

  // Il profilo di chi è appena entrato può mancare dall'elenco caricato all'inizio.
  const opponentId = game && user ? (game.host_id === user.id ? game.guest_id : game.host_id) : null;
  const isUnknownOpponent = Boolean(opponentId) && allUsers.length > 1 && !allUsers.some(({ id }) => id === opponentId);
  const lookedUpOpponent = useRef<number | null>(null);
  useEffect(() => {
    if (!isUnknownOpponent || !opponentId || lookedUpOpponent.current === opponentId) return;
    lookedUpOpponent.current = opponentId;
    void refreshSocial();
  }, [isUnknownOpponent, opponentId, refreshSocial]);

  // Finita la partita i punteggi cambiano: si rileggono per la scacchiera e per la prossima.
  const hasSeenPlay = useRef(false);
  const status = game?.status;
  useEffect(() => {
    if (status === "playing") hasSeenPlay.current = true;
    if (status !== "complete" || !hasSeenPlay.current) return;
    hasSeenPlay.current = false;
    void refreshSocial();
  }, [refreshSocial, status]);

  const cancelGame = async () => {
    try {
      await cancelWaitingGame(gameId);
      router.push("/online");
    } catch (error) {
      console.error("Unable to cancel the game:", error);
      toast.error(t.cancelGameError);
      await refreshGame();
    }
  };

  if (mode === "online" && loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center bv-page p-6 text-center">
        <div className="max-w-md bv-glass rounded-2xl p-8">
          <h2 className="text-2xl font-bold">{t[loadError]}</h2>
          <Link href="/online" className="bv-button-primary mt-6">{t.onlineMode}</Link>
        </div>
      </div>
    );
  }

  if (mode === "online" && game && !game.guest_id) {
    const invitedName = game.invited_id
      ? allUsers.find(({ id }) => id === game.invited_id)?.username ?? t.hiddenPlayer
      : null;
    const isDeclined = Boolean(game.invite_declined);
    return (
      <div className="flex min-h-screen items-center justify-center bv-page p-6">
        <div className="w-full max-w-md bv-glass rounded-2xl p-8 text-center">
          {!isDeclined && <div className="mx-auto mb-5 h-10 w-10 animate-spin rounded-full border-4 border-[var(--bv-line)] border-t-[var(--bv-primary)]" />}
          <h2 aria-live="polite" className="text-2xl font-bold">
            {invitedName ? formatText(isDeclined ? t.inviteDeclined : t.waitingFriend, { name: invitedName }) : t.waitingOpponent}
          </h2>
          {!isDeclined && <p className="mt-2 text-[var(--bv-muted)]">{t.waitingOpponentNote}</p>}
          {!invitedName && game.is_private && game.join_code && (
            <div className="mt-6 rounded-xl border border-[var(--bv-line)] p-4 text-left">
              <span className="text-sm font-semibold text-[var(--bv-muted)]">{t.inviteCode}</span>
              <div className="mt-2 flex items-center gap-3">
                <code className="min-w-0 flex-1 break-all text-sm">{game.join_code}</code>
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(game.join_code!)}
                  className="bv-button-ghost"
                >
                  {t.copy}
                </button>
              </div>
            </div>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href="/online" className="bv-button-ghost">{t.onlineMode}</Link>
            {game.host_id === user?.id && (
              <button type="button" onClick={cancelGame} className="bv-button-ghost">{t.cancelGame}</button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (mode === "online" && !game) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen">
        <h2 className="text-2xl font-bold">{t.loading}</h2>
      </div>
    );
  }

  return <App mode={mode} time={game?.time ?? time} fen_challenge={fen_challenge} check_moves={check_moves} gameData={game ?? undefined} onGameChange={refreshGame} />;
}

export default function ChessboardPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <ChessboardPageContent />
    </Suspense>
  );
}
