import { Router } from 'express';
import { parsed, parseIdParam, validate } from '../middleware/validate.js';
import { CreateAccountBody, ListAccountsQuery } from '../schemas/account.js';
import { toAccountDTO, toTransactionDTO } from '../serialize.js';
import type { AccountService } from '../services/accounts.js';
import type { TransactionService } from '../services/transactions.js';

export function createAccountsRouter(
  accountService: AccountService,
  transactionService: TransactionService,
): Router {
  const router = Router();

  router.post('/', validate(CreateAccountBody, 'body'), (req, res) => {
    const body = parsed<typeof CreateAccountBody._type>(req, 'body');
    const account = accountService.create(body.owner_name, body.currency);
    res.status(201).json(toAccountDTO(account));
  });

  router.get('/', validate(ListAccountsQuery, 'query'), (req, res) => {
    const q = parsed<typeof ListAccountsQuery._type>(req, 'query');
    const accounts = accountService.list(q);
    res.json({ accounts: accounts.map(toAccountDTO) });
  });

  router.get('/:id', (req, res) => {
    const id = parseIdParam(req.params.id!, 'account id');
    const account = accountService.get(id);
    res.json(toAccountDTO(account));
  });

  router.get('/:id/transactions', (req, res) => {
    const id = parseIdParam(req.params.id!, 'account id');
    const rows = transactionService.listByAccount(id);
    res.json({ transactions: rows.map(toTransactionDTO) });
  });

  return router;
}
