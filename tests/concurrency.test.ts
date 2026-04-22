import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, type TestApp } from './helpers.js';

describe('concurrency', () => {
  let t: TestApp;
  let accountId: number;

  beforeEach(async () => {
    t = buildTestApp();
    const a = await request(t.app).post('/api/accounts').send({ owner_name: 'Alice', currency: 'USD' });
    accountId = a.body.id;
    await request(t.app)
      .post(`/api/accounts/${accountId}/transactions`)
      .send({ type: 'CREDIT', amount: '100.00' });
  });
  afterEach(() => {
    t.db.close();
  });

  it('parallel DEBITs never drive balance below zero', async () => {
    const attempts = 20;
    const each = '10.00';
    const results = await Promise.all(
      Array.from({ length: attempts }, () =>
        request(t.app)
          .post(`/api/accounts/${accountId}/transactions`)
          .send({ type: 'DEBIT', amount: each }),
      ),
    );

    const ok = results.filter((r) => r.status === 201).length;
    const failed = results.filter((r) => r.status === 422).length;
    expect(ok).toBe(10);
    expect(failed).toBe(10);

    const acc = await request(t.app).get(`/api/accounts/${accountId}`);
    expect(acc.body.balance).toBe('0.00');
  });
});
