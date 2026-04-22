import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, type TestApp } from './helpers.js';

describe('idempotency', () => {
  let t: TestApp;
  let accountId: number;

  beforeEach(async () => {
    t = buildTestApp();
    const a = await request(t.app).post('/api/accounts').send({ owner_name: 'Alice', currency: 'USD' });
    accountId = a.body.id;
  });
  afterEach(() => {
    t.db.close();
  });

  it('transaction replay with same key + same payload returns same row, balance applied once', async () => {
    const body = { type: 'CREDIT', amount: '50.00', description: 'seed', idempotency_key: 'tx-1' };
    const first = await request(t.app).post(`/api/accounts/${accountId}/transactions`).send(body);
    const second = await request(t.app).post(`/api/accounts/${accountId}/transactions`).send(body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.transaction.id).toBe(second.body.transaction.id);
    expect(first.body.replay).toBe(false);
    expect(second.body.replay).toBe(true);

    const account = await request(t.app).get(`/api/accounts/${accountId}`);
    expect(account.body.balance).toBe('50.00');

    const list = await request(t.app).get(`/api/accounts/${accountId}/transactions`);
    expect(list.body.transactions).toHaveLength(1);
  });

  it('transaction conflict: same key, different amount -> 409', async () => {
    await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'CREDIT', amount: '10.00', idempotency_key: 'tx-2' });
    const res = await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'CREDIT', amount: '99.00', idempotency_key: 'tx-2' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('transaction conflict: same key, different type -> 409', async () => {
    await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'CREDIT', amount: '10.00', idempotency_key: 'tx-3' });
    const res = await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'DEBIT', amount: '10.00', idempotency_key: 'tx-3' });
    expect(res.status).toBe(409);
  });

  it('transfer replay with same key + same payload returns same row once', async () => {
    const b = await request(t.app).post('/api/accounts').send({ owner_name: 'Bob', currency: 'USD' });
    await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'CREDIT', amount: '100.00' });

    const body = {
      from_account_id: accountId,
      to_account_id: b.body.id,
      amount: '25.00',
      idempotency_key: 'xfer-1',
    };
    const first = await request(t.app).post('/api/transfers').send(body);
    const second = await request(t.app).post('/api/transfers').send(body);

    expect(first.body.transfer.id).toBe(second.body.transfer.id);
    expect(second.body.replay).toBe(true);

    const src = await request(t.app).get(`/api/accounts/${accountId}`);
    expect(src.body.balance).toBe('75.00');
  });

  it('transfer conflict: same key, different amount -> 409', async () => {
    const b = await request(t.app).post('/api/accounts').send({ owner_name: 'Bob', currency: 'USD' });
    await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'CREDIT', amount: '100.00' });

    await request(t.app).post('/api/transfers').send({
      from_account_id: accountId,
      to_account_id: b.body.id,
      amount: '25.00',
      idempotency_key: 'xfer-2',
    });
    const res = await request(t.app).post('/api/transfers').send({
      from_account_id: accountId,
      to_account_id: b.body.id,
      amount: '50.00',
      idempotency_key: 'xfer-2',
    });
    expect(res.status).toBe(409);
  });
});
