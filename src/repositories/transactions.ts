import type { DB } from '../db.js';

export type TransactionRow = {
  id: number;
  account_id: number;
  type: 'CREDIT' | 'DEBIT';
  amount_minor: number;
  description: string | null;
  external_idempotency_key: string | null;
  request_hash: string | null;
  transfer_id: number | null;
  created_at: string;
};

export type InsertTransactionInput = {
  account_id: number;
  type: 'CREDIT' | 'DEBIT';
  amount_minor: number;
  description: string | null;
  external_idempotency_key: string | null;
  request_hash: string | null;
  transfer_id: number | null;
};

export class TransactionRepository {
  constructor(private readonly db: DB) {}

  insert(input: InsertTransactionInput): TransactionRow {
    const stmt = this.db.prepare(
      `INSERT INTO transactions
         (account_id, type, amount_minor, description, external_idempotency_key, request_hash, transfer_id)
       VALUES (@account_id, @type, @amount_minor, @description, @external_idempotency_key, @request_hash, @transfer_id)
       RETURNING id, account_id, type, amount_minor, description, external_idempotency_key, request_hash, transfer_id, created_at`,
    );
    return stmt.get(input) as TransactionRow;
  }

  findByIdempotencyKey(key: string): TransactionRow | undefined {
    return this.db
      .prepare(
        `SELECT id, account_id, type, amount_minor, description, external_idempotency_key, request_hash, transfer_id, created_at
         FROM transactions WHERE external_idempotency_key = ?`,
      )
      .get(key) as TransactionRow | undefined;
  }

  setTransferId(transactionId: number, transferId: number): void {
    this.db
      .prepare(`UPDATE transactions SET transfer_id = ? WHERE id = ?`)
      .run(transferId, transactionId);
  }

  listByAccount(accountId: number): TransactionRow[] {
    return this.db
      .prepare(
        `SELECT id, account_id, type, amount_minor, description, external_idempotency_key, request_hash, transfer_id, created_at
         FROM transactions WHERE account_id = ?
         ORDER BY id ASC
         LIMIT 500`,
      )
      .all(accountId) as TransactionRow[];
  }
}
