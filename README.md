# Anya Bank

A small backend service plus Capacitor-wrapped UI for managing customer accounts, immutable transactions, and atomic transfers. Built for the Anya Fullstack Developer Exercise.

Stack: Node.js 22, Express 5, TypeScript, SQLite (via `better-sqlite3`), Zod, Vitest, Vite, Ionic Capacitor.

## Quick start (Docker, one container)

```bash
docker build -t anya-bank .
docker run --rm -p 3000:3000 -v "$(pwd)/data:/app/data" anya-bank
```

Or via docker compose (preferred for local dev, includes healthcheck and named volume):

```bash
docker compose up --build
# tear down including the data volume:
docker compose down -v
```

Then open:

- UI, http://localhost:3000
- API docs (Swagger UI), http://localhost:3000/api-docs
- Health, http://localhost:3000/api/healthz

The SQLite file lives at `/app/data/anya.db` inside the container. The volume mount above is optional and persists state across runs.

## Quick start (local dev)

```bash
npm install
npm run dev           # backend with tsx watch on :3000
# in another terminal:
cd web && npx vite    # web UI with HMR on :5173, proxies /api -> :3000
```

Build and run like production:

```bash
npm run build
npm start
```

## Tests

Three layers:

```bash
npm test                  # 28 unit tests (Vitest + Supertest, in-memory SQLite)
npm run test:integration  # 3 integration tests (real HTTP server, on-disk SQLite)
npm run test:e2e          # 3 Playwright e2e tests (spins up docker compose, drives Chromium)
npm run test:all          # unit + integration (no docker)
```

- **Unit** (`tests/`): per-test in-memory DB via the `createApp(db)` factory. Covers accounts, credit/debit, transfers, idempotency, concurrency, events, validation.
- **Integration** (`tests-integration/`): boots the Express app on a random port with a temp on-disk SQLite file and hits it with real `fetch`. Exercises full request/response cycle over the network stack.
- **End-to-end** (`tests-e2e/`): Playwright drives the Capacitor web UI against the full docker compose stack. Runs `docker compose up --build --wait`, opens `http://localhost:3000`, clicks through the accounts list and transactions detail, checks Swagger UI, then tears the stack down.

E2E requires Docker to be running and a one-time Chromium install (`npx playwright install chromium`).

## API at a glance

| Method | Path                                  | Purpose                             |
| ------ | ------------------------------------- | ----------------------------------- |
| GET    | `/api/healthz`                        | Liveness                            |
| POST   | `/api/accounts`                       | Create account                      |
| GET    | `/api/accounts`                       | List accounts (`?owner_name`, `?currency`) |
| GET    | `/api/accounts/:id`                   | Account detail                      |
| GET    | `/api/accounts/:id/transactions`      | Transactions for account            |
| POST   | `/api/accounts/:id/transactions`      | Create CREDIT or DEBIT transaction  |
| POST   | `/api/transfers`                      | Create a transfer                   |
| GET    | `/api/transfers/:id`                  | Transfer detail                     |

Full spec served at `/api-docs` (Swagger UI) and `/api/openapi.json`. Source: `openapi.yaml`.

### Money format

Amounts are decimal strings with up to 2 decimal places, e.g. `"100.50"`. Internally they are stored as integer minor units (cents) to avoid any floating-point arithmetic on money.

### Example requests

Create two accounts:

```bash
curl -X POST http://localhost:3000/api/accounts \
  -H 'content-type: application/json' \
  -d '{"owner_name":"Alice","currency":"USD"}'

curl -X POST http://localhost:3000/api/accounts \
  -H 'content-type: application/json' \
  -d '{"owner_name":"Bob","currency":"USD"}'
```

Credit Alice, then transfer to Bob:

