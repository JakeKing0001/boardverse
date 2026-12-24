export type GameSound = 'move' | 'capture' | 'check' | 'end';

interface Tone {
  frequency: number;
  at: number;
  duration: number;
  type: OscillatorType;
  volume: number;
}

const STORAGE_KEY = 'boardverse-sounds';

// Toni brevi generati dal browser: nessun file audio da scaricare.
const SOUNDS: Record<GameSound, Tone[]> = {
  move: [{ frequency: 210, at: 0, duration: 0.07, type: 'triangle', volume: 0.35 }],
  capture: [
    { frequency: 150, at: 0, duration: 0.09, type: 'square', volume: 0.14 },
    { frequency: 240, at: 0.03, duration: 0.06, type: 'triangle', volume: 0.3 },
  ],
  check: [
    { frequency: 520, at: 0, duration: 0.09, type: 'triangle', volume: 0.25 },
    { frequency: 690, at: 0.1, duration: 0.12, type: 'triangle', volume: 0.25 },
  ],
  end: [
    { frequency: 440, at: 0, duration: 0.16, type: 'triangle', volume: 0.25 },
    { frequency: 554, at: 0.15, duration: 0.16, type: 'triangle', volume: 0.25 },
    { frequency: 659, at: 0.3, duration: 0.35, type: 'triangle', volume: 0.25 },
  ],
};

let context: AudioContext | null = null;

export function areSoundsEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundsEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Senza memoria locale la scelta vale fino alla chiusura della pagina.
  }
}

/** Suono adatto a una mossa scritta in notazione algebrica (SAN). */
export function soundForMove(san: string): GameSound {
  if (/[+#]$/.test(san)) return 'check';
  return san.includes('x') ? 'capture' : 'move';
}

export function playSound(sound: GameSound): void {
  try {
    context ??= new AudioContext();
    // Prima del primo clic il browser tiene l'audio sospeso.
    if (context.state === 'suspended') void context.resume();
    const start = context.currentTime + 0.01;
    for (const tone of SOUNDS[sound]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = tone.type;
      oscillator.frequency.value = tone.frequency;
      gain.gain.setValueAtTime(tone.volume, start + tone.at);
      gain.gain.exponentialRampToValueAtTime(0.001, start + tone.at + tone.duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start + tone.at);
      oscillator.stop(start + tone.at + tone.duration);
    }
  } catch (error) {
    console.warn('Audio non disponibile:', error);
  }
}
