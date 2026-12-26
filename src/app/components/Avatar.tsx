import Image from 'next/image';
import PieceScene, { type SceneSquare } from './PieceScene';

interface AvatarProps {
  src?: string | null;
  /** Nome del giocatore: senza foto decide il pezzo e la casa. */
  name?: string | null;
  /** Lato in pixel: la foto arriva già ridotta a questa misura. */
  size: number;
  className: string;
  alt?: string;
}

// Con un altro valore il componente Image fermerebbe tutta la pagina.
const PICTURE = /^(?:data:image\/|\/(?!\/))/;
// Il segnaposto delle prime versioni, ancora salvato in alcuni profili.
const PLACEHOLDER = '/default_avatar.png';

const TONES = ['green', 'gold', 'dark', 'light', 'ink'] as const;
const PIECES = 'nqrbkp';

/** Lo stesso nome dà sempre lo stesso pezzo sulla stessa casa. */
function pieceFor(name: string): SceneSquare {
  let hash = 7;
  for (const letter of name.toLowerCase()) hash = (hash * 31 + letter.charCodeAt(0)) % 9973;
  const tone = TONES[hash % TONES.length];
  const piece = PIECES[Math.floor(hash / TONES.length) % PIECES.length];
  // I pezzi neri si leggono solo sulle case chiare.
  return { tone, piece: tone === 'gold' || tone === 'light' ? piece : piece.toUpperCase() };
}

export default function Avatar({ src, name, size, className, alt = '' }: AvatarProps) {
  if (src && src !== PLACEHOLDER && PICTURE.test(src)) {
    return <Image src={src} alt={alt} width={size} height={size} className={className} />;
  }
  return <PieceScene squares={[pieceFor(name ?? '')]} label={alt || undefined} className={className} />;
}
