import type { DB } from '../db.js';

export type TransferRow = {
  id: number;
  from_account_id: number;
  to_account_id: number;
  amount_minor: number;
  currency: string;
  description: string | null;
  debit_transaction_id: number | null;
  credit_transaction_id: number | null;
  external_idempotency_key: string | null;
  request_hash: string | null;
  created_at: string;
};

export type InsertTransferInput = {
  from_account_id: number;
  to_account_id: number;
  amount_minor: number;
  currency: string;
  description: string | null;
  external_idempotency_key: string | null;
  request_hash: string | null;
};

export class TransferRepository {
  constructor(private readonly db: DB) {}

  insertSkeleton(input: InsertTransferInput): TransferRow {
    const stmt = this.db.prepare(
      `INSERT INTO transfers
         (from_account_id, to_account_id, amount_minor, currency, description, external_idempotency_key, request_hash)
       VALUES (@from_account_id, @to_account_id, @amount_minor, @currency, @description, @external_idempotency_key, @request_hash)
       RETURNING id, from_account_id, to_account_id, amount_minor, currency, description,
                 debit_transaction_id, credit_transaction_id, external_idempotency_key, request_hash, created_at`,
    );
    return stmt.get(input) as TransferRow;
  }

  setLegs(transferId: number, debitTxId: number, creditTxId: number): TransferRow {
    const stmt = this.db.prepare(
      `UPDATE transfers
       SET debit_transaction_id = ?, credit_transaction_id = ?
       WHERE id = ?
       RETURNING id, from_account_id, to_account_id, amount_minor, currency, description,
                 debit_transaction_id, credit_transaction_id, external_idempotency_key, request_hash, created_at`,
    );
    return stmt.get(debitTxId, creditTxId, transferId) as TransferRow;
  }

  findById(id: number): TransferRow | undefined {
    return this.db
      .prepare(
        `SELECT id, from_account_id, to_account_id, amount_minor, currency, description,
                debit_transaction_id, credit_transaction_id, external_idempotency_key, request_hash, created_at
         FROM transfers WHERE id = ?`,
      )
      .get(id) as TransferRow | undefined;
  }

  findByIdempotencyKey(key: string): TransferRow | undefined {
    return this.db
      .prepare(
        `SELECT id, from_account_id, to_account_id, amount_minor, currency, description,
                debit_transaction_id, credit_transaction_id, external_idempotency_key, request_hash, created_at
         FROM transfers WHERE external_idempotency_key = ?`,
      )
      .get(key) as TransferRow | undefined;
  }
}
