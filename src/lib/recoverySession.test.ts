import { describe, expect, it } from 'vitest';
import { isRecoverySession } from './recoverySession';

const sessionWith = (claims: object) => ({
  access_token: `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`,
});

describe('isRecoverySession', () => {
  it('riconosce chi è entrato dal link dell’email', () => {
    expect(isRecoverySession(sessionWith({ amr: [{ method: 'otp', timestamp: 1 }] }))).toBe(true);
    expect(isRecoverySession(sessionWith({ amr: [{ method: 'recovery', timestamp: 1 }] }))).toBe(true);
    // Le lettere accentate e i simboli cambiano la forma del testo codificato.
    expect(isRecoverySession(sessionWith({ name: 'Zoë ÿ>>>???', amr: [{ method: 'otp' }] }))).toBe(true);
  });

  it('lascia stare chi ha scritto la password', () => {
    expect(isRecoverySession(sessionWith({ amr: [{ method: 'password', timestamp: 1 }] }))).toBe(false);
    expect(isRecoverySession(sessionWith({ amr: [{ method: 'otp' }, { method: 'password' }] }))).toBe(false);
  });

  it('senza indicazioni non toglie l’accesso a nessuno', () => {
    expect(isRecoverySession(sessionWith({}))).toBe(false);
    expect(isRecoverySession(sessionWith({ amr: [] }))).toBe(false);
    expect(isRecoverySession({ access_token: 'rotto' })).toBe(false);
    expect(isRecoverySession({})).toBe(false);
    expect(isRecoverySession(null)).toBe(false);
  });
});
