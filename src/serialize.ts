import { fromMinorUnits } from './money.js';
import type { AccountRow } from './repositories/accounts.js';
import type { TransactionRow } from './repositories/transactions.js';
import type { TransferRow } from './repositories/transfers.js';

export type AccountDTO = {
  id: number;
  owner_name: string;
  currency: string;
  balance: string;
  created_at: string;
};

export type TransactionDTO = {
  id: number;
  account_id: number;
  type: 'CREDIT' | 'DEBIT';
  amount: string;
  description: string | null;
  external_idempotency_key: string | null;
  transfer_id: number | null;
  created_at: string;
};

export type TransferDTO = {
  id: number;
  from_account_id: number;
  to_account_id: number;
  amount: string;
  currency: string;
  description: string | null;
  debit_transaction_id: number | null;
  credit_transaction_id: number | null;
  external_idempotency_key: string | null;
  created_at: string;
};

export function toAccountDTO(row: AccountRow): AccountDTO {
  return {
    id: row.id,
    owner_name: row.owner_name,
    currency: row.currency,
    balance: fromMinorUnits(row.balance_minor),
    created_at: row.created_at,
  };
}

export function toTransactionDTO(row: TransactionRow): TransactionDTO {
  return {
    id: row.id,
    account_id: row.account_id,
    type: row.type,
    amount: fromMinorUnits(row.amount_minor),
    description: row.description,
    external_idempotency_key: row.external_idempotency_key,
    transfer_id: row.transfer_id,
    created_at: row.created_at,
  };
}

export function toTransferDTO(row: TransferRow): TransferDTO {
  return {
    id: row.id,
    from_account_id: row.from_account_id,
    to_account_id: row.to_account_id,
    amount: fromMinorUnits(row.amount_minor),
    currency: row.currency,
    description: row.description,
    debit_transaction_id: row.debit_transaction_id,
    credit_transaction_id: row.credit_transaction_id,
    external_idempotency_key: row.external_idempotency_key,
    created_at: row.created_at,
  };
}
