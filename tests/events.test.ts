import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, type TestApp } from './helpers.js';

describe('events', () => {
  let t: TestApp;
  beforeEach(() => {
    t = buildTestApp();
  });
  afterEach(() => {
    t.db.close();
  });

  it('emits TransactionCreated on successful transaction, none on failure', async () => {
    const a = await request(t.app).post('/api/accounts').send({ owner_name: 'Alice', currency: 'USD' });

    await request(t.app)
      .post(`/api/accounts/${a.body.id}/transactions`)
      .send({ type: 'CREDIT', amount: '5.00' });

    await request(t.app)
      .post(`/api/accounts/${a.body.id}/transactions`)
      .send({ type: 'DEBIT', amount: '1000.00' });

    const txEvents = t.events.filter((e) => e.type === 'TransactionCreated');
    expect(txEvents).toHaveLength(1);
    expect(txEvents[0]).toMatchObject({
      kind: 'CREDIT',
      amount_minor: 500,
      currency: 'USD',
    });
  });

  it('emits TransferCreated on successful transfer, none on rolled back transfer', async () => {
    const a = await request(t.app).post('/api/accounts').send({ owner_name: 'Alice', currency: 'USD' });
    const b = await request(t.app).post('/api/accounts').send({ owner_name: 'Bob', currency: 'USD' });
    await request(t.app)
      .post(`/api/accounts/${a.body.id}/transactions`)
      .send({ type: 'CREDIT', amount: '100.00' });

    await request(t.app)
      .post('/api/transfers')
      .send({ from_account_id: a.body.id, to_account_id: b.body.id, amount: '30.00' });

    await request(t.app)
      .post('/api/transfers')
      .send({ from_account_id: a.body.id, to_account_id: b.body.id, amount: '9999.00' });

    const transferEvents = t.events.filter((e) => e.type === 'TransferCreated');
    expect(transferEvents).toHaveLength(1);
    expect(transferEvents[0]).toMatchObject({
      from_account_id: a.body.id,
      to_account_id: b.body.id,
      amount_minor: 3000,
    });
  });

  it('does not emit on idempotency replay', async () => {
    const a = await request(t.app).post('/api/accounts').send({ owner_name: 'Alice', currency: 'USD' });

    const body = { type: 'CREDIT', amount: '5.00', idempotency_key: 'k1' };
    await request(t.app).post(`/api/accounts/${a.body.id}/transactions`).send(body);
    await request(t.app).post(`/api/accounts/${a.body.id}/transactions`).send(body);

    const txEvents = t.events.filter((e) => e.type === 'TransactionCreated');
    expect(txEvents).toHaveLength(1);
  });
});
