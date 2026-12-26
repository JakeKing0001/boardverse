import {
  BoxGeometry, ExtrudeGeometry, LatheGeometry, Path, Shape, SphereGeometry, SplineCurve, Vector2, type BufferGeometry,
} from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PieceLetter } from './pieceShadows';

/** Coppia raggio e altezza: il profilo gira intorno all'asse del pezzo come su un tornio. */
type Point = [radius: number, height: number];

const TURNS = 40;
// Sotto questo angolo due facce vicine sembrano una curva, sopra resta lo spigolo.
const CREASE = 0.55;

const BASE: Point[] = [
  [0, 0], [0.36, 0], [0.385, 0.02], [0.39, 0.055], [0.375, 0.09], [0.335, 0.115], [0.335, 0.135], [0.325, 0.165], [0.285, 0.2],
  [0.24, 0.225], [0.24, 0.245],
];

const smooth = (points: Point[], steps: number): Point[] => (
  new SplineCurve(points.map(([radius, height]) => new Vector2(radius, height)))
    .getPoints(steps).map(({ x, y }): Point => [Math.max(x, 0), y])
);

/** Anello sporgente sotto la testa del pezzo. */
const collar = (radius: number, height: number): Point[] => [
  [radius * 0.72, height], [radius, height + 0.02], [radius * 1.03, height + 0.035], [radius, height + 0.05], [radius * 0.72, height + 0.07],
];

/** Arco di sfera fino alla cima. */
const ball = (radius: number, center: number, from: number): Point[] => (
  Array.from({ length: 11 }, (_, index): Point => {
    const angle = from + ((Math.PI / 2 - from) * index) / 10;
    return [index === 10 ? 0 : Math.cos(angle) * radius, center + Math.sin(angle) * radius];
  })
);

const turned = (profile: Point[]): BufferGeometry => (
  new LatheGeometry(profile.map(([radius, height]) => new Vector2(radius, height)), TURNS).toNonIndexed()
);

const sphere = (radius: number, x: number, y: number, z: number): BufferGeometry => (
  new SphereGeometry(radius, 14, 10).translate(x, y, z).toNonIndexed()
);

function pawn(): BufferGeometry[] {
  return [turned([
    ...BASE, ...smooth([[0.225, 0.26], [0.155, 0.36], [0.115, 0.5]], 7), ...collar(0.2, 0.52), ...ball(0.165, 0.735, -0.95),
  ])];
}

function rook(): BufferGeometry[] {
  const merlon = new Shape();
  const half = 0.36;
  merlon.absarc(0, 0, 0.275, -half, half, false);
  merlon.absarc(0, 0, 0.185, half, -half, true);
  const merlons = Array.from({ length: 6 }, (_, index) => (
    new ExtrudeGeometry(merlon, { depth: 0.11, bevelEnabled: false, curveSegments: 6 })
      .rotateX(-Math.PI / 2).rotateY((index * Math.PI) / 3).translate(0, 0.94, 0)
  ));
  return [turned([
    ...BASE, ...smooth([[0.23, 0.26], [0.195, 0.4], [0.185, 0.55], [0.2, 0.68]], 9), ...collar(0.25, 0.7),
    [0.235, 0.78], [0.275, 0.85], [0.275, 0.94], [0.185, 0.94], [0.185, 0.88], [0, 0.88],
  ]), ...merlons];
}

function bishop(): BufferGeometry[] {
  return [turned([
    ...BASE, ...smooth([[0.225, 0.26], [0.15, 0.38], [0.11, 0.62]], 8), ...collar(0.2, 0.64), ...collar(0.15, 0.71),
    ...smooth([[0.105, 0.78], [0.165, 0.86], [0.17, 0.94], [0.12, 1.06], [0.045, 1.15]], 14), ...ball(0.052, 1.185, -0.8),
  ])];
}

function queen(): BufferGeometry[] {
  const points = Array.from({ length: 8 }, (_, index) => {
    const angle = (index * Math.PI) / 4;
    return sphere(0.038, Math.cos(angle) * 0.215, 1.245, Math.sin(angle) * 0.215);
  });
  return [turned([
    ...BASE, ...smooth([[0.235, 0.26], [0.16, 0.42], [0.12, 0.8]], 9), ...collar(0.22, 0.82), ...collar(0.17, 0.89),
    ...smooth([[0.115, 0.96], [0.14, 1.06], [0.235, 1.23]], 8), [0.195, 1.235], [0.15, 1.19], ...ball(0.14, 1.19, 0.05),
  ]), ...points, sphere(0.05, 0, 1.36, 0)];
}

