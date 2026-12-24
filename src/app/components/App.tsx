import React from 'react';
import ChessBoard from './ChessBoard';
import type { GameSummary } from '../../types/domain';

/**
 * Main application component that renders the chess board.
*
* @param props - The properties for the App component.
* @param props.mode - The game mode (e.g., "classic", "challenge").
* @param props.time - The time control for the game in seconds.
* @param props.fen_challenge - The FEN string representing the challenge position.
* @param props.check_moves - The number of moves to check for the challenge.
* @param props.gameData - Optional additional data for the game.
* @param props.onGameChange - Reloads the online game after an action or a result.
* @returns The rendered App component with the chess board.
*/
export default function App({ mode, time, fen_challenge, check_moves, gameData, onGameChange }: { mode: string, time: number, fen_challenge: string, check_moves: number, gameData?: GameSummary, onGameChange?: () => Promise<GameSummary | null> }) {

    return (
        <div className="bv-page relative min-h-screen w-full overflow-x-hidden">
            <div className="relative z-10">
                <ChessBoard mode={mode} time={time} fen_challenge={fen_challenge} check_moves={check_moves} gameData={gameData} onGameChange={onGameChange} />
            </div>
        </div>
    );
}
