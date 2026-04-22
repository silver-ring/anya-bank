import type { DB } from '../db.js';

export type AccountRow = {
  id: number;
  owner_name: string;
  currency: string;
  balance_minor: number;
  created_at: string;
};

export type AccountFilters = {
  owner_name?: string;
  currency?: string;
};

export class AccountRepository {
  constructor(private readonly db: DB) {}

  insert(owner_name: string, currency: string): AccountRow {
    const stmt = this.db.prepare(
      `INSERT INTO accounts (owner_name, currency) VALUES (?, ?)
       RETURNING id, owner_name, currency, balance_minor, created_at`,
    );
    return stmt.get(owner_name, currency) as AccountRow;
  }

  findById(id: number): AccountRow | undefined {
    return this.db
      .prepare(`SELECT id, owner_name, currency, balance_minor, created_at FROM accounts WHERE id = ?`)
      .get(id) as AccountRow | undefined;
  }

  list(filters: AccountFilters): AccountRow[] {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (filters.owner_name !== undefined) {
      clauses.push('owner_name = ?');
      params.push(filters.owner_name);
    }
    if (filters.currency !== undefined) {
      clauses.push('currency = ?');
      params.push(filters.currency);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const sql = `SELECT id, owner_name, currency, balance_minor, created_at
                 FROM accounts ${where}
                 ORDER BY id ASC
                 LIMIT 100`;
    return this.db.prepare(sql).all(...params) as AccountRow[];
  }

  applyDelta(id: number, delta: number): number {
    const stmt = this.db.prepare(
      `UPDATE accounts SET balance_minor = balance_minor + ?
       WHERE id = ? AND balance_minor + ? >= 0`,
    );
    const result = stmt.run(delta, id, delta);
    return result.changes;
  }
}
