import React, { useCallback, useState, useEffect, useMemo, useRef, JSX } from 'react';
import dynamic from 'next/dynamic';
import { Box, Grid3X3, Volume2, VolumeX } from 'lucide-react';
import Avatar from './Avatar';
import Piece from './Piece';
import {
    clearMoveHighlights,
    showPiece,
    getEnpassant,
    setWhiteCastling,
    setBlackCastling,
} from '../pieceLogic';
import { usePieceContext } from './PieceContext';
import PromotionModal from './PromotionModal';
import CheckMateModal from './CheckMateModal';
import ChessTimer from './ChessTimer';
import TimerModal from './TimerModal';
import Sidebar from './SideBar';
import ChessMoves from './ChessMoves';
import MovesModal from './MovesModal';
import MoveList from './MoveList';
import ReviewControls from './ReviewControls';
import OnlineGamePanel, { chessboardUrl } from './OnlineGamePanel';
import ChallengePanel from './ChallengePanel';
import GameAnalysis from './GameAnalysis';
import GameResultModal from './GameResultModal';
import { setChallengeComplete } from '../../../services/challengeComplete';
import { rememberGuestSolution } from '../../../services/dailyChallenge';
import { supabase } from '../../../lib/supabase';
import { debugLog } from '../../../lib/debug';
import { useSearchParams } from 'next/navigation';
import { Chess, type Square } from 'chess.js';
import toast from 'react-hot-toast';
import { runGameAction, submitGameMove, type StoredGameMove } from '../../../services/games';
import type { GameSummary } from '../../types/domain';
import {
    parseFenBoard,
    replayStoredMoves,
    STANDARD_START_FEN,
} from '../../lib/chessState';
import {
    applyUciMove,
    chooseFallbackMove,
    isLegalUciMove,
    normalizeStockfishDifficulty,
    stockfishDepthForDifficulty,
    STOCKFISH_LEVELS,
} from '../../lib/stockfish';
import { getLegalMoveTargets } from '../../lib/chessView';
import { askStockfish, loadStockfish } from '../../lib/engine';
import { formatText } from '../../lib/formatText';
import { getClocks, getMoveRows, getOnlineOutcome, getPositionOutcome, getReviewPositions, mergeMoves } from '../../lib/gameRecord';
import { describeOutcome } from '../../lib/outcomeText';
import type { FlaggedMove } from '../../lib/analysis';
import { getTimeCategory } from '../../lib/timeCategory';
import { areSoundsEnabled, playSound, setSoundsEnabled, soundForMove } from '../../lib/sounds';
import { onReturn } from '../../lib/onReturn';

function Loading3D() {
    const { t } = usePieceContext();
    return (
        <div className="grid h-full place-items-center text-base font-semibold text-[var(--bv-muted)]">
            {t.loading3d}
        </div>
    );
}

const ChessBoard3D = dynamic(() => import('./ChessBoard3D'), {
    ssr: false,
    loading: Loading3D,
});

// Margine prima di segnare il tempo scaduto: una mossa già inviata può essere in arrivo.
const TIMEOUT_GRACE_MS = 1_500;
const TIMEOUT_RETRY_MS = 5_000;
// Ai livelli bassi il motore risponde in pochi millisecondi: senza pausa le due mosse si confondono.
const MIN_THINKING_MS = 500;

type BoardView = '2d' | '3d';

// Sopprimi silenziosamente i NotFoundError generati da React quando prova a rimuovere un nodo già rimosso
const letters = ["a", "b", "c", "d", "e", "f", "g", "h"];
const numbers = [8, 7, 6, 5, 4, 3, 2, 1];

export function getLetters() {
    return letters;
}

