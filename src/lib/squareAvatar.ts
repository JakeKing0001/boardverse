const SIDE = 256;

/**
 * Ritaglia una foto al centro e la riduce a 256 pixel di lato: una foto da
 * telefono pesa alcuni MB, così sta nel profilo. Fallisce se il file non è
 * un'immagine che il browser sa aprire.
 */
export async function squareAvatar(file: File): Promise<string> {
  const photo = await createImageBitmap(file);
  const side = Math.min(photo.width, photo.height);
  const canvas = document.createElement('canvas');
  canvas.width = SIDE;
  canvas.height = SIDE;
  const context = canvas.getContext('2d')!;
  // Il JPEG non ha trasparenza: senza sfondo diventerebbe nera.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, SIDE, SIDE);
  context.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, 0, 0, SIDE, SIDE);
  photo.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}
