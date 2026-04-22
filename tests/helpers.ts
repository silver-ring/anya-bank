import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db.js';
import { EventBus, type DomainEvent } from '../src/events.js';

export function buildTestApp() {
  const db = openDatabase(':memory:');
  const bus = new EventBus();
  const events: DomainEvent[] = [];
  bus.on('TransactionCreated', (e) => events.push(e));
  bus.on('TransferCreated', (e) => events.push(e));
  const { app } = createApp({ db, bus, staticDir: null, openapiPath: null });
  return { app, db, bus, events };
}

export type TestApp = ReturnType<typeof buildTestApp>;
