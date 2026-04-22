import type { DB } from '../db.js';
import { AppError } from '../errors.js';
import type { EventBus } from '../events.js';
import type { AccountRepository } from '../repositories/accounts.js';
import type { TransactionRepository, TransactionRow } from '../repositories/transactions.js';
import { hashPayload } from './idempotency.js';

export type CreateTransactionInput = {
  account_id: number;
  type: 'CREDIT' | 'DEBIT';
  amount_minor: number;
  description: string | null;
  idempotency_key: string | null;
};

export type CreateTransactionResult = {
  transaction: TransactionRow;
  replay: boolean;
};

export class TransactionService {
  constructor(
    private readonly db: DB,
    private readonly accountRepo: AccountRepository,
    private readonly txRepo: TransactionRepository,
    private readonly bus: EventBus,
  ) {}

  listByAccount(accountId: number): TransactionRow[] {
    const account = this.accountRepo.findById(accountId);
    if (!account) {
      throw new AppError('NOT_FOUND', `Account ${accountId} not found.`);
    }
    return this.txRepo.listByAccount(accountId);
  }

  create(input: CreateTransactionInput): CreateTransactionResult {
    const requestHash = input.idempotency_key
      ? hashPayload({
          account_id: input.account_id,
          type: input.type,
          amount_minor: input.amount_minor,
          description: input.description ?? '',
        })
      : null;

    const run = this.db.transaction((): CreateTransactionResult => {
      const account = this.accountRepo.findById(input.account_id);
      if (!account) {
        throw new AppError('NOT_FOUND', `Account ${input.account_id} not found.`);
      }

      if (input.idempotency_key) {
        const existing = this.txRepo.findByIdempotencyKey(input.idempotency_key);
        if (existing) {
          if (existing.request_hash !== requestHash) {
            throw new AppError(
              'IDEMPOTENCY_CONFLICT',
              'Idempotency key reused with a different payload.',
              { idempotency_key: input.idempotency_key },
            );
          }
          return { transaction: existing, replay: true };
        }
      }

      const delta = input.type === 'CREDIT' ? input.amount_minor : -input.amount_minor;

      const transaction = this.txRepo.insert({
        account_id: input.account_id,
        type: input.type,
        amount_minor: input.amount_minor,
        description: input.description,
        external_idempotency_key: input.idempotency_key,
        request_hash: requestHash,
        transfer_id: null,
      });

      const changed = this.accountRepo.applyDelta(input.account_id, delta);
      if (changed === 0) {
        throw new AppError(
          'INSUFFICIENT_FUNDS',
          'Account balance is insufficient for this debit.',
          {
            account_id: input.account_id,
            requested_minor: input.amount_minor,
            available_minor: account.balance_minor,
          },
        );
      }

      return { transaction, replay: false };
    });

    const result = run.immediate();

    if (!result.replay) {
      const accountAfter = this.accountRepo.findById(result.transaction.account_id);
      this.bus.publish({
        type: 'TransactionCreated',
        transaction_id: result.transaction.id,
        account_id: result.transaction.account_id,
        kind: result.transaction.type,
        amount_minor: result.transaction.amount_minor,
        currency: accountAfter?.currency ?? '',
        transfer_id: result.transaction.transfer_id,
        occurred_at: result.transaction.created_at,
      });
    }

    return result;
  }
}
