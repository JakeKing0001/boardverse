/** Pagina a cui porta il link dell'email di recupero. */
export const RECOVERY_PATH = '/reset-password';

/**
 * Il link di recupero apre una sessione senza password: vale solo per sceglierne una nuova,
 * quindi per il resto del sito chi la usa è ancora un visitatore.
 */
export function isRecoverySession(session: { access_token?: string } | null | undefined): boolean {
  try {
    const payload = session!.access_token!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { amr } = JSON.parse(atob(payload)) as { amr?: { method: string }[] };
    return Boolean(amr?.length) && amr!.every(({ method }) => method === 'otp' || method === 'recovery');
  } catch {
    return false;
  }
}
