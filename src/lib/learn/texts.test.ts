import { describe, expect, it } from 'vitest';
import de from '../../data/learn/de.json';
import en from '../../data/learn/en.json';
import es from '../../data/learn/es.json';
import fr from '../../data/learn/fr.json';
import italian from '../../data/learn/it.json';
import { UNITS } from './course';

/** Percorso di ogni testo con i suoi segnaposto, per confrontare le lingue. */
function outline(value: unknown, path = ''): string[] {
  if (typeof value === 'string') {
    const placeholders = [...value.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();
    return [`${path}${value === '' ? ' (vuoto)' : ''} ${placeholders.join()}`];
  }
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => outline(child, `${path}/${key}`));
}

describe('testi del corso', () => {
  it.each(Object.entries({ en, es, fr, de }))('%s ha gli stessi testi dell\'italiano', (_, texts) => {
    expect(outline(texts)).toEqual(outline(italian));
  });

  it('spiega ogni argomento', () => {
    const topics: Record<string, string[]> = italian.topics;
    expect(UNITS.filter((unit) => topics[unit.topic]?.length !== 4)).toEqual([]);
    expect(italian.sections).toHaveLength(7);
  });
});
