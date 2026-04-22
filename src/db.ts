import Database, { type Database as DatabaseType } from 'better-sqlite3';

export type DB = DatabaseType;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS accounts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_name    TEXT    NOT NULL,
  currency      TEXT    NOT NULL CHECK (length(currency) = 3),
  balance_minor INTEGER NOT NULL DEFAULT 0 CHECK (balance_minor >= 0),
  created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_accounts_owner    ON accounts(owner_name);
CREATE INDEX IF NOT EXISTS idx_accounts_currency ON accounts(currency);

CREATE TABLE IF NOT EXISTS transfers (
  id                       INTEGER PRIMARY KEY AUTOINCREMENT,
  from_account_id          INTEGER NOT NULL REFERENCES accounts(id),
  to_account_id            INTEGER NOT NULL REFERENCES accounts(id),
  amount_minor             INTEGER NOT NULL CHECK (amount_minor > 0),
  currency                 TEXT    NOT NULL,
  description              TEXT,
  debit_transaction_id     INTEGER REFERENCES transactions(id),
  credit_transaction_id    INTEGER REFERENCES transactions(id),
  external_idempotency_key TEXT,
  request_hash             TEXT,
  created_at               TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_tr_idem
  ON transfers(external_idempotency_key)
  WHERE external_idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS transactions (
  id                       INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id               INTEGER NOT NULL REFERENCES accounts(id),
  type                     TEXT    NOT NULL CHECK (type IN ('CREDIT','DEBIT')),
  amount_minor             INTEGER NOT NULL CHECK (amount_minor > 0),
  description              TEXT,
  external_idempotency_key TEXT,
  request_hash             TEXT,
  transfer_id              INTEGER REFERENCES transfers(id),
  created_at               TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_tx_idem
  ON transactions(external_idempotency_key)
  WHERE external_idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tx_account ON transactions(account_id, created_at);
CREATE INDEX IF NOT EXISTS idx_tx_transfer ON transactions(transfer_id);
`;

export function openDatabase(filename: string): DB {
  const db = new Database(filename);
  if (filename !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('synchronous = NORMAL');
  db.exec(SCHEMA);
  return db;
}
