import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, type TestApp } from './helpers.js';

describe('accounts', () => {
  let t: TestApp;
  beforeEach(() => {
    t = buildTestApp();
  });
  afterEach(() => {
    t.db.close();
  });

  it('creates an account with default balance 0.00', async () => {
    const res = await request(t.app)
      .post('/api/accounts')
      .send({ owner_name: 'Alice', currency: 'USD' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: expect.any(Number),
      owner_name: 'Alice',
      currency: 'USD',
      balance: '0.00',
    });
  });

  it('gets an account by id', async () => {
    const created = await request(t.app)
      .post('/api/accounts')
      .send({ owner_name: 'Bob', currency: 'EUR' });
    const res = await request(t.app).get(`/api/accounts/${created.body.id}`);
    expect(res.status).toBe(200);
    expect(res.body.owner_name).toBe('Bob');
  });

  it('404 on missing account', async () => {
    const res = await request(t.app).get('/api/accounts/99999');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('lists and filters by owner_name', async () => {
    await request(t.app).post('/api/accounts').send({ owner_name: 'Alice', currency: 'USD' });
    await request(t.app).post('/api/accounts').send({ owner_name: 'Alice', currency: 'EUR' });
    await request(t.app).post('/api/accounts').send({ owner_name: 'Bob', currency: 'USD' });

    const all = await request(t.app).get('/api/accounts');
    expect(all.body.accounts).toHaveLength(3);

    const filtered = await request(t.app).get('/api/accounts?owner_name=Alice');
    expect(filtered.body.accounts).toHaveLength(2);
    expect(filtered.body.accounts.every((a: { owner_name: string }) => a.owner_name === 'Alice')).toBe(true);

    const byCurrency = await request(t.app).get('/api/accounts?currency=EUR');
    expect(byCurrency.body.accounts).toHaveLength(1);
  });

  it('rejects invalid currency at schema level', async () => {
    const res = await request(t.app)
      .post('/api/accounts')
      .send({ owner_name: 'Alice', currency: 'XYZ' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects unknown body fields (strict schema)', async () => {
    const res = await request(t.app)
      .post('/api/accounts')
      .send({ owner_name: 'Alice', currency: 'USD', balance: '999.00' });
    expect(res.status).toBe(400);
  });
});
