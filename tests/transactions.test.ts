import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, type TestApp } from './helpers.js';

describe('transactions', () => {
  let t: TestApp;
  let accountId: number;

  beforeEach(async () => {
    t = buildTestApp();
    const acc = await request(t.app).post('/api/accounts').send({ owner_name: 'Alice', currency: 'USD' });
    accountId = acc.body.id;
  });
  afterEach(() => {
    t.db.close();
  });

  it('CREDIT increases balance', async () => {
    const res = await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'CREDIT', amount: '100.50', description: 'salary' });
    expect(res.status).toBe(201);
    expect(res.body.transaction).toMatchObject({ type: 'CREDIT', amount: '100.50' });

    const account = await request(t.app).get(`/api/accounts/${accountId}`);
    expect(account.body.balance).toBe('100.50');
  });

  it('DEBIT decreases balance', async () => {
    await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'CREDIT', amount: '200.00' });
    const res = await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'DEBIT', amount: '75.50', description: 'groceries' });
    expect(res.status).toBe(201);
    const account = await request(t.app).get(`/api/accounts/${accountId}`);
    expect(account.body.balance).toBe('124.50');
  });

  it('rejects DEBIT that would go negative with 422 and leaves balance unchanged', async () => {
    await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'CREDIT', amount: '20.00' });
    const res = await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'DEBIT', amount: '100.00' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INSUFFICIENT_FUNDS');

    const account = await request(t.app).get(`/api/accounts/${accountId}`);
    expect(account.body.balance).toBe('20.00');
  });

  it('rejects zero, negative, or malformed amounts with 400', async () => {
    for (const amount of ['0', '0.00', '-5.00', 'abc', '1.234']) {
      const res = await request(t.app)
        .post(`/api/accounts/${accountId}/transactions`)
        .send({ type: 'CREDIT', amount });
      expect(res.status, `amount=${amount}`).toBe(400);
    }
  });

  it('rejects unknown type with 400', async () => {
    const res = await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'WITHDRAW', amount: '5.00' });
    expect(res.status).toBe(400);
  });

  it('404 when creating transaction on missing account', async () => {
    const res = await request(t.app)
      .post('/api/accounts/99999/transactions')
      .send({ type: 'CREDIT', amount: '1.00' });
    expect(res.status).toBe(404);
  });

  it('lists transactions for an account', async () => {
    await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'CREDIT', amount: '10.00' });
    await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'DEBIT', amount: '3.00' });
    const res = await request(t.app).get(`/api/accounts/${accountId}/transactions`);
    expect(res.status).toBe(200);
    expect(res.body.transactions).toHaveLength(2);
  });
});
