// Loads the synthetic cases in data/synthetic-cases. The file name is the case id.
// "@days-ago:30" in a file becomes the date 30 days before today, so that
// "recent document" examples do not go out of date.
import { readdirSync, readFileSync } from 'node:fs';
import { NewCaseSchema, type NewCase } from '@ocr/contracts';

const folder = new URL('../../../../data/synthetic-cases/', import.meta.url);

const daysAgo = (days: number): string =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

export function loadSampleCases(): { id: string; data: NewCase }[] {
  return readdirSync(folder)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => {
      const text = readFileSync(new URL(file, folder), 'utf8').replace(
        /@days-ago:(\d+)/g,
        (_, days) => daysAgo(Number(days)),
      );
      return { id: file.replace('.json', ''), data: NewCaseSchema.parse(JSON.parse(text)) };
    });
}
