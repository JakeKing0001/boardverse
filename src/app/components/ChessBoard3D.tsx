"use client";

import { ContactShadows, Environment, Lightformer, OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import React, { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PerspectiveCamera as ThreePerspectiveCamera } from 'three';
import { CAMERA_FOV, CAMERA_TARGET, getBoardView } from '../../lib/boardCamera';
import type { LegalMoveTarget, MoveHighlight } from '../../lib/chessView';
import { getPieceGeometry } from '../../lib/pieceGeometry';
import type { PieceLetter } from '../../lib/pieceShadows';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

interface ChessBoard3DProps {
  board: string[][];
  selectedSquare: string | null;
  legalMoves: LegalMoveTarget[];
  lastMove: string | null;
  isInCheck: boolean;
  whiteToMove: boolean;
  orientation: 'white' | 'black';
  darkMode: boolean;
  immersive?: boolean;
  /** Nelle partite online ci sono più comandi intorno alla scacchiera. */
  isOnline: boolean;
  label: string;
  fallbackText: string;
  onSquareClick: (square: string) => void | Promise<void>;
}

interface SceneSquare {
  id: string;
  piece: string;
  fileIndex: number;
  rankIndex: number;
}

// Il profilo del cavallo guarda di lato: girato così si riconosce dalla telecamera e punta verso l'avversario.
const KNIGHT_TURN = -0.5;

const ChessPiece3D = memo(function ChessPiece3D({
  piece,
  position,
  selected,
  checked,
  onSelect,
}: {
  piece: string;
  position: [number, number, number];
  selected: boolean;
  checked: boolean;
  onSelect: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const isWhite = piece === piece.toUpperCase();
  const letter = piece.toLowerCase() as PieceLetter;

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelect();
  };

  return (
    <group
      position={position}
      scale={hovered ? 1.045 : 1}
      onClick={handleClick}
      onPointerEnter={(event) => {
        event.stopPropagation();
        setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
    >
      <mesh
        castShadow
        receiveShadow
        geometry={getPieceGeometry(letter)}
        rotation={[0, letter === 'n' ? (isWhite ? KNIGHT_TURN : Math.PI + KNIGHT_TURN) : 0, 0]}
      >
        <meshStandardMaterial
          color={isWhite ? '#fbf3e2' : '#262a28'}
          emissive={checked ? '#ef4444' : selected ? '#fbbf24' : hovered ? '#2f8a65' : '#000000'}
          emissiveIntensity={checked ? 0.75 : selected ? 0.42 : hovered ? 0.2 : 0}
          metalness={0}
          roughness={isWhite ? 0.42 : 0.34}
        />
      </mesh>
    </group>
  );
});

function MoveMarker({ kind }: { kind: MoveHighlight }) {
  const color = kind === 'capture'
    ? '#fb7185'
    : kind === 'en-passant'
      ? '#38bdf8'
      : kind === 'castle'
        ? '#a78bfa'
        : '#34d399';

  if (kind === 'quiet') {
    return (
      <mesh position={[0, 0.105, 0]}>
        <cylinderGeometry args={[0.15, 0.15, 0.035, 28]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} transparent opacity={0.9} />
      </mesh>
    );
  }

  return (
    <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.3, 0.41, 32]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.55} side={2} />
    </mesh>
  );
}

function BoardSquare3D({
  square,
  fileIndex,
  rankIndex,
  selected,
  highlight,
  isLastMove,
  darkMode,
  onSelect,
}: {
  square: string;
  fileIndex: number;
  rankIndex: number;
  selected: boolean;
  highlight?: MoveHighlight;
  isLastMove: boolean;
  darkMode: boolean;
  onSelect: () => void;
}) {
  const light = (fileIndex + rankIndex) % 2 === 0;
  const baseColor = darkMode
    ? light ? '#97a897' : '#3f5a4b'
    : light ? '#d8bb88' : '#76412a';
  const emissive = selected
    ? '#fbbf24'
    : isLastMove
      ? '#f5b81f'
      : highlight
        ? '#10b981'
        : '#000000';

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelect();
  };

  return (
    <group position={[fileIndex - 3.5, 0, rankIndex - 3.5]} onClick={handleClick} name={square}>
      <mesh receiveShadow>
        <boxGeometry args={[0.98, 0.12, 0.98]} />
        <meshStandardMaterial
          color={baseColor}
          emissive={emissive}
          emissiveIntensity={selected ? 0.5 : isLastMove ? 0.25 : highlight ? 0.14 : 0}
          metalness={0.05}
          roughness={0.62}
        />
      </mesh>
      {highlight && <MoveMarker kind={highlight} />}
    </group>
  );
}

