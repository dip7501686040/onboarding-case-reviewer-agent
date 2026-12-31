// Loads the synthetic cases in data/synthetic-cases. The file name is the case id.
import { readdirSync, readFileSync } from 'node:fs';
import { NewCaseSchema, type NewCase } from '@ocr/contracts';

const folder = new URL('../../../../data/synthetic-cases/', import.meta.url);

export function loadSampleCases(): { id: string; data: NewCase }[] {
  return readdirSync(folder)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => ({
      id: file.replace('.json', ''),
      data: NewCaseSchema.parse(JSON.parse(readFileSync(new URL(file, folder), 'utf8'))),
    }));
}
