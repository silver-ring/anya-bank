import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDatabase } from './db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');

const dbPath = process.env.DB_PATH ?? path.join(repoRoot, 'data', 'anya.db');
const port = Number.parseInt(process.env.PORT ?? '3000', 10);
const staticDir = process.env.STATIC_DIR ?? path.join(repoRoot, 'web', 'dist');
const openapiPath = process.env.OPENAPI_PATH ?? path.join(repoRoot, 'openapi.yaml');

const db = openDatabase(dbPath);
const { app } = createApp({
  db,
  staticDir,
  openapiPath,
  attachConsoleLogger: true,
});

const server = app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`[server] listening on http://localhost:${port}`);
  // eslint-disable-next-line no-console
  console.log(`[server] db: ${dbPath}`);
});

const shutdown = (signal: string): void => {
  // eslint-disable-next-line no-console
  console.log(`[server] ${signal} received, closing`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