function BoardFrame({ darkMode }: { darkMode: boolean }) {
  const frameColor = darkMode ? '#0b1511' : '#43271a';
  return (
    <>
      <mesh receiveShadow position={[0, -0.2, 0]}>
        <boxGeometry args={[9.05, 0.35, 9.05]} />
        <meshStandardMaterial color={frameColor} metalness={0.12} roughness={0.38} />
      </mesh>
      <mesh position={[0, -0.01, -4.24]}>
        <boxGeometry args={[8.95, 0.28, 0.48]} />
        <meshStandardMaterial color={frameColor} metalness={0.18} roughness={0.32} />
      </mesh>
      <mesh position={[0, -0.01, 4.24]}>
        <boxGeometry args={[8.95, 0.28, 0.48]} />
        <meshStandardMaterial color={frameColor} metalness={0.18} roughness={0.32} />
      </mesh>
      <mesh position={[-4.24, -0.01, 0]}>
        <boxGeometry args={[0.48, 0.28, 8.95]} />
        <meshStandardMaterial color={frameColor} metalness={0.18} roughness={0.32} />
      </mesh>
      <mesh position={[4.24, -0.01, 0]}>
        <boxGeometry args={[0.48, 0.28, 8.95]} />
        <meshStandardMaterial color={frameColor} metalness={0.18} roughness={0.32} />
      </mesh>
    </>
  );
}

