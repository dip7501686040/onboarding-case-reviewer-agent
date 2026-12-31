import { OnboardingCaseSchema, type NewCase, type OnboardingCase } from '@ocr/contracts';
import type { Db } from '../client.js';

interface CaseRow {
  id: string;
  data: NewCase;
  created_at: Date;
}

// Rows are validated on the way out, so bad data fails here and not inside an agent.
const toCase = (row: CaseRow): OnboardingCase =>
  OnboardingCaseSchema.parse({
    ...row.data,
    id: row.id,
    createdAt: row.created_at.toISOString(),
  });

export class CasesRepository {
  constructor(private readonly db: Db) {}

  /** Returns false if a case with this id already exists. */
  async create(id: string, data: NewCase): Promise<boolean> {
    const result = await this.db.query(
      'INSERT INTO cases (id, data) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING',
      [id, data],
    );
    return result.rowCount === 1;
  }

  async update(id: string, data: NewCase): Promise<void> {
    await this.db.query('UPDATE cases SET data = $2 WHERE id = $1', [id, data]);
  }

  async findById(id: string): Promise<OnboardingCase | null> {
    const { rows } = await this.db.query<CaseRow>('SELECT * FROM cases WHERE id = $1', [id]);
    return rows[0] ? toCase(rows[0]) : null;
  }

  async list(): Promise<OnboardingCase[]> {
    const { rows } = await this.db.query<CaseRow>('SELECT * FROM cases ORDER BY created_at, id');
    return rows.map(toCase);
  }
}
