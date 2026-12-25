/** Sostituisce i segnaposto `{nome}` di una stringa tradotta. */
export function formatText(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => (
        name in values ? String(values[name]) : placeholder
    ));
}

/** Traduce le lettere dei pezzi della notazione inglese (KQRBN) in quelle della lingua scelta. */
export function localizeSan(san: string, letters: string) {
  return san.replace(/[KQRBN]/g, (letter) => letters["KQRBN".indexOf(letter)] ?? letter);
}

/** Durata con le due unità più grandi: `1 h 30 min`. La sigla dei giorni cambia con la lingua. */
export function formatDuration(totalSeconds: number, dayLetter: string): string {
    if (totalSeconds <= 0) return '0 s';

    const units = [
        { seconds: 86_400, suffix: dayLetter },
        { seconds: 3_600, suffix: 'h' },
        { seconds: 60, suffix: 'min' },
        { seconds: 1, suffix: 's' },
    ];
    const parts: string[] = [];
    let remaining = totalSeconds;

    for (const unit of units) {
        const amount = Math.floor(remaining / unit.seconds);
        if (amount > 0) {
            parts.push(`${amount} ${unit.suffix}`);
            remaining %= unit.seconds;
        }
        if (parts.length === 2) break;
    }

    return parts.join(' ');
}