```bash
curl -X POST http://localhost:3000/api/accounts/1/transactions \
  -H 'content-type: application/json' \
  -d '{"type":"CREDIT","amount":"500.00","description":"Opening balance","idempotency_key":"seed-1"}'

curl -X POST http://localhost:3000/api/transfers \
  -H 'content-type: application/json' \
  -d '{"from_account_id":1,"to_account_id":2,"amount":"75.00","description":"Lunch","idempotency_key":"pay-lunch-1"}'
```

## Android app

Capacitor wraps the same web bundle. The Android platform is committed under `android/`. Build locally (requires Android Studio and JDK 17):

```bash
npm run build:web
npx cap sync android
npx cap open android    # opens Android Studio
```

The container does not build the Android APK, only the web UI and the Express API, per the "single Docker container, easily runnable" reading of the brief.

## Design decisions

### Modeling

- `accounts (id, owner_name, currency, balance_minor, created_at)`. Balance stored on the account, updated transactionally.
- `transactions (id, account_id, type, amount_minor, description, external_idempotency_key, request_hash, transfer_id, created_at)`. Immutable once inserted.
- `transfers (id, from_account_id, to_account_id, amount_minor, currency, description, debit_transaction_id, credit_transaction_id, external_idempotency_key, request_hash, created_at)`.

A transfer is both a `Transfer` row and two linked immutable `transactions` rows (one DEBIT on the source, one CREDIT on the destination). Each transaction carries `transfer_id` pointing back, which makes listing account transactions show transfer legs naturally. The `Transfer` row is the atomic "the money moved" fact and owns the idempotency key.

### Money

Integer minor units in the database and in-memory. Decimal strings on the API wire. `Number.MAX_SAFE_INTEGER` gives us ~90 trillion dollars of headroom, which is plenty. Assumption: only 2-decimal currencies (USD, EUR, GBP). Non-2dp currencies (JPY, BHD) are out of scope.

### Atomicity

Every write path runs inside `db.transaction(fn).immediate()` (SQLite `BEGIN IMMEDIATE`). This acquires the write lock up front, so concurrent writers queue instead of racing. Any thrown exception inside the function triggers `ROLLBACK`.

The balance `UPDATE` is also guarded: `UPDATE accounts SET balance_minor = balance_minor - ? WHERE id = ? AND balance_minor - ? >= 0`. If the rowcount is zero on a DEBIT we throw `INSUFFICIENT_FUNDS`. This is belt-and-braces protection, `BEGIN IMMEDIATE` alone already serializes writes.

For production-scale concurrency, the same design maps cleanly onto Postgres with `SELECT ... FOR UPDATE` on the account rows, locking in a deterministic order to avoid deadlocks.

### Idempotency

When an `idempotency_key` is provided, the server:

1. Computes a SHA-256 hex of the canonical (keys-sorted) JSON of the effective payload.
2. Looks up the existing row by key inside the same transaction.
3. If found with a matching hash, returns the stored row with `replay: true` and the original success status (201).
4. If found with a different hash, returns `409 IDEMPOTENCY_CONFLICT`.
5. If missing, inserts normally. A partial `UNIQUE` index enforces single-use at the storage layer.

Scope: transaction keys are unique across `transactions`, transfer keys are unique across `transfers`. A key value can coincide across the two tables without conflict. The effective payload hash for transactions is `{account_id, type, amount_minor, description}`, for transfers `{from_account_id, to_account_id, amount_minor, description}`. Events are not re-emitted on a replay.

### Event-driven hook

An in-process typed event bus wraps Node's `EventEmitter`. Two events: `TransactionCreated`, `TransferCreated`. They are published **after** the DB transaction commits, never inside, so rolled-back operations never produce false events. A console subscriber is attached at startup for visibility.

To wire a real broker, replace the `EventBus` with a class exposing the same `publish(event)` / `on(type, handler)` shape that writes to Kafka/SNS/RabbitMQ. All service code is already bus-agnostic.

### Error responses

Uniform shape:

```json
{ "error": { "code": "INSUFFICIENT_FUNDS", "message": "...", "details": { ... } } }
```

