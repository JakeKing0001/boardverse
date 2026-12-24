import React, { useCallback, useState, useEffect, useMemo, useRef, JSX } from 'react';
import dynamic from 'next/dynamic';
import { Box, Grid3X3 } from 'lucide-react';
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
import { fetchStockfishData } from '../stockFishUtils';
import ChessTimer from './ChessTimer';
import TimerModal from './TimerModal';
import Sidebar from './SideBar';
import ChessMoves from './ChessMoves';
import MovesModal from './MovesModal';
import MoveList from './MoveList';
import OnlineGamePanel, { chessboardUrl } from './OnlineGamePanel';
import GameResultModal from './GameResultModal';
import { setChallengeComplete } from '../../../services/challengeComplete';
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
import { formatText } from '../../lib/formatText';
import { getClocks, getOnlineOutcome, getPositionOutcome, mergeMoves } from '../../lib/gameRecord';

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
    const moveInFlight = useRef(false);
    const [serverOffset, setServerOffset] = useState(0);
    const [lastMove, setLastMove] = useState<string | null>(null);
    const searchParams = useSearchParams();
    const gameId = searchParams.get('gameId') || '';
    const stockfishDifficulty = normalizeStockfishDifficulty(searchParams.get('difficulty'));
    const stockfishDepth = stockfishDepthForDifficulty(stockfishDifficulty);
    const stockfishLevel = STOCKFISH_LEVELS[stockfishDifficulty - 1];
    const { isGameOver, setIsGameOver, selectedPiece, setSelectedPiece, user, allUsers, challenges, setChallenges, darkMode, t } = usePieceContext();
    const [boardView, setBoardView] = useState<BoardView>('2d');

    const hostUser = allUsers.find((u) => u.id === gameData?.host_id);
    const guestUser = allUsers.find((u) => u.id === gameData?.guest_id);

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
                .subscribe()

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
            // Con il telefono in standby il canale realtime può perdere mosse.
            const handleVisibility = () => {
                if (document.visibilityState === 'visible') loadMoves();
            };
            loadMoves();
            document.addEventListener('visibilitychange', handleVisibility);

            return () => {
                document.removeEventListener('visibilitychange', handleVisibility);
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
    const [stockfishSource, setStockfishSource] = useState<'stockfish' | 'local-fallback' | null>(null);

    const [shouldRotate, setShouldRotate] = useState(false);

    useEffect(() => {
        const savedView = window.localStorage.getItem('boardverse-board-view');
        if (savedView === '2d' || savedView === '3d') {
            setBoardView(savedView);
        }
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

    // Load CPU moves for the current challenge
    interface Challenge { id: number; fen: string; cpu_moves?: string[] | string | null; number_moves?: number; }
    useEffect(() => {
        if (mode === 'challenge' && fen_challenge) {
            const challenge = challenges.find((ch: Challenge) => ch.fen === fen_challenge);
           if (challenge) {
                const { cpu_moves } = challenge;
                let moves: string[] = [];
                if (Array.isArray(cpu_moves)) {
                    moves = cpu_moves;
                } else if (typeof cpu_moves === 'string') {
                    try {
                        const parsed = JSON.parse(cpu_moves);
                        if (Array.isArray(parsed)) {
                            moves = parsed.map((m) => String(m));
                        }
                    } catch (e) {
                        console.error('Failed to parse cpu moves', e);
                    }
                }
                setCpuMoves(moves);
            }
        }
    }, [mode, fen_challenge, challenges]);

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
    const clocks = useMemo(() => {
        if (mode !== 'online') return undefined;
        const decidedByPosition = onlineOutcome?.reason === 'checkmate' || onlineOutcome?.reason === 'draw';
        return getClocks(time, movesList, decidedByPosition ? null : gameData?.completed_at);
    }, [gameData?.completed_at, mode, movesList, onlineOutcome?.reason, time]);

    // Matto, patta e tempo scaduto si salvano da soli, senza aspettare che
    // qualcuno chiuda la finestra. Se scrivono entrambi il risultato è lo stesso.
    const gameStatus = gameData?.status;
    const hostId = gameData?.host_id;
    const guestId = gameData?.guest_id;
    const positionResult = onlineOutcome?.result ?? null;
    useEffect(() => {
        const result = positionResult ?? (isGameOver || null);
        if (!isPlayer || gameStatus !== 'playing' || !result) return;

        const timeout = window.setTimeout(async () => {
            const { error } = await supabase
                .from('games')
                .update({
                    status: 'complete',
                    result,
                    winner_id: result === 'draw' ? null : result === 'white' ? hostId : guestId,
                })
                .eq('id', gameId);
            const current = await onGameChange?.();
            // L'avversario può aver chiuso la partita, o mosso, un attimo prima.
            if (error && positionResult && current?.status !== 'complete') {
                console.error('Unable to save the game result:', error);
                toast.error(t.gameResultError);
            }
        }, positionResult ? 0 : TIMEOUT_GRACE_MS);
        return () => window.clearTimeout(timeout);
    }, [gameId, gameStatus, guestId, hostId, isGameOver, isPlayer, onGameChange, positionResult, t]);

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

    // Stockfish muove soltanto quando è il turno del nero. La richiesta viene
    // annullata se la posizione cambia, evitando risposte fuori ordine.
    useEffect(() => {
        if (mode !== 'ai') return;

        const currentPosition = new Chess(fenState);
        if (currentPosition.turn() !== 'b' || currentPosition.isGameOver() || drawnRef.current) return;

        const controller = new AbortController();
        let active = true;
        setCpuMoveInProgress(true);
        setStockfishSource(null);

        const playStockfishMove = async () => {
            try {
                const analysis = await fetchStockfishData(fenState, stockfishDepth, controller.signal);
                if (!active) return;

                const engineResult = applyUciMove(fenState, analysis.move, 'b');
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
                setStockfishSource(analysis.source);
                setIsInCheck(engineResult.isCheck);

                if (engineResult.isCheckmate) {
                    setIsDrawState(false);
                    setShowCheckMateDiv(true);
                } else if (engineResult.isDraw || isDrawn) {
                    setIsDrawState(true);
                    setShowCheckMateDiv(true);
                }
            } catch (error) {
                if (error instanceof DOMException && error.name === 'AbortError') return;
                console.error('Analisi Stockfish non disponibile:', error);
                toast.error('Il motore non riesce ad analizzare questa posizione. Riprova.');
            } finally {
                if (active) setCpuMoveInProgress(false);
            }
        };

        void playStockfishMove();
        return () => {
            active = false;
            controller.abort();
        };
    }, [fenState, mode, recordLocalMove, setSelectedPiece, stockfishDepth]);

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
            toast.error(t.moveRejected);
            await onGameChange?.();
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
                const challenge = challenges.find(
                    (candidate: Challenge) => candidate.fen === fen_challenge,
                );
                if (challenge?.id !== undefined && user?.id !== undefined) {
                    try {
                        await setChallengeComplete(challenge.id);
                    } catch (error) {
                        console.error('Unable to complete challenge:', error);
                    }
                }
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

    // La difesa gioca la mossa prevista dalla sfida. Se il giocatore ha scelto
    // un'altra mossa legale quella risposta può non esistere più: in quel caso
    // si usa una mossa legale qualsiasi, così la partita non resta bloccata.
    function replyInChallenge(fen: string, scriptedMove: string) {
        const reply = isLegalUciMove(fen, scriptedMove) ? scriptedMove : chooseFallbackMove(fen);
        if (!reply) return;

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
        return;

        /*
         * Legacy DOM-based move path retained temporarily for reference while
         * all active moves now flow through chess.js in handleLocalBoardClick.
         *
        if (mode !== 'ai' && isWhite || true) {

            if (document.getElementById(square)?.classList.contains('bg-purple-400/75')) {
                if (isWhite) {
                    if (getWhiteCastling()) {
                        performCastling(true, getWhiteCastling(), square);
                        setWhiteCastling(false);
                    }
                } else {
                    if (getBlackCastling()) {
                        performCastling(false, getBlackCastling(), square);
                        setBlackCastling(false);
                    }
                }
            }

            if (selectedPiece !== null) {

                if (!document.getElementById(square)?.hasChildNodes() ||
                    !document.getElementById(square)?.children[0]?.getAttribute('src')?.includes(`https://www.chess.com/chess-themes/pieces/neo/150/${isWhite ? 'w' : 'b'}`)) {
                    const fromPiece = document.getElementById(selectedPiece)?.children[0]?.getAttribute('src') || '';
                    const targetPiece = document.getElementById(square)?.children[0]?.getAttribute('src') || '';
                    const isPawn = fromPiece.includes('wp') || fromPiece.includes('bp');
                    const isCapture = !!targetPiece;

                    if (selectedPiece === 'e1') { setWhiteKingSide(false); setWhiteQueenSide(false); }
                    if (selectedPiece === 'h1') { setWhiteKingSide(false); }
                    if (selectedPiece === 'a1') { setWhiteQueenSide(false); }
                    if (selectedPiece === 'e8') { setBlackKingSide(false); setBlackQueenSide(false); }
                    if (selectedPiece === 'h8') { setBlackKingSide(false); }
                    if (selectedPiece === 'a8') { setBlackQueenSide(false); }

                    if (square === 'a1') { setWhiteQueenSide(false); }
                    if (square === 'h1') { setWhiteKingSide(false); }
                    if (square === 'a8') { setBlackQueenSide(false); }
                    if (square === 'h8') { setBlackKingSide(false); }

                    if (isPawn && Math.abs(parseInt(selectedPiece[1]) - parseInt(square[1])) === 2) {
                        const epRank = (parseInt(selectedPiece[1]) + parseInt(square[1])) / 2;
                        enPassant = selectedPiece[0] + epRank;
                    } else {
                        enPassant = '';
                    }

                    if (isPawn || isCapture) {
                        setHalfmoveClock(0);
                    } else {
                        setHalfmoveClock(h => h + 1);
                    }

                    if (!isWhite) {
                        setFullmoveNumber(f => f + 1);
                    }
                    getLastMove(selectedPiece, square);
                    movePiece(selectedPiece, square);
                    setSelectedPiece(null); // Deseleziona il pezzo attivo
                    squares.forEach((square) => {
                        const div = document.getElementById(square.props.id) as HTMLElement;
                        if (div) {
                            if (div.classList.contains('bg-blue-400/75')) {
                                // calcola la casella del pedone catturato
                                const file = square.props.id[0];                // es. 'e'
                                const rank = square.props.id[1];               // es. '5'
                                const capturedRank = isWhite            // se è bianco, il pedone avversario era un passo più sotto
                                    ? String(Number(rank) + 1)
                                    : String(Number(rank) - 1);

                                // aggiorna lo stato della scacchiera
                                setBoard(prevBoard => {
                                    const newBoard = prevBoard.map(row => [...row]);
                                    const rowIdx = 8 - Number(capturedRank);
                                    const colIdx = file.charCodeAt(0) - 97;
                                    newBoard[rowIdx][colIdx] = "";
                                    return newBoard;
                                });
                            }
                        }
                    });
                    await checkPromotion();
                    enableOtherMoves();
                    const newFen = createFEN();
                    setFenState(newFen);
                    fen = newFen;
                    actualMove = selectedPiece + square;
                    if (mode === 'online' && gameId && user) {
                        await supabase.from('game_moves').insert([{
                            game_id: gameId,
                            from_sq: selectedPiece,
                            to_sq: square,
                            moved_by: user.id,
                            created_at: new Date().toISOString(),
                        }]);
                    }
                    setIsWhite(!isWhite);
                    if (window.innerWidth < 768 && mode === 'multiplayer') {
                        setShouldRotate(prev => !prev);
                    } else {
                        setShouldRotate(false);
                    }
                    debugLog('Turno del: ' + (!isWhite ? 'bianco' : 'nero'));
                    if (!cpuMoveInProgress && (checkMoves ?? -1) > 0) {
                        setCheckMoves((prev) => Math.max((prev ?? 0) - 1, 0)); // Decrementa ma si ferma a zero
                    }
                    // Check if the opponent is in check after the move
                    const opponentInCheck = getCheck(newFen);
                    setIsInCheck(opponentInCheck);

                    if (opponentInCheck) {
                        if (getCheckmate(newFen)) {
                            setIsDrawState(false);
                            setShowCheckMateDiv(true);
                            if (mode === 'challenge') {
                                try {
                                    let challengeIdToSet = challenges[0]?.id;
                                    // Cerca l'id della challenge corrispondente al fen_challenge
                                    if (fen_challenge && Array.isArray(challenges)) {
                                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                        const foundChallenge = challenges.find((ch: Challenge) => ch.fen === fen_challenge);
                                        if (foundChallenge) {
                                            challengeIdToSet = foundChallenge.id;
                                        }
                                    }
                                    if (user?.id !== undefined && challengeIdToSet !== undefined) {
                                        await setChallengeComplete(challengeIdToSet);
                                    } else {
                                        debugWarn('userID or challengeID is undefined');
                                    }
                                } catch (error) {
                                    console.error(error);
                                }
                            }
                        } else if (
                            getDraw(newFen) ||
                            getStalemate(newFen) ||
                            getThreefoldRepetition(newFen) ||
                            getInsufficientMaterial(newFen)
                        ) {
                            setIsDrawState(true);
                            setShowCheckMateDiv(false);
                        }
                    }
                    // Execute next CPU move in challenge mode
                    if (mode === 'challenge' && cpuIndex < cpuMoves.length) {
                        const cpuMove = cpuMoves[cpuIndex];
                        const fromSquare = cpuMove.slice(0, 2);
                        const toSquare = cpuMove.slice(2, 4);
                        setCpuIndex(prev => prev + 1);
                        setCpuMoveInProgress(true);
                        setTimeout(() => {
                            document.getElementById(fromSquare)?.click();
                            setTimeout(() => {
                                document.getElementById(toSquare)?.click();
                                setCpuMoveInProgress(false);
                            }, 500);
                        }, 500);
                    }
                } else if (document.getElementById(square)?.children[0]?.getAttribute('src')?.includes(`https://www.chess.com/chess-themes/pieces/neo/150/${isWhite ? 'w' : 'b'}`)) {
                    setSelectedPiece(null);
                }
            } else {
                // Altrimenti, seleziona il pezzo
                enableOtherMoves();
                debugLog('Turno del: ' + (isWhite ? 'bianco' : 'nero'));

                // Check if current player is in check
                const currentPlayerInCheck = getCheck(fenState);
                setIsInCheck(currentPlayerInCheck);

                if (document.getElementById(square)?.hasChildNodes() && document.getElementById(square)?.children[0]?.getAttribute('src')?.includes(`https://www.chess.com/chess-themes/pieces/neo/150/${isWhite ? 'w' : 'b'}`)) {
                    setSelectedPiece(square);
                }
                const subChoosedMoves = showPiece(square, isWhite, lastMove, fenState);
                subMoves = subChoosedMoves;
                disableOtherMoves(subChoosedMoves);
                // keep current en passant state
            }
        }
        */
    }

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
                const isCheckedKing = isInCheck && (
                    (isWhite && board[i][j] === 'K')
                    || (!isWhite && board[i][j] === 'k')
                );
                squares.push(
                    <div
                        key={squareId}
                        id={squareId}
                        className={`board-square relative aspect-square w-full flex items-center justify-center transition-effect ${
                            darkMode
                                ? isLightSquare ? 'board-square-night-light' : 'board-square-night-dark'
                                : isLightSquare ? 'board-square-day-light' : 'board-square-day-dark'
                        } ${selectedPiece === squareId ? 'is-selected' : ''} ${isCheckedKing ? 'is-king-in-check' : ''} ${shouldRotate ? 'rotate-180' : ''}`}
                        onClick={() => {
                            handleSquareClick(squareId);
                        }}
                    >
                        {board[i][j] && <Piece type={board[i][j]} id={`${letters[j]}${numbers[i]}`} />}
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

    let outcomeText: string | null = null;
    if (onlineOutcome?.result === 'draw') {
        outcomeText = onlineOutcome.reason === 'agreement' ? t.drawAgreement : t.drawText;
    } else if (onlineOutcome) {
        const template = {
            checkmate: t.winCheckmate,
            resignation: t.winResignation,
            time: t.winTime,
        }[onlineOutcome.reason as 'checkmate' | 'resignation' | 'time'];
        outcomeText = formatText(template, { name: onlineOutcome.result === 'white' ? whiteName : blackName });
    }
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
            moveCount={movesList.length}
            outcomeText={outcomeText}
            onGameChange={async () => onGameChange?.()}
        />
    );

    const renderBoardViewSwitcher = (immersive = false) => (
        <div
            role="group"
            aria-label={t.boardViewLabel}
            className={`board-view-switcher bv-glass-strong ${immersive ? 'board-view-switcher-immersive' : 'self-center xl:self-start'}`}
        >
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
    );

    return (
        <>
            <Sidebar />
            {isInCheck && <div aria-hidden="true" className="check-border-overlay" />}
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
                        : 'flex justify-center gap-6 pb-4 xl:-mr-44 xl:min-w-[100px] xl:flex-col xl:gap-8 xl:pb-0'}>

                        {/* Nero */}
                        <div className={boardView === '3d'
                            ? 'flex flex-col items-center'
                            : 'flex min-w-0 items-center gap-2 xl:flex-col xl:gap-0'}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={guestUser?.avatar || "/default_avatar.png"}
                                alt=""
                                className={`${boardView === '3d' ? 'h-14 w-14' : 'h-10 w-10 xl:h-14 xl:w-14'} rounded-full border-4 ${!isWhite ? 'border-yellow-400' : 'border-gray-300'}`}
                            />
                            <span className={boardView === '3d' ? 'mt-1 font-semibold' : 'sr-only xl:not-sr-only xl:mt-1 xl:font-semibold'}>{t.black}</span>
                            <span className="board-player-name max-w-28 truncate text-sm">{blackName}</span>
                        </div>

                        <span className="self-center text-xl font-bold text-[var(--bv-muted)]">vs</span>

                        {/* Bianco */}
                        <div className={boardView === '3d'
                            ? 'flex flex-col items-center'
                            : 'flex min-w-0 items-center gap-2 xl:flex-col xl:gap-0'}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={hostUser?.avatar || "/default_avatar.png"}
                                alt=""
                                className={`${boardView === '3d' ? 'h-14 w-14' : 'h-10 w-10 xl:h-14 xl:w-14'} rounded-full border-4 ${isWhite ? 'border-yellow-400' : 'border-gray-300'}`}
                            />
                            <span className={boardView === '3d' ? 'mt-1 font-semibold' : 'sr-only xl:not-sr-only xl:mt-1 xl:font-semibold'}>{t.white}</span>
                            <span className="board-player-name max-w-28 truncate text-sm">{whiteName}</span>
                        </div>
                    </div>
                )}

                {/* Sezione principale con scacchiera */}
                <div className="flex-1 flex flex-col items-center justify-center relative">

                    {/* {gameId && (
                        <div className="text-center mb-4 text-sm text-gray-600 select-all">
                            <span className="font-semibold">ID Partita:</span> {gameId}
                        </div>
                    )} */}

                    {showPromotionDiv && (
                        <PromotionModal onPromotionComplete={handlePromotionComplete} isWhite={isWhite} />
                    )}
                    {showCheckMateDiv && mode !== 'online' && (
                        <CheckMateModal onCheckMateComplete={handleCheckMateComplete} isWhite={isWhite} isChallenge={mode === 'challenge'} isDraw={isDrawState} />
                    )}
                    {showTimerDiv && mode !== 'online' && (check_moves ?? 0) <= 0 && (
                        <TimerModal onTimerComplete={handleTimerComplete} isWhite={isWhite} />
                    )}
                    {onlineOutcome && !resultDismissed && (
                        <GameResultModal
                            title={onlineOutcome.result === 'draw' ? t.drawTitle : hasWon ? t.youWon : t.youLost}
                            description={outcomeText}
                            primaryLabel={t.rematch}
                            onPrimary={requestRematch}
                            secondaryLabel={t.close}
                            onSecondary={() => setResultDismissed(true)}
                            celebration={hasWon}
                        />
                    )}
                    {showMovesDiv && (
                        <MovesModal onMovesComplete={handleMovesComplete} />
                    )}
                    {mode === 'ai' && (cpuMoveInProgress || stockfishSource === 'local-fallback') && (
                        <div
                            role="status"
                            aria-live="polite"
                            className={`absolute left-1/2 ${boardView === '3d' ? 'top-24' : 'top-4'} z-40 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-xl border border-[var(--bv-line)] bg-[var(--bv-surface)] px-4 py-2 text-base font-semibold text-[var(--bv-text)]`}
                        >
                            {cpuMoveInProgress ? (
                                <>
                                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
                                    {t.stockfishThinking}
                                </>
                            ) : (
                                <>
                                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                                    {t.stockfishFallback}
                                </>
                            )}
                        </div>
                    )}

                    <div className="board-game-shell flex w-full flex-col items-center gap-3 mx-auto xl:items-start xl:-translate-x-32">
                        {mode === 'ai' && boardView === '2d' && (
                            <div className="self-center text-base font-semibold text-[var(--bv-muted)] xl:self-start">
                                {t.stockfishDifficulty}: {t[stockfishLevel.key]} · {stockfishDifficulty}/5
                            </div>
                        )}
                        {boardView === '2d' && renderBoardViewSwitcher()}

                        {/* Le due visuali condividono lo stesso stato di partita. */}
                        <div className="relative w-full">
                            <div
                                aria-hidden={boardView !== '2d'}
                                className={`board-frame relative w-full aspect-square rounded-xl border-[clamp(6px,1.2vw,12px)] p-0 border-[var(--bv-board-frame)] bg-[var(--bv-board-frame)] ${boardView === '2d' ? '' : 'hidden'}`}
                            >
                                <div className="absolute inset-0 grid-chess grid-cols-8 grid-rows-8 overflow-hidden">
                                    {squares}
                                </div>
                            </div>
                            {boardView === '2d' && (
                                <div className="board-side-panel">
                                    {onlinePanel}
                                    <MoveList
                                        initialFen={initialFEN}
                                        moves={movesList}
                                        white={mode === 'online' ? whiteName : undefined}
                                        black={mode === 'online' ? blackName : mode === 'ai' ? 'Stockfish' : undefined}
                                        playedOn={gameData?.created_at}
                                        result={onlineOutcome?.result}
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                    {boardView === '3d' && onlinePanel && (
                        <div className="board-3d-actions">{onlinePanel}</div>
                    )}
                    {boardView === '3d' && (
                        <div className={`board-3d-frame board-3d-immersive ${darkMode ? 'is-dark' : 'is-light'}`}>
                            <ChessBoard3D
                                board={board}
                                selectedSquare={selectedPiece}
                                legalMoves={legalMoveTargets}
                                lastMove={lastMove}
                                isInCheck={isInCheck}
                                whiteToMove={isWhite}
                                orientation={role === 'guest' || shouldRotate ? 'black' : 'white'}
                                darkMode={darkMode}
                                immersive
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
        </>
    );
}
