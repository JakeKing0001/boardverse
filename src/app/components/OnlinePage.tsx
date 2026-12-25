"use client";

import NavBar from "./NavBar";
import { useEffect, useState } from "react";
import { usePieceContext } from "./PieceContext";
import toast from "react-hot-toast";
import { supabase } from "../../../lib/supabase";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createGame, getOpenGames, joinGame } from "../../../services/games";
import { formatDuration, formatText } from "../../lib/formatText";
import { getTimeCategory } from "../../lib/timeCategory";
import { useNotifications } from "./Notifications";
import { chessboardUrl } from "./OnlineGamePanel";
import type { GameCursor, GameSummary } from "../../types/domain";
import { History, Plus, Search, X } from "lucide-react";
import { onReturn } from "../../lib/onReturn";

/**
 * OnlinePage component provides the main interface for the online multiplayer mode.
 * 
 * Features:
 * - Displays the open online games and allows users to join or create new games.
 * - Supports searching for games by list or by ID.
 * - Allows users to configure game settings such as name, time, and privacy.
 * - Uses Supabase for real-time updates and game management.
 * - Handles user authentication and displays appropriate messages if not logged in.
 * - Responsive and styled for both dark and light modes.
 * 
 * State:
 * - showModal: Controls visibility of the modal dialog.
 * - modalType: Determines the type of modal ('search', 'id', or 'create').
 * - modalTab: Tab selection within the search modal.
 * - gameId, gameName: Stores input values for joining/creating games.
 * - isPrivate: Whether the game is private.
 * - openGames: Public games waiting for an opponent, fetched from Supabase.
 * - days, hours, minutes, seconds: Used to configure game time.
 * 
 * Effects:
 * - Fetches and subscribes to real-time updates for the games list from Supabase.
 * 
 * Handlers:
 * - handleCreateGame: Opens the create game modal.
 * - handleSearchGame: Opens the search game modal.
 * - handleJoinGame: Joins a selected game as a guest.
 * - handleStartGame: Creates a new game and navigates to the chessboard.
 * - validateNumber: Utility to sanitize and limit numeric input fields.
 * 
 * UI:
 * - Animated background, navigation bar, and responsive layout.
 * - Modal dialogs for searching, joining, and creating games.
 * - List of open games with join buttons.
 * 
 * @component
 */
