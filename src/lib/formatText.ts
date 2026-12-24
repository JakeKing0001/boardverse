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