| Code                      | HTTP | When                                                   |
| ------------------------- | ---- | ------------------------------------------------------ |
| `VALIDATION_ERROR`        | 400  | Zod parse failure, includes field-level issues         |
| `NOT_FOUND`               | 404  | Missing account, transaction, or transfer              |
| `IDEMPOTENCY_CONFLICT`    | 409  | Same key, different effective payload                  |
| `INSUFFICIENT_FUNDS`      | 422  | Would push balance below zero                          |
| `CURRENCY_MISMATCH`       | 422  | Cross-currency transfer (rejected per spec)            |
| `SAME_ACCOUNT_TRANSFER`   | 422  | `from_account_id == to_account_id`                     |
| `INTERNAL_ERROR`          | 500  | Unexpected failure                                     |

### Testing

Vitest + Supertest against a fresh in-memory SQLite per test, via `createApp(db)` factory. Highlights:

- Accounts create/get/list/filter
- CREDIT and DEBIT flows
- Insufficient funds rejection
- Validation edge cases (zero, negative, malformed, unknown type)
- Idempotency replay and conflict, both for transactions and transfers
- Transfer atomicity (cross-currency, insufficient funds, same-account)
- **Concurrent DEBIT race**: 20 parallel debits at 10.00 each on a 100.00 balance, expect exactly 10 to succeed, balance ends at 0
- Event emission on success, not on rollback, not on replay

## Assumptions

- Balance stored on the account, updated transactionally, per brief.
- 2-decimal-place currencies only (USD, EUR, GBP).
- Per-user AuthN/AuthZ out of scope, per brief.
- Pagination, rate-limiting, background workers out of scope. List endpoints have a hard `LIMIT 100` / `LIMIT 500` on transactions.
- Cross-currency transfers rejected.
- Container builds the web UI and API. The Android platform is checked in for local builds; the container does not cross-compile the APK.
- Transaction rows are append-only; there is no update or delete endpoint.

## Tradeoffs within the timebox

- Idempotency is per table, not globally cross-endpoint, to match the brief's "unique on the row" wording and avoid a second lookup path.
- OpenAPI is hand-written, not auto-generated from Zod. Simpler for now; a natural next step is `@asteasolutions/zod-to-openapi` as the single source of truth.
- The UI is vanilla TS under Vite, not Ionic React/Angular. Meets the requirement with fewer moving parts; a real Ionic component library would add polish but eat hours.
- SQLite is chosen for the single-container constraint. Production would be Postgres with `SELECT ... FOR UPDATE` on the account rows, same service layer.
- No auth, rate limiting, or request logging beyond the event bus.

## What I would add with more time

- Pagination (cursor-based) on list endpoints.
- Request logging (pino) with request ids.
- A proper OpenAPI generator driven from Zod schemas.
- Integration tests that stress the idempotency unique index under concurrency.
- Currency-aware minor-unit scale (drop the 2dp assumption).
- A richer UI: create-account form, create-transaction form, transfer form.
- CI: `docker build` + `npm test` on each PR.
- Structured metrics and health checks beyond `/healthz`.

## Repo layout

```
anya-bank/
  src/                 # Express API, TypeScript
    app.ts             # createApp factory, DI wiring
    server.ts          # bootstrap
    db.ts              # SQLite open + schema
    money.ts           # minor unit conversion
    errors.ts          # AppError + express error handler
    events.ts          # typed event bus
    schemas/           # Zod schemas per endpoint
    repositories/      # data access
    services/          # domain logic with BEGIN IMMEDIATE
    routes/            # Express routers
    middleware/        # validate middleware
  tests/               # Vitest + Supertest suites
  web/                 # Capacitor web UI (Vite + vanilla TS)
  android/             # Capacitor Android platform
  openapi.yaml         # OpenAPI 3 spec
  Dockerfile           # multi-stage, node:22-bookworm-slim
```
