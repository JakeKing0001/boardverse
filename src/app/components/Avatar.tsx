import Image from 'next/image';

interface AvatarProps {
  src?: string | null;
  /** Lato in pixel: la foto arriva già ridotta a questa misura. */
  size: number;
  className: string;
  alt?: string;
}

// Con un altro valore il componente Image fermerebbe tutta la pagina.
const PICTURE = /^(?:data:image\/|\/(?!\/))/;

export default function Avatar({ src, size, className, alt = '' }: AvatarProps) {
  const picture = src && PICTURE.test(src) ? src : '/default_avatar.png';
  return <Image src={picture} alt={alt} width={size} height={size} className={className} />;
}
