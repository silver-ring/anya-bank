import { Router } from 'express';
import { parsed, parseIdParam, validate } from '../middleware/validate.js';
import { toMinorUnits } from '../money.js';
import { CreateTransferBody } from '../schemas/transfer.js';
import { toTransferDTO } from '../serialize.js';
import type { TransferService } from '../services/transfers.js';

export function createTransfersRouter(transferService: TransferService): Router {
  const router = Router();

  router.post('/', validate(CreateTransferBody, 'body'), (req, res) => {
    const body = parsed<typeof CreateTransferBody._type>(req, 'body');
    const result = transferService.create({
      from_account_id: body.from_account_id,
      to_account_id: body.to_account_id,
      amount_minor: toMinorUnits(body.amount),
      description: body.description ?? null,
      idempotency_key: body.idempotency_key ?? null,
    });
    res.status(201).json({
      transfer: toTransferDTO(result.transfer),
      replay: result.replay,
    });
  });

  router.get('/:id', (req, res) => {
    const id = parseIdParam(req.params.id!, 'transfer id');
    const row = transferService.get(id);
    res.json(toTransferDTO(row));
  });

  return router;
}
