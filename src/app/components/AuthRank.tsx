import PieceScene, { type SceneSquare } from './PieceScene';

const SQUARES: SceneSquare[] = [
  { piece: 'n', tone: 'gold' },
  { piece: 'P', tone: 'green' },
  { piece: 'r', tone: 'light' },
  { piece: 'Q', tone: 'dark' },
  { piece: 'b', tone: 'gold' },
  { piece: 'K', tone: 'green' },
];

/** Traversa di pezzi in testa alle schede di accesso. */
export default function AuthRank({ count = 4 }: { count?: 4 | 6 }) {
  return <PieceScene squares={SQUARES.slice(0, count)} className="auth-rank" />;
}
