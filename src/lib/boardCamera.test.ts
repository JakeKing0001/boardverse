import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA_FOV, CAMERA_TARGET, getBoardView } from './boardCamera';

/** Rettangolo in pixel occupato dalla scacchiera, calcolato con la telecamera vera. */
function getBoardBox(width: number, height: number, isOnline: boolean) {
  const { position, shift } = getBoardView(width, height, isOnline);
  const camera = new PerspectiveCamera(CAMERA_FOV, width / height, 0.1, 1_000);
  camera.position.set(...position);
  camera.lookAt(...CAMERA_TARGET);
  camera.setViewOffset(width, height, 0, shift, width, height);
  camera.updateMatrixWorld();
  const points = [-4.52, 4.52].flatMap((x) => [-4.52, 4.52].map((z) => new Vector3(x, 0, z).project(camera)));
  const xs = points.map((point) => ((point.x + 1) / 2) * width);
  const ys = points.map((point) => ((1 - point.y) / 2) * height);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

describe('telecamera della scacchiera 3D', () => {
  it.each([[320, 568], [360, 640], [390, 844], [430, 932], [768, 1024]])('su uno schermo verticale %ix%i lascia liberi i comandi', (width, height) => {
    for (const isOnline of [false, true]) {
      const box = getBoardBox(width, height, isOnline);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
      expect(box.top).toBeGreaterThanOrEqual(isOnline ? 150 : 70);
      expect(box.bottom).toBeLessThanOrEqual(height - (isOnline ? 160 : 100));
    }
    const box = getBoardBox(width, height, false);
    expect(box.right - box.left).toBeGreaterThan(width * 0.9);
  });

  it.each([[568, 320], [640, 360], [740, 360], [844, 390], [1280, 800], [1920, 1080]])('su uno schermo orizzontale %ix%i la scacchiera sta intera', (width, height) => {
    const box = getBoardBox(width, height, false);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(width);
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(height);
    expect(box.bottom - box.top).toBeGreaterThan(height * 0.6);
  });
});
