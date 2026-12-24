export const CAMERA_FOV = 40;
/** Punto guardato dalla telecamera, appena sopra il centro della scacchiera. */
export const CAMERA_TARGET: [number, number, number] = [0, 0.1, 0];

const DESKTOP_DISTANCE = 14.1;
const MARGIN = 10;

// Punti estremi da inquadrare: gli angoli della cornice e le teste dei pezzi agli angoli.
const CORNERS = [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [
  [x * 4.55, 0, z * 4.55],
  [x * 3.9, 1.35, z * 3.9],
]));

interface BoardView {
  position: [number, number, number];
  distance: number;
  /** Pixel di cui alzare l'immagine, per centrarla nello spazio libero dai comandi. */
  shift: number;
}

/** Colloca la telecamera in modo che la scacchiera stia intera nello schermo. */
export function getBoardView(width: number, height: number, isOnline: boolean): BoardView {
  // Come in globals.css: in verticale i comandi stanno sopra e sotto la scacchiera, altrimenti ai lati.
  const isStacked = width <= 640 || (width <= 1024 && width < height);
  const top = isStacked ? (isOnline ? 150 : 70) : 0;
  const bottom = isStacked ? (isOnline ? 160 : 100) : 0;
  const freeHeight = Math.max(height - top - bottom, height / 3);
  // In verticale una vista più dall'alto usa meglio lo spazio.
  const angle = isStacked ? 0.48 : 0.87;
  const [up, back] = [Math.cos(angle), Math.sin(angle)];

  const focal = height / 2 / Math.tan((CAMERA_FOV * Math.PI) / 360);
  const distances = CORNERS.map(([x, y, z]) => {
    const height3d = y - CAMERA_TARGET[1];
    const towardsCamera = height3d * up + z * back;
    const vertical = height3d * back - z * up;
    return towardsCamera + focal * Math.max(
      Math.abs(x) / (width / 2 - MARGIN),
      Math.abs(vertical) / (freeHeight / 2 - MARGIN),
    );
  });
  const distance = Math.max(isStacked ? 0 : DESKTOP_DISTANCE, ...distances);

  return {
    position: [0, CAMERA_TARGET[1] + distance * up, distance * back],
    distance,
    shift: (bottom - top) / 2,
  };
}
