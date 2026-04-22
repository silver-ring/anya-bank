import { Router } from 'express';
import { parsed, parseIdParam, validate } from '../middleware/validate.js';
import { toMinorUnits } from '../money.js';
import { CreateTransactionBody } from '../schemas/transaction.js';
import { toTransactionDTO } from '../serialize.js';
import type { TransactionService } from '../services/transactions.js';

export function createAccountTransactionsRouter(
  transactionService: TransactionService,
): Router {
  const router = Router({ mergeParams: true });

  router.post('/', validate(CreateTransactionBody, 'body'), (req, res) => {
    const idRaw = req.params.id;
    const accountId = parseIdParam(Array.isArray(idRaw) ? (idRaw[0] ?? '') : (idRaw ?? ''), 'account id');
    const body = parsed<typeof CreateTransactionBody._type>(req, 'body');
    const result = transactionService.create({
      account_id: accountId,
      type: body.type,
      amount_minor: toMinorUnits(body.amount),
      description: body.description ?? null,
      idempotency_key: body.idempotency_key ?? null,
    });
    res.status(201).json({
      transaction: toTransactionDTO(result.transaction),
      replay: result.replay,
    });
  });

  return router;
}