function king(): BufferGeometry[] {
  return [turned([
    ...BASE, ...smooth([[0.24, 0.26], [0.165, 0.44], [0.13, 0.86]], 9), ...collar(0.23, 0.88), ...collar(0.18, 0.95),
    ...smooth([[0.12, 1.02], [0.15, 1.12], [0.215, 1.27]], 8), [0.205, 1.3], ...smooth([[0.19, 1.31], [0.12, 1.36], [0.05, 1.39]], 6), [0, 1.395],
  ]),
  new BoxGeometry(0.065, 0.24, 0.06).translate(0, 1.5, 0).toNonIndexed(),
  new BoxGeometry(0.18, 0.065, 0.06).translate(0, 1.52, 0).toNonIndexed()];
}

// Testa e collo del cavallo, dallo stesso contorno del pezzo 2D (`public/pieces/wn.svg`).
const KNIGHT_OUTLINE: [number, number][] = [
  [-0.288, 0], [-0.282, 0.097], [-0.248, 0.18], [-0.195, 0.255], [-0.13, 0.326], [-0.063, 0.4], [0, 0.481], [-0.058, 0.448],
  [-0.115, 0.424], [-0.171, 0.404], [-0.225, 0.384], [-0.277, 0.36], [-0.327, 0.327], [-0.423, 0.25], [-0.471, 0.241], [-0.514, 0.252],
  [-0.55, 0.279], [-0.575, 0.318], [-0.586, 0.368], [-0.577, 0.423], [-0.551, 0.486], [-0.514, 0.543], [-0.471, 0.596], [-0.429, 0.65],
  [-0.392, 0.706], [-0.365, 0.769], [-0.353, 0.824], [-0.334, 0.873], [-0.31, 0.916], [-0.281, 0.954], [-0.248, 0.989], [-0.212, 1.019],
  [-0.231, 1.212], [-0.038, 1.077], [0.107, 1.055], [0.234, 0.994], [0.339, 0.897], [0.42, 0.769], [0.475, 0.616], [0.5, 0.442],
  [0.505, 0.351], [0.502, 0.268], [0.493, 0.192], [0.479, 0.123], [0.461, 0.059], [0.442, 0],
];

function knight(): BufferGeometry[] {
  const scale = 0.68;
  const outline = new Path().setFromPoints(KNIGHT_OUTLINE.map(([x, y]) => new Vector2((x + 0.04) * scale, y * scale)));
  const head = new ExtrudeGeometry(new Shape(outline.getPoints()), {
    depth: 0.2, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.028, bevelSegments: 4, curveSegments: 1,
  }).translate(0, 0, -0.1);
  // Il collo è largo alla base e si assottiglia verso le orecchie.
  const position = head.getAttribute('position');
  for (let index = 0; index < position.count; index += 1) {
    position.setZ(index, position.getZ(index) * (1.08 - 0.62 * Math.max(position.getY(index), 0)));
  }
  const eyes = [-1, 1].map((side) => sphere(0.026, -0.16, 0.77, side * 0.108));
  return [turned([...BASE, [0.26, 0.26], [0.27, 0.28], [0.25, 0.3], [0, 0.3]]), head.translate(0, 0.27, 0), ...eyes.map((eye) => eye.translate(0, 0.1, 0))];
}

const BUILDERS: Record<PieceLetter, () => BufferGeometry[]> = { p: pawn, r: rook, b: bishop, q: queen, k: king, n: knight };
const cache = new Map<PieceLetter, BufferGeometry>();

/** Forma 3D di un pezzo, alta al massimo 1,62 case. Viene costruita una volta sola e usata da tutti i pezzi uguali. */
export function getPieceGeometry(piece: PieceLetter): BufferGeometry {
  let geometry = cache.get(piece);
  if (!geometry) {
    const parts = BUILDERS[piece]();
    geometry = toCreasedNormals(mergeGeometries(parts), CREASE);
    parts.forEach((part) => part.dispose());
    cache.set(piece, geometry);
  }
  return geometry;
}
