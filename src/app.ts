import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type Request, type Response } from 'express';
import swaggerUi from 'swagger-ui-express';
import { parse as parseYaml } from 'yaml';
import type { DB } from './db.js';
import { errorHandler } from './errors.js';
import { attachConsoleSubscriber, EventBus } from './events.js';
import { AccountRepository } from './repositories/accounts.js';
import { TransactionRepository } from './repositories/transactions.js';
import { TransferRepository } from './repositories/transfers.js';
import { createAccountsRouter } from './routes/accounts.js';
import { createHealthRouter } from './routes/health.js';
import { createAccountTransactionsRouter } from './routes/transactions.js';
import { createTransfersRouter } from './routes/transfers.js';
import { AccountService } from './services/accounts.js';
import { TransactionService } from './services/transactions.js';
import { TransferService } from './services/transfers.js';

export type AppDeps = {
  db: DB;
  bus?: EventBus;
  staticDir?: string | null;
  openapiPath?: string | null;
  attachConsoleLogger?: boolean;
};

export type BuiltApp = {
  app: Express;
  bus: EventBus;
};

export function createApp(deps: AppDeps): BuiltApp {
  const bus = deps.bus ?? new EventBus();
  if (deps.attachConsoleLogger) {
    attachConsoleSubscriber(bus);
  }

  const accountRepo = new AccountRepository(deps.db);
  const txRepo = new TransactionRepository(deps.db);
  const transferRepo = new TransferRepository(deps.db);

  const accountService = new AccountService(accountRepo);
  const txService = new TransactionService(deps.db, accountRepo, txRepo, bus);
  const transferService = new TransferService(deps.db, accountRepo, txRepo, transferRepo, bus);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.use('/api/healthz', createHealthRouter());
  const accountsRouter = createAccountsRouter(accountService, txService);
  accountsRouter.use('/:id/transactions', createAccountTransactionsRouter(txService));
  app.use('/api/accounts', accountsRouter);
  app.use('/api/transfers', createTransfersRouter(transferService));

  if (deps.openapiPath && fs.existsSync(deps.openapiPath)) {
    const raw = fs.readFileSync(deps.openapiPath, 'utf8');
    const spec = parseYaml(raw) as Record<string, unknown>;
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(spec));
    app.get('/api/openapi.json', (_req, res) => res.json(spec));
  }

  if (deps.staticDir && fs.existsSync(deps.staticDir)) {
    app.use(express.static(deps.staticDir));
    app.get(/^\/(?!api\/|api-docs).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(deps.staticDir!, 'index.html'));
    });
  }

  app.use((_req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Route not found.' },
    });
  });

  app.use(errorHandler);

  return { app, bus };
}
