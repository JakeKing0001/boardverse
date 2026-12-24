/** Sostituisce i segnaposto `{nome}` di una stringa tradotta. */
export function formatText(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => (
        name in values ? String(values[name]) : placeholder
    ));
}
