import type { DB } from '../db.js';
import { AppError } from '../errors.js';
import type { EventBus } from '../events.js';
import type { AccountRepository } from '../repositories/accounts.js';
import type { TransactionRepository } from '../repositories/transactions.js';
import type { TransferRepository, TransferRow } from '../repositories/transfers.js';
import { hashPayload } from './idempotency.js';

export type CreateTransferInput = {
  from_account_id: number;
  to_account_id: number;
  amount_minor: number;
  description: string | null;
  idempotency_key: string | null;
};

export type CreateTransferResult = {
  transfer: TransferRow;
  replay: boolean;
};

export class TransferService {
  constructor(
    private readonly db: DB,
    private readonly accountRepo: AccountRepository,
    private readonly txRepo: TransactionRepository,
    private readonly transferRepo: TransferRepository,
    private readonly bus: EventBus,
  ) {}

  get(id: number): TransferRow {
    const row = this.transferRepo.findById(id);
    if (!row) {
      throw new AppError('NOT_FOUND', `Transfer ${id} not found.`);
    }
    return row;
  }

  create(input: CreateTransferInput): CreateTransferResult {
    if (input.from_account_id === input.to_account_id) {
      throw new AppError('SAME_ACCOUNT_TRANSFER', 'from_account_id and to_account_id must differ.');
    }

    const requestHash = input.idempotency_key
      ? hashPayload({
          from_account_id: input.from_account_id,
          to_account_id: input.to_account_id,
          amount_minor: input.amount_minor,
          description: input.description ?? '',
        })
      : null;

    const run = this.db.transaction((): CreateTransferResult => {
      if (input.idempotency_key) {
        const existing = this.transferRepo.findByIdempotencyKey(input.idempotency_key);
        if (existing) {
          if (existing.request_hash !== requestHash) {
            throw new AppError(
              'IDEMPOTENCY_CONFLICT',
              'Idempotency key reused with a different payload.',
              { idempotency_key: input.idempotency_key },
            );
          }
          return { transfer: existing, replay: true };
        }
      }

      const from = this.accountRepo.findById(input.from_account_id);
      if (!from) {
        throw new AppError('NOT_FOUND', `Account ${input.from_account_id} not found.`);
      }
      const to = this.accountRepo.findById(input.to_account_id);
      if (!to) {
        throw new AppError('NOT_FOUND', `Account ${input.to_account_id} not found.`);
      }
      if (from.currency !== to.currency) {
        throw new AppError('CURRENCY_MISMATCH', 'Cross-currency transfers are not supported.', {
          from_currency: from.currency,
          to_currency: to.currency,
        });
      }

      const skeleton = this.transferRepo.insertSkeleton({
        from_account_id: input.from_account_id,
        to_account_id: input.to_account_id,
        amount_minor: input.amount_minor,
        currency: from.currency,
        description: input.description,
        external_idempotency_key: input.idempotency_key,
        request_hash: requestHash,
      });

      const debitTx = this.txRepo.insert({
        account_id: input.from_account_id,
        type: 'DEBIT',
        amount_minor: input.amount_minor,
        description: input.description,
        external_idempotency_key: null,
        request_hash: null,
        transfer_id: skeleton.id,
      });

      const creditTx = this.txRepo.insert({
        account_id: input.to_account_id,
        type: 'CREDIT',
        amount_minor: input.amount_minor,
        description: input.description,
        external_idempotency_key: null,
        request_hash: null,
        transfer_id: skeleton.id,
      });

      const fromChanged = this.accountRepo.applyDelta(input.from_account_id, -input.amount_minor);
      if (fromChanged === 0) {
        throw new AppError(
          'INSUFFICIENT_FUNDS',
          'Source account balance is insufficient for this transfer.',
          {
            account_id: input.from_account_id,
            requested_minor: input.amount_minor,
            available_minor: from.balance_minor,
          },
        );
      }

      const toChanged = this.accountRepo.applyDelta(input.to_account_id, input.amount_minor);
      if (toChanged === 0) {
        throw new AppError('INTERNAL_ERROR', 'Failed to credit destination account.');
      }

      const transfer = this.transferRepo.setLegs(skeleton.id, debitTx.id, creditTx.id);
      return { transfer, replay: false };
    });

    const result = run.immediate();

    if (!result.replay) {
      this.bus.publish({
        type: 'TransferCreated',
        transfer_id: result.transfer.id,
        from_account_id: result.transfer.from_account_id,
        to_account_id: result.transfer.to_account_id,
        amount_minor: result.transfer.amount_minor,
        currency: result.transfer.currency,
        debit_transaction_id: result.transfer.debit_transaction_id!,
        credit_transaction_id: result.transfer.credit_transaction_id!,
        occurred_at: result.transfer.created_at,
      });
    }

    return result;
  }
}