function ChessScene({
  squares,
  selectedSquare,
  legalMoves,
  lastMove,
  isInCheck,
  whiteToMove,
  orientation,
  darkMode,
  immersive,
  isOnline,
  onSquareClick,
}: Omit<ChessBoard3DProps, 'board' | 'label' | 'fallbackText'> & { squares: SceneSquare[] }) {
  const legalMoveMap = useMemo(
    () => new Map<string, MoveHighlight>(legalMoves.map((move) => [move.square, move.highlight])),
    [legalMoves],
  );
  const lastMoveSquares = useMemo(
    () => new Set(lastMove ? [lastMove.slice(0, 2), lastMove.slice(2, 4)] : []),
    [lastMove],
  );
  // Il tavolo ha il verde del menu e delle testate.
  const tableColor = darkMode ? '#0c231b' : '#0a4737';
  const checkedPiece = isInCheck ? (whiteToMove ? 'K' : 'k') : null;
  const { width, height } = useThree((state) => state.size);
  const cameraRef = useRef<ThreePerspectiveCamera>(null);
  const { position: cameraPosition, distance, shift } = useMemo(
    () => getBoardView(width, height, isOnline),
    [height, isOnline, width],
  );

  useLayoutEffect(() => {
    cameraRef.current?.setViewOffset(width, height, 0, shift, width, height);
  }, [height, shift, width]);

  return (
    <>
      {immersive && (
        <>
          <color attach="background" args={[tableColor]} />
          <fog attach="fog" args={[tableColor, distance, distance + 20]} />
          <mesh receiveShadow position={[0, -0.43, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[60, 60]} />
            <meshStandardMaterial color={tableColor} roughness={0.95} />
          </mesh>
        </>
      )}
      <PerspectiveCamera ref={cameraRef} makeDefault fov={CAMERA_FOV} position={cameraPosition} />
      {/* Riflessi disegnati qui: nessuna immagine da scaricare. */}
      <Environment resolution={64} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 6, 2]} rotation={[-Math.PI / 2, 0, 0]} scale={[10, 6, 1]} />
        <Lightformer form="rect" intensity={1.1} position={[-6, 2, 3]} rotation={[0, Math.PI / 2, 0]} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#ffd9a0" position={[6, 2, -3]} rotation={[0, -Math.PI / 2, 0]} scale={[8, 3, 1]} />
      </Environment>
      <ambientLight intensity={0.35} />
      <directionalLight
        castShadow
        color="#fff3dc"
        intensity={2.3}
        position={[-5, 9, 5]}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-6.5}
        shadow-camera-right={6.5}
        shadow-camera-top={6.5}
        shadow-camera-bottom={-6.5}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <group rotation={[0, orientation === 'black' ? Math.PI : 0, 0]}>
        <BoardFrame darkMode={darkMode} />
        {squares.map((square) => {
          const position: [number, number, number] = [
            square.fileIndex - 3.5,
            0.08,
            square.rankIndex - 3.5,
          ];
          return (
            <React.Fragment key={square.id}>
              <BoardSquare3D
                square={square.id}
                fileIndex={square.fileIndex}
                rankIndex={square.rankIndex}
                selected={selectedSquare === square.id}
                highlight={legalMoveMap.get(square.id)}
                isLastMove={lastMoveSquares.has(square.id)}
                darkMode={darkMode}
                onSelect={() => void onSquareClick(square.id)}
              />
              {square.piece && (
                <ChessPiece3D
                  piece={square.piece}
                  position={position}
                  selected={selectedSquare === square.id}
                  checked={square.piece === checkedPiece}
                  onSelect={() => void onSquareClick(square.id)}
                />
              )}
            </React.Fragment>
          );
        })}
      </group>
      <ContactShadows position={[0, -0.38, 0]} scale={11} opacity={0.42} blur={2.5} far={5} />
      <OrbitControls
        makeDefault
        target={CAMERA_TARGET}
        enablePan={false}
        minDistance={immersive ? 7.2 : 8.6}
        maxDistance={Math.max(18, distance * 1.25)}
        minPolarAngle={immersive ? 0.36 : 0.48}
        maxPolarAngle={immersive ? 1.42 : 1.34}
        dampingFactor={0.08}
      />
    </>
  );
}

export default function ChessBoard3D({
  board,
  selectedSquare,
  legalMoves,
  lastMove,
  isInCheck,
  whiteToMove,
  orientation,
  darkMode,
  immersive = false,
  isOnline,
  label,
  fallbackText,
  onSquareClick,
}: ChessBoard3DProps) {
  const squares = useMemo<SceneSquare[]>(() => (
    board.flatMap((row, rowIndex) => row.map((piece, fileIndex) => ({
      id: `${FILES[fileIndex]}${8 - rowIndex}`,
      piece,
      fileIndex,
      rankIndex: rowIndex,
    })))
  ), [board]);

  return (
    <div className="board-3d-stage" role="group" aria-label={label}>
      <Canvas
        shadows
        // Sugli schermi piccoli i pixel sono pochi: si può disegnare più nitido.
        dpr={[1, window.innerWidth <= 640 ? 2 : 1.55]}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        fallback={(
          <div role="alert" className="grid h-full place-items-center p-8 text-center font-bold text-[var(--bv-text)]">
            {fallbackText}
          </div>
        )}
      >
        <ChessScene
          squares={squares}
          selectedSquare={selectedSquare}
          legalMoves={legalMoves}
          lastMove={lastMove}
          isInCheck={isInCheck}
          whiteToMove={whiteToMove}
          orientation={orientation}
          darkMode={darkMode}
          immersive={immersive}
          isOnline={isOnline}
          onSquareClick={onSquareClick}
        />
      </Canvas>
    </div>
  );
}