/**
 * Renders the main ChessBoard component, supporting multiple game modes (online, AI, challenge).
 * Handles board state, move logic, check/checkmate detection, promotion, castling, and UI effects.
 * Integrates with Supabase for real-time online play and move synchronization.
 * 
 * @param props - Component props
 * @param props.mode - The game mode ('online', 'ai', 'challenge', etc.)
 * @param props.time - Initial time for the chess timer (in seconds)
 * @param props.fen_challenge - Optional FEN string for challenge mode starting position
 * @param props.check_moves - Optional number of moves to check in challenge mode
 * @param props.gameData - Optional game data object (used in online mode)
 * @param props.onGameChange - Reloads the online game and returns its current state
 * 
 * @returns The rendered ChessBoard component with all interactive chess features and modals.
*/
export default function ChessBoard({ mode, time, fen_challenge, check_moves, gameData, onGameChange }: { mode: string, time: number, fen_challenge?: string, check_moves?: number, gameData?: GameSummary, onGameChange?: () => Promise<GameSummary | null> }) {

    const [isInCheck, setIsInCheck] = useState(false);
    // Mosse della partita: online arrivano dal database, altrove si aggiungono qui.
    const [movesList, setMovesList] = useState<StoredGameMove[]>([]);
    const movesRef = useRef<StoredGameMove[]>([]);
    const drawnRef = useRef(false);
    // Vero se nella sfida il Nero ha dovuto rispondere con una mossa non prevista.
    const offScript = useRef(false);
    const moveInFlight = useRef(false);
    const [serverOffset, setServerOffset] = useState(0);
    const [lastMove, setLastMove] = useState<string | null>(null);
    const searchParams = useSearchParams();
    const gameId = searchParams.get('gameId') || '';
    const stockfishDifficulty = normalizeStockfishDifficulty(searchParams.get('difficulty'));
    const stockfishDepth = stockfishDepthForDifficulty(stockfishDifficulty);
    const stockfishLevel = STOCKFISH_LEVELS[stockfishDifficulty - 1];
    const { isGameOver, setIsGameOver, selectedPiece, setSelectedPiece, user, allUsers, challenges, setChallenges, darkMode, language, t } = usePieceContext();
    const [boardView, setBoardView] = useState<BoardView>('2d');
    const [soundsOn, setSoundsOn] = useState(true);
    const [reviewed, setReviewed] = useState<FlaggedMove | null>(null);
    // Mosse già giocate nella posizione che si sta rivedendo; null per quella finale.
    const [reviewPly, setReviewPly] = useState<number | null>(null);
    const boardRef = useRef<HTMLDivElement>(null);

    const hostUser = allUsers.find((u) => u.id === gameData?.host_id);
    const guestUser = allUsers.find((u) => u.id === gameData?.guest_id);
    const timeCategory = getTimeCategory(gameData?.time ?? 0);
    const hostRating = hostUser?.ratings?.[timeCategory];
    const guestRating = guestUser?.ratings?.[timeCategory];

    // Una mossa appena salvata: serve anche a stimare l'ora del server.
    const receiveMove = useCallback((move: StoredGameMove) => {
        if (move.created_at) setServerOffset(Date.parse(move.created_at) - Date.now());
        setMovesList((current) => mergeMoves(current, [move]));
    }, []);

    // L'esito della partita precedente non deve chiudere quella nuova.
    useEffect(() => {
        setIsGameOver('');
    }, [setIsGameOver]);

    useEffect(() => {
        if (mode === 'online' && gameId) {
            debugLog('🚀 Inizializzo realtime per gameId:', gameId);
            const loadMoves = () => {
                supabase
                    .from('game_moves')
                    .select('*')
                    .eq('game_id', gameId)
                    .order('ply', { ascending: true })
                    .then(({ data }) => {
                        if (data) setMovesList((current) => mergeMoves(current, data as StoredGameMove[]));
                    });
            };
            const channel = supabase
                .channel('game-moves-listen')
                .on(
                    'postgres_changes',
                    {
                        event: 'INSERT',
                        schema: 'public',
                        table: 'game_moves',
                        filter: `game_id=eq.${gameId}`
                    },
                    (payload) => receiveMove(payload.new as StoredGameMove)
                )
                // Vale anche quando il canale si ricollega dopo una caduta di rete.
                .subscribe((status) => {
                    if (status === 'SUBSCRIBED') loadMoves();
                });
            loadMoves();
            const stopWatching = onReturn(loadMoves);

            return () => {
                stopWatching();
                supabase.removeChannel(channel);
            };
        }
    }, [mode, gameId, receiveMove]);

    const squares: JSX.Element[] = [];

    const isEnPassant = true;

    useEffect(() => {
        getEnpassant(isEnPassant);
    }, [isEnPassant]);

    const initialFEN = (fen_challenge && mode === 'challenge')
        ? fen_challenge
        : STANDARD_START_FEN;
    const [fenState, setFenState] = useState(initialFEN);
    const [board, setBoard] = useState<string[][]>(parseFenBoard(initialFEN));
    const [isWhite, setIsWhite] = useState(initialFEN.split(" ")[1] === "w");
    const [showPromotionDiv, setShowPromotionDiv] = useState(false);
    const [promotionResolved, setPromotionResolved] = useState<((value: string) => void) | null>(null);
    const [isDrawState, setIsDrawState] = useState(false);
    const [showCheckMateDiv, setShowCheckMateDiv] = useState(false);
    const [showTimerDiv, setTimerDiv] = useState(false);
    const [showMovesDiv, setShowMovesDiv] = useState(false);
    const [checkMoves, setCheckMoves] = useState<number>(check_moves ?? 0);

    const [cpuMoves, setCpuMoves] = useState<string[]>([]);
    const [cpuIndex, setCpuIndex] = useState(0);
    const [cpuMoveInProgress, setCpuMoveInProgress] = useState(false);
    const [engineFailed, setEngineFailed] = useState(false);

    const [shouldRotate, setShouldRotate] = useState(false);
    /** Casella raggiungibile con Tab; dentro la scacchiera ci si muove con le frecce. */
    const [keyboardSquare, setKeyboardSquare] = useState<string | null>(null);

    useEffect(() => {
        const savedView = window.localStorage.getItem('boardverse-board-view');
        if (savedView === '2d' || savedView === '3d') {
            setBoardView(savedView);
        }
        setSoundsOn(areSoundsEnabled());
    }, []);

    useEffect(() => {
        document.body.classList.toggle('boardverse-3d-active', boardView === '3d');
        return () => document.body.classList.remove('boardverse-3d-active');
    }, [boardView]);

    const legalMoveTargets = useMemo(
        () => selectedPiece ? getLegalMoveTargets(fenState, selectedPiece) : [],
        [fenState, selectedPiece],
    );

    const changeBoardView = (view: BoardView) => {
        setBoardView(view);
        window.localStorage.setItem('boardverse-board-view', view);
    };

    const fenParts = initialFEN.split(" ");
    const castlingField = fenParts[2] || '-';
    const [whiteKingSide, setWhiteKingSide] = useState(castlingField.includes('K'));
    const [whiteQueenSide, setWhiteQueenSide] = useState(castlingField.includes('Q'));
    const [blackKingSide, setBlackKingSide] = useState(castlingField.includes('k'));
    const [blackQueenSide, setBlackQueenSide] = useState(castlingField.includes('q'));

    useEffect(() => {
        if (mode !== 'challenge' || challenges.length > 0) return;

        let active = true;
        import('../../../services/challenge')
            .then(({ getChallenge }) => getChallenge())
            .then((catalog) => {
                if (active) setChallenges(catalog);
            })
            .catch((error) => console.error('Impossibile caricare le challenge:', error));

        return () => {
            active = false;
        };
    }, [challenges.length, mode, setChallenges]);
    useEffect(() => {
        setWhiteCastling(whiteKingSide || whiteQueenSide);
    }, [whiteKingSide, whiteQueenSide]);

    useEffect(() => {
        setBlackCastling(blackKingSide || blackQueenSide);
    }, [blackKingSide, blackQueenSide]);

    const challenge = mode === 'challenge'
        ? challenges.find((candidate) => candidate.fen === fen_challenge)
        : undefined;

    // Risposte previste del Nero per la sfida aperta.
    useEffect(() => {
        setCpuMoves(challenge?.cpu_moves ?? []);
    }, [challenge]);

    useEffect(() => {
        setFenState(initialFEN);
        setBoard(parseFenBoard(initialFEN));
        setIsWhite(initialFEN.split(" ")[1] === "w");
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, fen_challenge]);

    useEffect(() => {
        if (isGameOver !== '') {
            setTimerDiv(true);
        }
    }, [isGameOver]);

    useEffect(() => {
        if (!selectedPiece) clearMoveHighlights();
    }, [selectedPiece]);

    //-----------------------------------------------------------------------------
    useEffect(() => {
        if (mode !== 'online') return;

        // Pulisci soltanto lo stato interattivo della scacchiera.
        clearMoveHighlights();

        // 2) Ricostruisci la board dal FEN in stato
        let position;
        try {
            position = replayStoredMoves(initialFEN, movesList);
        } catch (error) {
            console.error('Invalid online move history:', error);
            toast.error(t.invalidGameHistory);
            return;
        }
        const latest = movesList.at(-1);
        setBoard(position.board);
        setFenState(position.fen);
        setIsWhite(position.turn === 'w');
        setIsInCheck(position.isCheck);
        setLastMove(latest ? `${latest.from_sq}${latest.to_sq}` : null);
        // È arrivata una mossa: un tempo scaduto segnato poco prima non vale più.
        setIsGameOver('');
    }, [movesList, mode, initialFEN, setIsGameOver, t]);

    const isPlayer = Boolean(
        mode === 'online' && user && gameData
        && (user.id === gameData.host_id || user.id === gameData.guest_id),
    );
    const onlineOutcome = useMemo(
        () => (mode === 'online' && gameData ? getOnlineOutcome(gameData, movesList) : null),
        [gameData, mode, movesList],
    );
    const isOver = useMemo(
        () => (mode === 'online' ? onlineOutcome : getPositionOutcome(initialFEN, movesList)) !== null,
        [initialFEN, mode, movesList, onlineOutcome],
    );
    const clocks = useMemo(
        () => (mode === 'online' ? getClocks(time, movesList, gameData?.completed_at) : undefined),
        [gameData?.completed_at, mode, movesList, time],
    );

    // Il risultato lo decide il database. Matto e patta li registra insieme alla
    // mossa, quindi basta rileggere la partita; il tempo scaduto va segnalato.
    const gameStatus = gameData?.status;
    const decidedByPosition = onlineOutcome !== null;
    useEffect(() => {
        if (!isPlayer || gameStatus !== 'playing') return;
        if (decidedByPosition) {
            void onGameChange?.();
            return;
        }
        if (!isGameOver) return;

        const claimTimeout = async () => {
            try {
                await runGameAction('claim_timeout', gameId);
            } catch (error) {
                // Per il database può restare ancora un attimo: si riprova.
                console.warn('Timeout not accepted yet:', error);
            }
            await onGameChange?.();
        };
        const timeout = window.setTimeout(claimTimeout, TIMEOUT_GRACE_MS);
        const retry = window.setInterval(claimTimeout, TIMEOUT_RETRY_MS);
        return () => {
            window.clearTimeout(timeout);
            window.clearInterval(retry);
        };
    }, [decidedByPosition, gameId, gameStatus, isGameOver, isPlayer, onGameChange]);

    // Un suono per ogni nuova mossa e uno alla fine, non quando si riapre una partita.
    const isFinished = isOver || (mode !== 'online' && isGameOver !== '');
    const heard = useRef({ moves: movesList.length, finished: isFinished });
    useEffect(() => {
        const previous = heard.current;
        heard.current = { moves: movesList.length, finished: isFinished };
        if (!soundsOn) return;
        if (isFinished && !previous.finished) {
            playSound('end');
        } else if (movesList.length === previous.moves + 1) {
            const row = getMoveRows(initialFEN, movesList).at(-1);
            playSound(soundForMove(row?.black ?? row?.white ?? ''));
        }
    }, [initialFEN, isFinished, movesList, soundsOn]);

    const toggleSounds = () => {
        setSoundsEnabled(!soundsOn);
        setSoundsOn(!soundsOn);
        if (!soundsOn) playSound('move');
    };

    // A partita finita si possono riguardare tutte le mosse.
    const canReview = isFinished && mode !== 'challenge' && movesList.length > 0;
    const reviewPositions = useMemo(
        () => (canReview ? getReviewPositions(initialFEN, movesList) : []),
        [canReview, initialFEN, movesList],
    );
    const lastPly = reviewPositions.length - 1;
    const shownPly = reviewed ? reviewed.ply - 1 : reviewPly ?? lastPly;
    const shownPosition = reviewPositions[shownPly];
    const isReviewing = shownPosition !== undefined && shownPly < lastPly;

    const showPly = useCallback((ply: number) => {
        setReviewed(null);
        setReviewPly(ply < lastPly ? ply : null);
    }, [lastPly]);

    const reviewMove = (move: FlaggedMove | null) => {
        setReviewed(move);
        setReviewPly(null);
        boardRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };

    // La finestra di fine partita si apre solo se la partita finisce adesso.
    const [resultDismissed, setResultDismissed] = useState(gameData?.status === 'complete');

    // Quando entrambi hanno accettato la rivincita, si passa alla nuova partita.
    const initialRematchId = useRef(gameData?.rematch_game_id ?? null);
    const rematchId = gameData?.rematch_game_id;
    useEffect(() => {
        if (mode === 'online' && rematchId && !initialRematchId.current) {
            window.location.assign(chessboardUrl({ id: rematchId, time }));
        }
    }, [mode, rematchId, time]);

    // Aggiunge una mossa giocata su questo dispositivo. La ripetizione si vede
    // solo dall'intera sequenza: restituisce true se la partita è patta.
    const recordLocalMove = useCallback((move: { from: string; to: string; promotion?: string }) => {
        const updated = [
            ...movesRef.current,
            { from_sq: move.from, to_sq: move.to, promotion: move.promotion, ply: movesRef.current.length + 1 },
        ];
        movesRef.current = updated;
        setMovesList(updated);
        drawnRef.current = replayStoredMoves(initialFEN, updated).isDraw;
        return drawnRef.current;
    }, [initialFEN]);

    // Il motore pesa 1,8 MB: si scarica mentre il giocatore pensa alla prima mossa.
    useEffect(() => {
        if (mode === 'ai') loadStockfish();
    }, [mode]);

    // Stockfish muove soltanto quando è il turno del nero. La richiesta viene
    // annullata se la posizione cambia, evitando risposte fuori ordine.
    useEffect(() => {
        if (mode !== 'ai') return;

        const currentPosition = new Chess(fenState);
        if (currentPosition.turn() !== 'b' || currentPosition.isGameOver() || drawnRef.current) return;

        const controller = new AbortController();
        let active = true;
        setCpuMoveInProgress(true);

        const playStockfishMove = async () => {
            try {
                const [reply] = await Promise.all([
                    engineFailed
                        ? chooseFallbackMove(fenState)!
                        : askStockfish(fenState, stockfishDepth, controller.signal).then(({ best }) => best),
                    new Promise((resolve) => { setTimeout(resolve, MIN_THINKING_MS); }),
                ]);
                if (!active) return;

                const engineResult = applyUciMove(fenState, reply, 'b');
                const { move: appliedMove, fen: newFen } = engineResult;
                const fromSquare = appliedMove.from;
                const toSquare = appliedMove.to;
                const castlingRights = newFen.split(' ')[2] ?? '-';
                const isDrawn = recordLocalMove(appliedMove);

                setBoard(engineResult.board);
                setFenState(newFen);
                setIsWhite(engineResult.turn === 'w');
                setWhiteKingSide(castlingRights.includes('K'));
                setWhiteQueenSide(castlingRights.includes('Q'));
                setBlackKingSide(castlingRights.includes('k'));
                setBlackQueenSide(castlingRights.includes('q'));
                setLastMove(`${fromSquare}${toSquare}`);
                setSelectedPiece(null);
                setIsInCheck(engineResult.isCheck);

                if (engineResult.isCheckmate) {
                    setIsDrawState(false);
                    setShowCheckMateDiv(true);
                } else if (engineResult.isDraw || isDrawn) {
                    setIsDrawState(true);
                    setShowCheckMateDiv(true);
                }
            } catch (error) {
                if (!active) return;
                console.error('Stockfish non disponibile:', error);
                // L'effetto riparte e risponde il motore semplice.
                setEngineFailed(true);
            } finally {
                if (active) setCpuMoveInProgress(false);
            }
        };

        void playStockfishMove();
        return () => {
            active = false;
            controller.abort();
        };
    }, [engineFailed, fenState, mode, recordLocalMove, setSelectedPiece, stockfishDepth]);

    useEffect(() => {

        if (cpuMoveInProgress) return;

        if (mode === 'challenge' && checkMoves === 0 && !new Chess(fenState).isGameOver()) {
            setShowMovesDiv(true);
        }
    }, [checkMoves, cpuMoveInProgress, fenState, mode]);

    //-----------------------------------------------------------------------------

    // Determine role and player status
    let isHost = false, isGuest = false, role: 'host' | 'guest' | 'spectator' = 'spectator';

    if (mode === 'online' && (!user || !gameData)) {
        return <div className="p-6 text-base">{t.loading}</div>;
    } else if (mode === 'online') {
        isHost = user!.id === gameData!.host_id;
        isGuest = user!.id === gameData!.guest_id;
        role = isHost ? 'host' : isGuest ? 'guest' : 'spectator';
    }

    function getLastMove(firstPosition: string, lastPosition: string) {
        setLastMove(`${firstPosition}${lastPosition}`);
    }

    function disableOtherMoves(possibleMoves: NodeListOf<HTMLDivElement>) {
        const possibleMoveIds = new Set([...possibleMoves].map((move) => move.id));
        const position = new Chess(fenState);
        const currentColor = position.turn();

        document.querySelectorAll<HTMLElement>('.board-square').forEach((square) => {
            const piece = position.get(square.id as Square);
            const canSelect = possibleMoveIds.has(square.id) || piece?.color === currentColor;
            square.style.pointerEvents = canSelect ? 'auto' : 'none';
        });
    }

    function enableOtherMoves() {
        clearMoveHighlights();
    }

    /** Chiede il pezzo solo quando la mossa è davvero una promozione. */
    async function choosePromotion(from: string, to: string): Promise<string | undefined> {
        const isPromotion = new Chess(fenState)
            .moves({ square: from as Square, verbose: true })
            .some((move) => move.to === to && move.promotion);
        if (!isPromotion) return undefined;
        return new Promise<string>((resolve) => {
            setShowPromotionDiv(true);
            setPromotionResolved(() => resolve);
        });
    }

    async function handleOnlineBoardClick(square: string) {
        if (!gameId || role === 'spectator' || onlineOutcome || moveInFlight.current) return;
        if (role !== (isWhite ? 'host' : 'guest')) return;

        const position = new Chess(fenState);
        if (position.get(square as Square)?.color === position.turn()) {
            enableOtherMoves();
            setSelectedPiece(square);
            disableOtherMoves(showPiece(square, isWhite, lastMove, fenState));
            return;
        }
        if (!selectedPiece) return;

        const from = selectedPiece;
        if (!position.moves({ square: from as Square, verbose: true }).some((move) => move.to === square)) {
            toast.error(t.illegalMove);
            setSelectedPiece(null);
            enableOtherMoves();
            return;
        }

        moveInFlight.current = true;
        try {
            const promotion = await choosePromotion(from, square);
            receiveMove(await submitGameMove(gameId, { from, to: square, promotion }));
        } catch (error) {
            console.error('Unable to submit online move:', error);
            // Il tempo può essere finito, o l'avversario può aver abbandonato.
            const current = await onGameChange?.();
            if (current?.status !== 'complete') toast.error(t.moveRejected);
        } finally {
            moveInFlight.current = false;
            setSelectedPiece(null);
            enableOtherMoves();
        }
    }

    async function handleLocalBoardClick(clickedSquare: string) {
        if (drawnRef.current) return;

        const chess = new Chess(fenState);
        const clickedPiece = chess.get(clickedSquare as Square);
        const currentColor = chess.turn();

        if (!selectedPiece) {
            if (clickedPiece?.color !== currentColor) return;
            setSelectedPiece(clickedSquare);
            const possibleMoves = showPiece(
                clickedSquare,
                currentColor === 'w',
                lastMove,
                fenState,
            );
            disableOtherMoves(possibleMoves);
            return;
        }

        const fromSquare = selectedPiece;
        if (clickedPiece?.color === currentColor) {
            setSelectedPiece(clickedSquare);
            enableOtherMoves();
            const possibleMoves = showPiece(
                clickedSquare,
                currentColor === 'w',
                lastMove,
                fenState,
            );
            disableOtherMoves(possibleMoves);
            return;
        }

        const targetSquare = clickedSquare;

        const promotion = await choosePromotion(fromSquare, targetSquare);

        let appliedMove;
        try {
            appliedMove = chess.move({
                from: fromSquare as Square,
                to: targetSquare as Square,
                promotion,
            });
        } catch {
            appliedMove = null;
        }

        if (!appliedMove) {
            toast.error(t.illegalMove);
            setSelectedPiece(null);
            enableOtherMoves();
            return;
        }

        const isDrawn = recordLocalMove(appliedMove);
        const newFen = chess.fen();
        const newFenParts = newFen.split(' ');
        const newCastlingRights = newFenParts[2] ?? '-';

        setBoard(parseFenBoard(newFen));
        setFenState(newFen);
        setIsWhite(chess.turn() === 'w');
        setWhiteKingSide(newCastlingRights.includes('K'));
        setWhiteQueenSide(newCastlingRights.includes('Q'));
        setBlackKingSide(newCastlingRights.includes('k'));
        setBlackQueenSide(newCastlingRights.includes('q'));
        getLastMove(fromSquare, targetSquare);
        setSelectedPiece(null);
        enableOtherMoves();

        const opponentInCheck = chess.isCheck();
        setIsInCheck(opponentInCheck);
        if (chess.isCheckmate()) {
            setIsDrawState(false);
            setShowCheckMateDiv(true);
            if (mode === 'challenge') {
                if (offScript.current) toast(t.challengeNotForced);
                else if (challenge) void saveSolution(challenge.id);
            }
        } else if (chess.isDraw() || isDrawn) {
            setIsDrawState(true);
            setShowCheckMateDiv(true);
        }

        if (!cpuMoveInProgress && checkMoves > 0) {
            setCheckMoves((previous) => Math.max(previous - 1, 0));
        }

        if (window.innerWidth < 768 && mode === 'multiplayer') {
            setShouldRotate((previous) => !previous);
        } else {
            setShouldRotate(false);
        }

        if (mode === 'challenge' && cpuIndex < cpuMoves.length && !chess.isGameOver() && !isDrawn) {
            replyInChallenge(newFen, cpuMoves[cpuIndex]);
        }
    }

    async function saveSolution(challengeId: number) {
        try {
            if (user) {
                await setChallengeComplete(challengeId, movesRef.current.map(
                    (move) => `${move.from_sq}${move.to_sq}${move.promotion ?? ''}`,
                ));
            } else {
                await rememberGuestSolution(challengeId);
            }
        } catch (error) {
            console.error('Unable to complete challenge:', error);
            toast.error(t.challengeSaveError);
        }
    }

    // La difesa gioca la mossa prevista dalla sfida. Se il giocatore ha scelto
    // un'altra mossa legale quella risposta può non esistere più: in quel caso
    // si usa una mossa legale qualsiasi, così la partita non resta bloccata.
    function replyInChallenge(fen: string, scriptedMove: string) {
        const reply = isLegalUciMove(fen, scriptedMove) ? scriptedMove : chooseFallbackMove(fen);
        if (!reply) return;
        if (reply !== scriptedMove) offScript.current = true;

        setCpuIndex((previous) => previous + 1);
        setCpuMoveInProgress(true);
        window.setTimeout(() => {
            const result = applyUciMove(fen, reply);
            const castlingRights = result.fen.split(' ')[2] ?? '-';
            recordLocalMove(result.move);
            setBoard(result.board);
            setFenState(result.fen);
            setIsWhite(result.turn === 'w');
            setWhiteKingSide(castlingRights.includes('K'));
            setWhiteQueenSide(castlingRights.includes('Q'));
            setBlackKingSide(castlingRights.includes('k'));
            setBlackQueenSide(castlingRights.includes('q'));
            setLastMove(`${result.move.from}${result.move.to}`);
            setIsInCheck(result.isCheck);
            setCpuMoveInProgress(false);
        }, 600);
    }

    //---------------------------------------------------------------------

    async function handleSquareClick(square: string) {
        if (isReviewing) return;
        if (mode === 'ai') {
            const currentTurn = new Chess(fenState).turn();
            if (cpuMoveInProgress || currentTurn === 'b') return;
        }
        if (mode === 'challenge' && cpuMoveInProgress) return;

        if (mode === 'online') {
            await handleOnlineBoardClick(square);
            return;
        }

        await handleLocalBoardClick(square);
    }

    function handleBoardKey(event: React.KeyboardEvent<HTMLDivElement>) {
        const cells = Array.from(event.currentTarget.children) as HTMLElement[];
        const index = cells.indexOf(event.target as HTMLElement);
        if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return;

        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            void handleSquareClick(cells[index].id);
            return;
        }
        // Durante la revisione le frecce scorrono le mosse.
        if (isReviewing) return;
        const column = index % 8;
        const next = event.key === 'ArrowLeft' && column > 0 ? index - 1
            : event.key === 'ArrowRight' && column < 7 ? index + 1
                : event.key === 'ArrowUp' ? index - 8
                    : event.key === 'ArrowDown' ? index + 8 : index;
        if (event.key.startsWith('Arrow')) event.preventDefault();
        if (next !== index) cells[next]?.focus();
    }

    const shownBoard = shownPosition ? parseFenBoard(shownPosition.fen) : board;
    const shownInCheck = shownPosition ? shownPosition.isCheck : isInCheck;
    const isWhiteToMove = shownPosition ? shownPosition.fen.split(' ')[1] === 'w' : isWhite;

    function createBoard() {

        squares.length = 0; // Reset squares array

        const rowIndexes = role === 'guest' ? [...Array(8).keys()].reverse() : [...Array(8).keys()];
        const colIndexes = role === 'guest' ? [...Array(8).keys()].reverse() : [...Array(8).keys()];

        for (const i of rowIndexes) {
            for (const j of colIndexes) {
                const squareId = `${letters[j]}${numbers[i]}`;
                const isLightSquare = (i + j) % 2 === 0;
                const showRank = j === colIndexes[0];
                const showFile = i === rowIndexes[rowIndexes.length - 1];
                const isShownMove = squareId === shownPosition?.from || squareId === shownPosition?.to;
                const reviewClass = !reviewed ? (isShownMove ? 'is-review-move' : '')
                    : squareId === reviewed.bestFrom || squareId === reviewed.bestTo ? 'is-review-best'
                        : squareId === reviewed.from || squareId === reviewed.to ? 'is-review-played' : '';
                const isCheckedKing = shownInCheck && shownBoard[i][j] === (isWhiteToMove ? 'K' : 'k');
                const piece = shownBoard[i][j];
                const pieceName = piece
                    ? `, ${t[`piece_${piece.toLowerCase()}`]} (${piece === piece.toUpperCase() ? t.white : t.black})`
                    : '';
                const isLegalTarget = legalMoveTargets.some((target) => target.square === squareId);
                squares.push(
                    <div
                        key={squareId}
                        id={squareId}
                        role="button"
                        tabIndex={(keyboardSquare ?? (role === 'guest' ? 'e7' : 'e2')) === squareId ? 0 : -1}
                        aria-label={`${squareId}${pieceName}${isLegalTarget ? `, ${t.legalMove}` : ''}`}
                        aria-pressed={selectedPiece === squareId}
                        onFocus={() => setKeyboardSquare(squareId)}
                        className={`board-square relative aspect-square w-full flex items-center justify-center transition-effect ${
                            darkMode
                                ? isLightSquare ? 'board-square-night-light' : 'board-square-night-dark'
                                : isLightSquare ? 'board-square-day-light' : 'board-square-day-dark'
                        } ${selectedPiece === squareId ? 'is-selected' : ''} ${isCheckedKing ? 'is-king-in-check' : ''} ${reviewClass} ${shouldRotate ? 'rotate-180' : ''}`}
                        onClick={() => {
                            handleSquareClick(squareId);
                        }}
                    >
                        {shownBoard[i][j] && <Piece type={shownBoard[i][j]} id={`${letters[j]}${numbers[i]}`} />}
                        {showRank && (
                            <span aria-hidden="true" className="board-coordinate left-1 top-0.5">
                                {squareId[1]}
                            </span>
                        )}
                        {showFile && (
                            <span aria-hidden="true" className="board-coordinate bottom-0 right-1">
                                {squareId[0]}
                            </span>
                        )}
                    </div>
                );
            }
        }
        return squares;
    }

    createBoard();

    const handlePromotionComplete = (piece: string) => {
        if (promotionResolved) {
            promotionResolved(piece);
            setPromotionResolved(null);
            setShowPromotionDiv(false);
        }
    };

    const handleCheckMateComplete = () => {
        setShowCheckMateDiv(false);
        setIsDrawState(false);
    };

    const handleMovesComplete = () => {
        setShowMovesDiv(false);
    };

    const handleTimerComplete = () => {
        setTimerDiv(false);
    };

    const nameOf = (profile: typeof hostUser, fallback: string) => profile?.username || profile?.email || fallback;
    const whiteName = mode === 'online' ? nameOf(hostUser, t.white) : t.white;
    const blackName = mode === 'online' ? nameOf(guestUser, t.black) : t.black;

    // Chi ha eliminato l'account non può accettare una rivincita.
    const canRematch = !(role === 'host' ? guestUser : hostUser)?.isDeleted;

    let outcomeText: string | null = null;
    if (onlineOutcome) outcomeText = describeOutcome(t, onlineOutcome, whiteName, blackName);
    const ratingChange = role === 'host' ? gameData?.host_rating_change : gameData?.guest_rating_change;
    if (outcomeText && role !== 'spectator' && typeof ratingChange === 'number') {
        outcomeText += ` ${formatText(t.ratingChange, {
            n: new Intl.NumberFormat(language, { signDisplay: 'exceptZero' }).format(ratingChange),
        })}`;
    }
    const localDraw = isDrawState ? getPositionOutcome(initialFEN, movesList) : null;
    const canAnalyse = isFinished && mode !== 'challenge' && movesList.length > 1;
    const hasWon = onlineOutcome?.result === (role === 'host' ? 'white' : 'black');

    const requestRematch = async () => {
        setResultDismissed(true);
        try {
            await runGameAction('request_rematch', gameId);
        } catch (error) {
            console.error('Unable to request a rematch:', error);
            toast.error(t.gameActionError);
        }
        await onGameChange?.();
    };

    const onlinePanel = isPlayer && gameData && user && (
        <OnlineGamePanel
            game={gameData}
            userId={user.id}
            opponentName={role === 'host' ? blackName : whiteName}
            canRematch={canRematch}
            moveCount={movesList.length}
            outcomeText={outcomeText}
            onGameChange={async () => onGameChange?.()}
        />
    );

    const reviewControls = canReview && (
        <ReviewControls positions={reviewPositions} ply={shownPly} onChange={showPly} />
    );

    const renderBoardViewSwitcher = (immersive = false) => (
        <div className={`board-view-switcher bv-glass-strong ${immersive ? 'board-view-switcher-immersive' : 'self-end sm:self-center xl:self-start'}`}>
            <div role="group" aria-label={t.boardViewLabel} className="flex gap-1">
                <button
                    type="button"
                    aria-pressed={boardView === '2d'}
                    onClick={() => changeBoardView('2d')}
                    className={boardView === '2d' ? 'is-active' : ''}
                >
                    <Grid3X3 aria-hidden="true" className="h-4 w-4" />
                    {t.boardView2D}
                </button>
                <button
                    type="button"
                    aria-pressed={boardView === '3d'}
                    onClick={() => changeBoardView('3d')}
                    className={boardView === '3d' ? 'is-active' : ''}
                >
                    <Box aria-hidden="true" className="h-4 w-4" />
                    {t.boardView3D}
                </button>
            </div>
            <button type="button" aria-label={t.sounds} aria-pressed={soundsOn} title={t.sounds} onClick={toggleSounds}>
                {soundsOn
                    ? <Volume2 aria-hidden="true" className="h-5 w-5" />
                    : <VolumeX aria-hidden="true" className="h-5 w-5" />}
            </button>
        </div>
    );

    const engineStatus = mode === 'ai' && (cpuMoveInProgress || engineFailed) && (
        <span role="status" className="flex items-center gap-2 whitespace-nowrap">
            <span className={`h-2.5 w-2.5 rounded-full ${cpuMoveInProgress ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'}`} />
            {cpuMoveInProgress ? t.stockfishThinking : t.stockfishFallback}
        </span>
    );

    return (
        <>
            <Sidebar />
            <main>
            <h1 className="sr-only">{t[mode]}</h1>
            {isInCheck && !isReviewing && <div aria-hidden="true" className="check-border-overlay" />}
            {boardView === '3d' && (
                <div className="board-3d-top-hud" aria-label={t.boardView3DMode}>
                    {renderBoardViewSwitcher(true)}
                </div>
            )}
            {(check_moves ?? 0) <= 0 && (
                <ChessTimer
                    isWhite={isWhite}
                    initialTime={time}
                    role={role}
                    immersive={boardView === '3d'}
                    isReview={canReview}
                    running={!isOver && (mode === 'online' || !isGameOver)}
                    clocks={clocks}
                    serverOffset={serverOffset}
                />
            )}

            <div className="flex min-h-screen flex-col p-4 md:p-8 xl:flex-row xl:p-12">
                {/* Sezione giocatori a sinistra */}
                {mode === "online" && (
                    <div className={boardView === '3d'
                        ? 'board-3d-player-stack'
                        : 'on-band flex justify-center gap-2 pb-4 pl-12 sm:gap-6 sm:pl-0 xl:-mr-44 xl:min-w-[100px] xl:flex-col xl:gap-8 xl:pb-0'}>

                        {/* Nero */}
                        <div className={boardView === '3d'
                            ? 'flex flex-col items-center'
                            : 'flex min-w-0 items-center gap-2 xl:flex-col xl:gap-0'}>
                            <Avatar
                                src={guestUser?.avatar}
                                name={guestUser?.username}
                                size={56}
                                className={`${boardView === '3d' ? 'h-14 w-14' : 'h-8 w-8 shrink-0 sm:h-10 sm:w-10 xl:h-14 xl:w-14'} rounded-lg border-2 sm:border-4 ${!isWhite ? 'border-yellow-400' : 'border-gray-300'}`}
                            />
                            <span className={boardView === '3d' ? 'board-3d-player-color mt-1 font-semibold' : 'sr-only xl:not-sr-only xl:mt-1 xl:font-semibold'}>{t.black}</span>
                            <span className="flex min-w-0 flex-col xl:items-center">
                                <span title={blackName} className="board-player-name max-w-28 truncate text-sm">{blackName}</span>
                                {guestRating && (
                                    <span aria-label={`${t.rating} ${guestRating}`} className="text-sm font-semibold tabular-nums">{guestRating}</span>
                                )}
                            </span>
                        </div>

                        <span className="self-center text-sm font-bold text-[var(--bv-muted)] sm:text-xl">vs</span>

                        {/* Bianco */}
                        <div className={boardView === '3d'
                            ? 'flex flex-col items-center'
                            : 'flex min-w-0 items-center gap-2 xl:flex-col xl:gap-0'}>
                            <Avatar
                                src={hostUser?.avatar}
                                name={hostUser?.username}
                                size={56}
                                className={`${boardView === '3d' ? 'h-14 w-14' : 'h-8 w-8 shrink-0 sm:h-10 sm:w-10 xl:h-14 xl:w-14'} rounded-lg border-2 sm:border-4 ${isWhite ? 'border-yellow-400' : 'border-gray-300'}`}
                            />
                            <span className={boardView === '3d' ? 'board-3d-player-color mt-1 font-semibold' : 'sr-only xl:not-sr-only xl:mt-1 xl:font-semibold'}>{t.white}</span>
                            <span className="flex min-w-0 flex-col xl:items-center">
                                <span title={whiteName} className="board-player-name max-w-28 truncate text-sm">{whiteName}</span>
                                {hostRating && (
                                    <span aria-label={`${t.rating} ${hostRating}`} className="text-sm font-semibold tabular-nums">{hostRating}</span>
                                )}
                            </span>
                        </div>
                    </div>
                )}

                {/* Sezione principale con scacchiera */}
                <div className="flex-1 flex flex-col items-center justify-center relative">

                    {showPromotionDiv && (
                        <PromotionModal onPromotionComplete={handlePromotionComplete} isWhite={isWhite} />
                    )}
                    {showCheckMateDiv && mode !== 'online' && (
                        <CheckMateModal onCheckMateComplete={handleCheckMateComplete} isWhite={isWhite} isChallenge={mode === 'challenge'} isDraw={isDrawState} drawText={localDraw ? describeOutcome(t, localDraw, whiteName, blackName) : undefined} />
                    )}
                    {showTimerDiv && mode !== 'online' && (check_moves ?? 0) <= 0 && (
                        <TimerModal onTimerComplete={handleTimerComplete} isWhite={isWhite} />
                    )}
                    {onlineOutcome && !resultDismissed && (
                        <GameResultModal
                            title={onlineOutcome.result === 'draw' ? t.drawTitle : hasWon ? t.youWon : t.youLost}
                            description={outcomeText}
                            primaryLabel={canRematch ? t.rematch : undefined}
                            onPrimary={requestRematch}
                            secondaryLabel={t.close}
                            onSecondary={() => setResultDismissed(true)}
                            celebration={hasWon}
                            winner={onlineOutcome.result}
                        />
                    )}
                    {showMovesDiv && (
                        <MovesModal onMovesComplete={handleMovesComplete} />
                    )}
                    {boardView === '3d' && engineStatus && (
                        <div className="board-3d-status rounded-xl border border-[var(--bv-line)] bg-[var(--bv-surface)] px-4 py-2 text-base font-semibold text-[var(--bv-text)]">
                            {engineStatus}
                        </div>
                    )}

                    <div className="board-game-shell flex w-full flex-col items-center gap-3 mx-auto xl:items-start xl:-translate-x-32">
                        {mode === 'ai' && boardView === '2d' && (
                            <div className="on-band self-end text-base font-semibold text-[var(--bv-text)] sm:self-center xl:self-start">
                                {engineStatus || `${t.stockfishDifficulty}: ${t[stockfishLevel.key]} · ${stockfishDifficulty}/5`}
                            </div>
                        )}
                        {boardView === '2d' && renderBoardViewSwitcher()}

                        {/* Le due visuali condividono lo stesso stato di partita. */}
                        <div className="relative w-full">
                            <div
                                ref={boardRef}
                                aria-hidden={boardView !== '2d'}
                                className={`board-frame relative w-full aspect-square rounded-xl border-[clamp(6px,1.2vw,12px)] p-0 border-[var(--bv-board-frame)] bg-[var(--bv-board-frame)] ${boardView === '2d' ? '' : 'hidden'}`}
                            >
                                <div role="group" aria-label={t.boardView2D} onKeyDown={handleBoardKey} className="absolute inset-0 grid-chess grid-cols-8 grid-rows-8 overflow-hidden">
                                    {squares}
                                </div>
                            </div>
                            {boardView === '2d' && (
                                <div className="board-side-panel">
                                    {reviewControls}
                                    {onlinePanel}
                                    {challenge && <ChallengePanel challenge={challenge} />}
                                    {canAnalyse && (
                                        <GameAnalysis
                                            initialFen={initialFEN}
                                            moves={movesList}
                                            reviewed={reviewed}
                                            onReview={reviewMove}
                                        />
                                    )}
                                    <MoveList
                                        initialFen={initialFEN}
                                        moves={movesList}
                                        white={mode === 'online' ? whiteName : undefined}
                                        black={mode === 'online' ? blackName : mode === 'ai' ? 'Stockfish' : undefined}
                                        playedOn={gameData?.created_at}
                                        result={onlineOutcome?.result}
                                        ply={canReview ? shownPly : undefined}
                                        onSelect={canReview ? showPly : undefined}
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                    {boardView === '3d' && onlinePanel && (
                        <div className="board-3d-actions">{onlinePanel}</div>
                    )}
                    {boardView === '3d' && reviewControls && (
                        <div className="board-3d-timers">{reviewControls}</div>
                    )}
                    {boardView === '3d' && (
                        <div className={`board-3d-frame board-3d-immersive ${darkMode ? 'is-dark' : 'is-light'}`}>
                            <ChessBoard3D
                                board={shownBoard}
                                selectedSquare={selectedPiece}
                                legalMoves={legalMoveTargets}
                                lastMove={shownPosition ? `${shownPosition.from ?? ''}${shownPosition.to ?? ''}` : lastMove}
                                isInCheck={shownInCheck}
                                whiteToMove={isWhiteToMove}
                                orientation={role === 'guest' || shouldRotate ? 'black' : 'white'}
                                darkMode={darkMode}
                                immersive
                                isOnline={mode === 'online'}
                                label={t.boardView3D}
                                fallbackText={t.boardViewUnavailable}
                                onSquareClick={handleSquareClick}
                            />
                            <div className="board-3d-hint" aria-hidden="true">
                                {t.boardView3DHint}
                            </div>
                        </div>
                    )}
                    {(check_moves ?? 0) > 0 && <ChessMoves check_moves={checkMoves ?? 0} />}
                </div>
            </div>
            </main>
        </>
    );
}
