import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, type TestApp } from './helpers.js';

describe('transfers', () => {
  let t: TestApp;
  let fromId: number;
  let toId: number;

  beforeEach(async () => {
    t = buildTestApp();
    const a = await request(t.app).post('/api/accounts').send({ owner_name: 'Alice', currency: 'USD' });
    const b = await request(t.app).post('/api/accounts').send({ owner_name: 'Bob', currency: 'USD' });
    fromId = a.body.id;
    toId = b.body.id;
    await request(t.app)
      .post(`/api/accounts/${fromId}/transactions`)
      .send({ type: 'CREDIT', amount: '200.00' });
  });
  afterEach(() => {
    t.db.close();
  });

  it('happy path: debits source, credits destination, links both transactions', async () => {
    const res = await request(t.app)
      .post('/api/transfers')
      .send({ from_account_id: fromId, to_account_id: toId, amount: '50.00', description: 'lunch' });
    expect(res.status).toBe(201);
    expect(res.body.transfer).toMatchObject({
      from_account_id: fromId,
      to_account_id: toId,
      amount: '50.00',
      currency: 'USD',
    });
    expect(res.body.transfer.debit_transaction_id).toBeTypeOf('number');
    expect(res.body.transfer.credit_transaction_id).toBeTypeOf('number');

    const src = await request(t.app).get(`/api/accounts/${fromId}`);
    const dst = await request(t.app).get(`/api/accounts/${toId}`);
    expect(src.body.balance).toBe('150.00');
    expect(dst.body.balance).toBe('50.00');

    const srcTx = await request(t.app).get(`/api/accounts/${fromId}/transactions`);
    const dstTx = await request(t.app).get(`/api/accounts/${toId}/transactions`);
    const legDebit = srcTx.body.transactions.find((x: { type: string }) => x.type === 'DEBIT');
    const legCredit = dstTx.body.transactions[0];
    expect(legDebit.transfer_id).toBe(res.body.transfer.id);
    expect(legCredit.transfer_id).toBe(res.body.transfer.id);
  });

  it('rejects cross-currency with 422 and leaves balances unchanged', async () => {
    const c = await request(t.app).post('/api/accounts').send({ owner_name: 'Carla', currency: 'EUR' });
    const res = await request(t.app)
      .post('/api/transfers')
      .send({ from_account_id: fromId, to_account_id: c.body.id, amount: '10.00' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CURRENCY_MISMATCH');

    const src = await request(t.app).get(`/api/accounts/${fromId}`);
    const dst = await request(t.app).get(`/api/accounts/${c.body.id}`);
    expect(src.body.balance).toBe('200.00');
    expect(dst.body.balance).toBe('0.00');
  });

  it('rejects same-account transfer', async () => {
    const res = await request(t.app)
      .post('/api/transfers')
      .send({ from_account_id: fromId, to_account_id: fromId, amount: '1.00' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('SAME_ACCOUNT_TRANSFER');
  });

  it('rejects insufficient funds with 422, no balance change, no transfer row visible', async () => {
    const res = await request(t.app)
      .post('/api/transfers')
      .send({ from_account_id: fromId, to_account_id: toId, amount: '500.00' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INSUFFICIENT_FUNDS');

    const src = await request(t.app).get(`/api/accounts/${fromId}`);
    const dst = await request(t.app).get(`/api/accounts/${toId}`);
    expect(src.body.balance).toBe('200.00');
    expect(dst.body.balance).toBe('0.00');

    const srcTx = await request(t.app).get(`/api/accounts/${fromId}/transactions`);
    const debits = srcTx.body.transactions.filter((x: { type: string }) => x.type === 'DEBIT');
    expect(debits).toHaveLength(0);
  });

  it('404 when source or destination account missing', async () => {
    const a = await request(t.app)
      .post('/api/transfers')
      .send({ from_account_id: 999, to_account_id: toId, amount: '1.00' });
    expect(a.status).toBe(404);
    const b = await request(t.app)
      .post('/api/transfers')
      .send({ from_account_id: fromId, to_account_id: 999, amount: '1.00' });
    expect(b.status).toBe(404);
  });

  it('GET /api/transfers/:id returns the transfer', async () => {
    const created = await request(t.app)
      .post('/api/transfers')
      .send({ from_account_id: fromId, to_account_id: toId, amount: '10.00' });
    const res = await request(t.app).get(`/api/transfers/${created.body.transfer.id}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(created.body.transfer.id);
  });
});