const OnlinePage = () => {
  const { isLoggedIn, user, allUsers, language, t, darkMode } = usePieceContext();
  const { inbox, refreshInbox, answerInvite } = useNotifications();
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState('search'); // 'search', 'id' o 'create'
  const [modalTab, setModalTab] = useState('search'); // 'search' or 'id'
  const [gameId, setGameId] = useState('');
  const [gameName, setGameName] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [openGames, setOpenGames] = useState<GameSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<GameCursor | null>(null);
  const [isLoadingGames, setIsLoadingGames] = useState(false);
  const [createdGame, setCreatedGame] = useState<GameSummary | null>(null);
  const [days, setDays] = useState('0');
  const [hours, setHours] = useState('0');
  const [minutes, setMinutes] = useState('10');
  const [seconds, setSeconds] = useState('0');
  // Un campo svuotato vale zero.
  const gameTime = Number(days) * 86_400 + Number(hours) * 3_600 + Number(minutes) * 60 + Number(seconds);

  const router = useRouter();

  useEffect(() => {
    void refreshInbox();
  }, [refreshInbox]);

  useEffect(() => {
    if (!isLoggedIn) {
      setOpenGames([]);
      setNextCursor(null);
      return;
    }

    let active = true;
    setIsLoadingGames(true);
    getOpenGames()
      .then(({ games, nextCursor: cursor }) => {
        if (!active) return;
        setOpenGames(games);
        setNextCursor(cursor);
      })
      .catch(() => {
        if (active) toast.error(t.gameSearchError || "Impossibile caricare le partite.");
      })
      .finally(() => {
        if (active) setIsLoadingGames(false);
      });

    return () => {
      active = false;
    };
  }, [isLoggedIn, t.gameSearchError]);

  useEffect(() => {
  if (!isLoggedIn) return;

  const reloadGames = () => {
    getOpenGames()
      .then(({ games, nextCursor: cursor }) => {
        setOpenGames(games);
        setNextCursor(cursor);
      })
      .catch((error) => console.error('Unable to reload the open games:', error));
  };

  const channel = supabase
    .channel("realtime-games-list")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "games" },
      (payload) => {
        if (payload.new.is_private || payload.new.status !== 'waiting') return;
        setOpenGames((prev) => {
          // 1) Se già presente, non la aggiungiamo
          if (prev.some(g => g.id === payload.new.id)) {
            return prev;
          }
          // 2) Altrimenti la prepended normalmente
          return [payload.new as GameSummary, ...prev];
        });
      }
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "games" },
      (payload) => {
        setOpenGames((prev) => {
          if (payload.new.is_private || payload.new.status !== 'waiting') {
            return prev.filter((game) => game.id !== payload.new.id);
          }
          return prev.map((game) =>
            game.id === payload.new.id ? (payload.new as GameSummary) : game
          );
        });
      }
    )
    .on(
      "postgres_changes",
      { event: "DELETE", schema: "public", table: "games" },
      (payload) => setOpenGames((prev) => prev.filter((game) => game.id !== payload.old.id))
    )
    // Vale anche quando il canale si ricollega dopo una caduta di rete.
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') reloadGames();
    });
  const stopWatching = onReturn(reloadGames);

  return () => {
    stopWatching();
    supabase.removeChannel(channel);
  };
}, [isLoggedIn]);

  const handleCreateGame = () => {
    if (!isLoggedIn) {
      toast.error(t.loginToCreateGame);
      return;
    }
    setModalType('create');
    setShowModal(true);
  };

  const handleSearchGame = () => {
    if (!isLoggedIn) {
      toast.error(t.loginToSearchGame);
      return;
    }
    setModalType('search');
    setModalTab('search');
    setShowModal(true);
  };

  const handleJoinGame = async (g: GameSummary) => {
    if (!user) return toast.error(t.mustBeLogged);
    try {
      const joinedGame = await joinGame({ gameId: g.id });
      router.push(chessboardUrl(joinedGame));
    } catch {
      toast.error(t.gameJoinError);
    }
  };

  const handleJoinByCode = async () => {
    const value = gameId.trim();
    if (!value) {
      toast.error(t.gameNotFound);
      return;
    }

    try {
      const joinedGame = await joinGame({ joinCode: value });
      setShowModal(false);
      router.push(`/chessboard?mode=online&gameId=${joinedGame.id}&time=${joinedGame.time}`);
    } catch {
      toast.error(t.gameJoinError);
    }
  };

  const handleStartGame = async () => {
    if (!gameName.trim()) {
      toast.error(t.insertGameName);
      return;
    }

    if (!user) {
      toast.error(t.loginToCreateGame);
      return;
    }
    if (!Number.isInteger(gameTime) || gameTime < 30) {
      toast.error(t.invalidGameTime || "Imposta una durata di almeno 30 secondi.");
      return;
    }

    try {
      const data = await createGame({
        name: gameName,
        time: gameTime,
        isPrivate,
      });

      setOpenGames((prev) => isPrivate ? prev : [data, ...prev]);
      if (isPrivate) {
        setCreatedGame(data);
        setModalType('created');
        toast.success(t.gameCreated || "Partita privata creata.");
        return;
      }

      setShowModal(false);
      toast.success(`${t.createGameProgress} "${gameName}"`);
      router.push(`/chessboard?mode=online&gameId=${data.id}&time=${gameTime}`);
    } catch {
      toast.error(t.gameCreateError);
    }
  };

  const loadMoreGames = async () => {
    if (!nextCursor || isLoadingGames) return;
    setIsLoadingGames(true);
    try {
      const page = await getOpenGames(nextCursor);
      setOpenGames((previous) => {
        const known = new Set(previous.map((game) => game.id));
        return [...previous, ...page.games.filter((game) => !known.has(game.id))];
      });
      setNextCursor(page.nextCursor);
    } catch {
      toast.error(t.gameSearchError || "Impossibile caricare altre partite.");
    } finally {
      setIsLoadingGames(false);
    }
  };

  // Il nome di chi ospita manca se il suo profilo è privato.
  const describeGame = (game: GameSummary) => {
    const host = allUsers.find(({ id }) => id === game.host_id);
    const rating = host?.ratings?.[getTimeCategory(game.time)];
    return [host?.username && `${host.username}${rating ? ` (${rating})` : ''}`, formatDuration(game.time, t.dayLetter)]
      .filter(Boolean)
      .join(' · ');
  };

  // Le proprie partite stanno nell'elenco a parte: non ci si può entrare come avversario.
  const joinableGames = openGames.filter((game) => game.host_id !== user?.id);
  const ownGames = [
    ...inbox.games.map((game) => ({
      ...game,
      title: formatText(t.gameAgainst, { name: game.name }),
      note: game.myTurn ? t.yourTurn : formatText(t.turnOf, { name: game.name }),
    })),
    ...inbox.waiting.map((game) => ({
      ...game,
      title: game.name,
      note: game.invitedName === null
        ? t.waitingOpponent
        : formatText(game.declined ? t.inviteDeclined : t.waitingFriend, { name: game.invitedName || t.deletedPlayer }),
    })),
  ];

  const validateNumber = (value: string, max: number) => {
    let num = value.replace(/\D/g, '');
    num = num === '' ? '' : Math.min(parseInt(num), max).toString();
    return num;
  };

  return (
    <div className="bv-page">
      <div className="bv-nav-slot">
        <NavBar current={1} />
      </div>

      <main className="bv-page-with-nav relative flex min-h-screen flex-col items-center overflow-y-auto pb-12 text-[var(--bv-text)]">

        {/* Main content */}
        <div className="z-10 flex w-full max-w-5xl flex-col items-center px-4 py-10 sm:py-14">
          <h1 className="bv-page-title text-center">
            {t.onlineMode || "Modalità Online"}
          </h1>

          {/* Game buttons */}
          <div className="mb-10 mt-8 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
            <button
              onClick={handleCreateGame}
              className="bv-button-primary group px-8 text-base sm:text-lg"
            >
              <span className="relative flex items-center">
                <Plus aria-hidden="true" className="mr-2 h-5 w-5" />
                <span>{t.createGame || "Crea Partita"}</span>
              </span>
            </button>

            <button
              onClick={handleSearchGame}
              className="bv-button-secondary group px-8 text-base sm:text-lg"
            >
              <span className="relative flex items-center">
                <Search aria-hidden="true" className="mr-2 h-5 w-5" />
                <span>{t.findGame || "Cerca Partita"}</span>
              </span>
            </button>

            <Link href="/games" className="bv-button-ghost px-8 text-base sm:text-lg">
              <History aria-hidden="true" className="h-5 w-5" />
              {t.myGames}
            </Link>
          </div>

          {inbox.invites.length + ownGames.length > 0 && (
            <section aria-labelledby="own-games" className="bv-glass mb-6 w-full max-w-4xl rounded-3xl p-5 sm:p-8">
              <h2 id="own-games" className="mb-4 text-2xl font-semibold">{t.yourGames}</h2>
              <ul className="divide-y divide-[var(--bv-line)]">
                {inbox.invites.map((invite) => (
                  <li key={invite.gameId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <strong className="block break-words text-lg">{formatText(t.inviteReceived, { name: invite.name })}</strong>
                      <span className="text-sm text-[var(--bv-muted)]">{formatDuration(invite.time, t.dayLetter)} · {t.playedBlack}</span>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => answerInvite(invite, true)} className="bv-button-primary text-sm">{t.accept}</button>
                      <button type="button" onClick={() => answerInvite(invite, false)} className="bv-button-ghost text-sm">{t.decline}</button>
                    </div>
                  </li>
                ))}
                {ownGames.map((game) => (
                  <li key={game.gameId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <strong className="block break-words text-lg">{game.title}</strong>
                      <span className="text-sm text-[var(--bv-muted)]">{game.note} · {formatDuration(game.time, t.dayLetter)}</span>
                    </div>
                    <Link href={chessboardUrl({ id: game.gameId, time: game.time })} className="bv-button-primary text-sm">
                      {t.openGame}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Partite pubbliche in attesa di un avversario */}
          <div className={`bv-glass w-full max-w-4xl rounded-3xl border p-5 shadow-2xl sm:p-8 ${darkMode ? 'border-slate-700' : 'border-white/50'}`}>
            <h2 className="text-2xl font-semibold mb-6">
              {t.openGames}
            </h2>

            <div className="overflow-y-auto max-h-[400px] pr-2 custom-scrollbar">
              <div className="space-y-4">
                {joinableGames.map((game) => (
                  <div
                    key={game.id}
                    className={`bv-glass-soft flex flex-col justify-between gap-3 rounded-2xl p-4 transition-all duration-300 sm:flex-row sm:items-center ${darkMode ? 'bg-slate-700 hover:bg-slate-600' : 'bg-white/60 hover:bg-white/80'}`}
                  >
                    <div className="flex-grow">
                      <h3 className="font-bold text-lg">{game.name}</h3>
                      <div className="flex flex-wrap gap-x-6 text-sm mt-1">
                        <span>{describeGame(game)}</span>
                        <span className="opacity-75">
                          {new Intl.DateTimeFormat(language, {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          }).format(new Date(game.created_at))}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJoinGame(game)}
                      className={`px-4 py-2 rounded-full text-white text-sm font-medium ${darkMode ? 'bg-blue-600 hover:bg-blue-500' : 'bg-green-600 hover:bg-green-500'} transition-colors disabled:opacity-50`}
                    >
                      {t.joinGame || "Partecipa"}
                    </button>
                  </div>
                ))}
                {!isLoadingGames && joinableGames.length === 0 && (
                  <p className="rounded-xl border border-dashed border-current/20 p-8 text-center opacity-75">
                    {t.noGamesAvailable || "Nessuna partita pubblica disponibile al momento."}
                  </p>
                )}
              </div>
              {nextCursor && (
                <button
                  type="button"
                  onClick={loadMoreGames}
                  disabled={isLoadingGames}
                  className={`mx-auto mt-5 block rounded-full px-5 py-2 text-sm font-semibold transition-colors disabled:opacity-50 ${darkMode ? 'bg-slate-700 hover:bg-slate-600' : 'bg-white hover:bg-green-50'}`}
                >
                  {isLoadingGames ? (t.loading || "Caricamento...") : (t.loadMore || "Carica altre")}
                </button>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Modals */}
      {showModal && (
        <div className="bv-modal-backdrop fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="online-modal-title"
            className={`bv-glass-strong relative max-h-[92svh] w-full max-w-lg overflow-y-auto rounded-3xl border p-5 shadow-2xl sm:p-8 ${darkMode ? 'border-slate-700 text-white' : 'border-white/80 text-green-900'}`}
          >
            <button
              type="button"
              aria-label={t.close || "Chiudi"}
              onClick={() => setShowModal(false)}
              className={`absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-xl ${darkMode ? 'hover:bg-slate-700' : 'hover:bg-gray-100'}`}
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>

            {/* Search Game Modal */}
            {modalType === 'search' && (
              <>
                <h3 id="online-modal-title" className="text-2xl font-bold mb-6">{t.findGame || "Cerca Partita"}</h3>

                {/* Tab buttons */}
                <div className="bv-tabs mb-6">
                  <button
                    type="button"
                    className={`flex-1 pb-3 font-medium ${modalTab === 'search' ? `border-b-2 ${darkMode ? 'border-blue-500' : 'border-green-500'}` : ''}`}
                    onClick={() => setModalTab('search')}
                  >
                    {t.searchGame || "Cerca Partita"}
                  </button>
                  <button
                    type="button"
                    className={`flex-1 pb-3 font-medium ${modalTab === 'id' ? `border-b-2 ${darkMode ? 'border-blue-500' : 'border-green-500'}` : ''}`}
                    onClick={() => setModalTab('id')}
                  >
                    {t.joinById || "Cerca tramite ID"}
                  </button>
                </div>

                {/* Tab content */}
                {modalTab === 'search' ? (
                  <div className="space-y-4">
                    <p>{t.searchGameDescription || "Cerca una partita disponibile tra quelle attualmente in attesa di giocatori."}</p>
                    <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                      {joinableGames.slice(0, 8).map((game) => (
                        <button
                          type="button"
                          key={game.id}
                          onClick={() => handleJoinGame(game)}
                          className={`flex w-full items-center justify-between gap-3 rounded-2xl p-4 text-left transition-colors ${darkMode ? 'bg-slate-800 hover:bg-slate-700' : 'bg-green-50 hover:bg-green-100'}`}
                        >
                          <span className="min-w-0">
                            <strong className="block truncate">{game.name}</strong>
                            <span className="text-sm opacity-75">
                              {describeGame(game)}
                            </span>
                          </span>
                          <span className="shrink-0 text-sm font-bold">
                            {t.joinGame || "Partecipa"}
                          </span>
                        </button>
                      ))}
                      {!isLoadingGames && joinableGames.length === 0 && (
                        <p className={`rounded-2xl border border-dashed p-5 text-center text-sm ${darkMode ? 'border-slate-700' : 'border-green-200'}`}>
                          {t.noGamesAvailable || "Nessuna partita pubblica disponibile al momento."}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p>{t.enterGameId || "Inserisci l'ID della partita a cui vuoi unirti:"}</p>
                    <input
                      type="text"
                      aria-label={t.inviteCode}
                      value={gameId}
                      onChange={(e) => setGameId(e.target.value)}
                      placeholder={t.gameIdExample}
                      className="bv-input"
                    />
                  </div>
                )}

                {modalTab === 'id' && (
                  <div className="mt-8 flex justify-end">
                    <button
                      type="button"
                      onClick={handleJoinByCode}
                      className={`px-6 py-2 rounded-full font-medium text-white ${darkMode ? 'bg-blue-600 hover:bg-blue-500' : 'bg-green-600 hover:bg-green-500'} transition-colors`}
                    >
                      {t.joinGame || "Partecipa"}
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Create Game Modal */}
            {modalType === 'create' && (
              <>
                <h3 id="online-modal-title" className="text-2xl font-bold mb-6">{t.createGame || "Crea Partita"}</h3>

                <div className="space-y-5">
                  <div>
                    <label htmlFor="new-game-name" className="block mb-2 font-medium">{t.gameName || "Nome della partita"}:</label>
                    <input
                      id="new-game-name"
                      type="text"
                      maxLength={80}
                      value={gameName}
                      onChange={(e) => setGameName(e.target.value)}
                      placeholder={t.gameNamePlaceholder || "Inserisci un nome..."}
                      className="bv-input"
                    />
                  </div>

                  {/* <div>
                    <label className="block mb-2 font-medium">{t.maxPlayers || "Numero massimo di giocatori"}:</label>
                    <div className="flex items-center gap-3">
                      <input 
                        type="range" 
                        min="2" 
                        max="8" 
                        value={maxPlayers}
                        onChange={(e) => setMaxPlayers(parseInt(e.target.value))}
                        className={`flex-grow h-2 rounded-lg appearance-none ${darkMode ? 'bg-slate-600' : 'bg-green-200'} cursor-pointer`}
                      />
                      <span className={`text-xl font-bold ${darkMode ? 'text-blue-400' : 'text-green-600'}`}>{maxPlayers}</span>
                    </div>
                  </div> */}

                  <div className="mb-6">
                    <div className="flex justify-between items-center mb-2">
                      <h3 className={`text-sm font-medium ${darkMode ? 'text-white' : 'text-gray-600'}`}>
                        {t.gameTime || "Tempo di gioco"}:
                      </h3>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <label htmlFor="new-game-days" className={`block text-sm ${darkMode ? 'text-white' : 'text-gray-600 mb-1'}`}>
                          {t.days || "Giorni"}
                        </label>
                        <input
                          id="new-game-days"
                          type="text"
                          inputMode="numeric"
                          value={days}
                          onChange={(e) => setDays(validateNumber(e.target.value, 99))}
                          className="bv-input text-center"
                          placeholder="0"
                        />
                      </div>
                      <div>
                        <label htmlFor="new-game-hours" className={`block text-sm ${darkMode ? 'text-white' : 'text-gray-600 mb-1'}`}>
                          {t.hours || "Ore"}
                        </label>
                        <input
                          id="new-game-hours"
                          type="text"
                          inputMode="numeric"
                          value={hours}
                          onChange={(e) => setHours(validateNumber(e.target.value, 23))}
                          className="bv-input text-center"
                          placeholder="0"
                        />
                      </div>
                      <div>
                        <label htmlFor="new-game-minutes" className={`block text-sm ${darkMode ? 'text-white' : 'text-gray-600 mb-1'}`}>
                          {t.minutes || "Minuti"}
                        </label>
                        <input
                          id="new-game-minutes"
                          type="text"
                          inputMode="numeric"
                          value={minutes}
                          onChange={(e) => setMinutes(validateNumber(e.target.value, 59))}
                          className="bv-input text-center"
                          placeholder="0"
                        />
                      </div>
                      <div>
                        <label htmlFor="new-game-seconds" className={`block text-sm ${darkMode ? 'text-white' : 'text-gray-600 mb-1'}`}>
                          {t.seconds || "Secondi"}
                        </label>
                        <input
                          id="new-game-seconds"
                          type="text"
                          inputMode="numeric"
                          value={seconds}
                          onChange={(e) => setSeconds(validateNumber(e.target.value, 59))}
                          className="bv-input text-center"
                          placeholder="0"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center">
                    <input
                      type="checkbox"
                      id="private-game"
                      checked={isPrivate}
                      onChange={(e) => setIsPrivate(e.target.checked)}
                      className="w-5 h-5 rounded cursor-pointer accent-emerald-700"
                    />
                    <label htmlFor="private-game" className="ml-2 cursor-pointer">
                      {t.privateGame || "Partita privata (solo su invito)"}
                    </label>
                  </div>

                  <div className={`p-4 rounded-lg ${darkMode ? 'bg-slate-700/50' : 'bg-green-50'}`}>
                    <p className="font-medium">{t.gameDetails || "Dettagli partita"}:</p>
                    <ul className="mt-2 space-y-1 text-sm opacity-80">
                      <li>• {t.mode}: {t[getTimeCategory(gameTime)]}</li>
                      <li>• {t.timePerPlayer}: {formatDuration(gameTime, t.dayLetter)}</li>
                    </ul>
                  </div>
                </div>

                <div className="mt-8 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className={`px-6 py-2 rounded-full font-medium ${darkMode ? 'text-slate-300 hover:bg-slate-700' : 'text-green-800 hover:bg-green-50'}`}
                  >
                    {t.cancel || "Annulla"}
                  </button>
                  <button
                    type="button"
                    onClick={handleStartGame}
                    className={`px-6 py-2 rounded-full font-medium text-white ${darkMode ? 'bg-blue-600 hover:bg-blue-500' : 'bg-green-600 hover:bg-green-500'} transition-colors`}
                  >
                    {t.createAndStart || "Crea e Avvia"}
                  </button>
                </div>
              </>
            )}

            {modalType === 'created' && createdGame && (
              <>
                <div className={`mb-5 flex h-14 w-14 items-center justify-center rounded-2xl ${darkMode ? 'bg-emerald-400/15 text-emerald-300' : 'bg-emerald-100 text-emerald-700'}`}>
                  <span aria-hidden="true" className="text-2xl">✓</span>
                </div>
                <h3 id="online-modal-title" className="text-2xl font-bold">
                  {t.gameCreated || "Partita privata creata"}
                </h3>
                <p className="mt-2 opacity-75">
                  {t.shareInviteCode || "Condividi questo codice con la persona che vuoi invitare."}
                </p>
                <div className={`mt-6 rounded-2xl border p-4 ${darkMode ? 'border-slate-700 bg-slate-800' : 'border-emerald-200 bg-emerald-50'}`}>
                  <span className="text-sm font-semibold opacity-70">
                    {t.inviteCode || "Codice invito"}
                  </span>
                  <div className="mt-2 flex items-center gap-3">
                    <code className="min-w-0 flex-1 break-all text-sm font-semibold">
                      {createdGame.join_code}
                    </code>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!createdGame.join_code) return;
                        await navigator.clipboard.writeText(createdGame.join_code);
                        toast.success(t.codeCopied || "Codice copiato.");
                      }}
                      className={`shrink-0 rounded-xl px-3 py-2 text-sm font-bold ${darkMode ? 'bg-slate-700 hover:bg-slate-600' : 'bg-white hover:bg-emerald-100'}`}
                    >
                      {t.copy || "Copia"}
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => router.push(`/chessboard?mode=online&gameId=${createdGame.id}&time=${createdGame.time}`)}
                  className={`mt-6 w-full rounded-full px-6 py-3 font-bold text-white ${darkMode ? 'bg-blue-600 hover:bg-blue-500' : 'bg-green-600 hover:bg-green-500'}`}
                >
                  {t.goToBoard || "Vai alla scacchiera"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default OnlinePage;
