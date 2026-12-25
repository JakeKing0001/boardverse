/**
 * Richiama `refresh` quando la pagina torna visibile o torna la rete: nel
 * frattempo il canale realtime può aver perso degli eventi.
 */
export function onReturn(refresh: () => void): () => void {
  const handleReturn = () => {
    if (document.visibilityState === 'visible') refresh();
  };
  document.addEventListener('visibilitychange', handleReturn);
  window.addEventListener('online', handleReturn);
  return () => {
    document.removeEventListener('visibilitychange', handleReturn);
    window.removeEventListener('online', handleReturn);
  };
}
