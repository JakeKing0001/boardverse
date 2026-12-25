import { useSyncExternalStore } from 'react';

const neverChanges = () => () => {};

/** Falso finché React non ha preso in mano la pagina arrivata dal server. */
export const useIsReady = () => useSyncExternalStore(neverChanges, () => true, () => false);

/** Testo già scritto in un campo prima che la pagina fosse pronta, anche dal browser. */
export const readTyped = (id: string) => (
  typeof document === 'undefined' ? '' : (document.getElementById(id) as HTMLInputElement | null)?.value ?? ''
);
