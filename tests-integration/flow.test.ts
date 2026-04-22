import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { req, startHarness, type IntegrationHarness } from './helpers.js';

describe('integration: full money-movement flow over HTTP + on-disk SQLite', () => {
  let h: IntegrationHarness;

  beforeEach(async () => {
    h = await startHarness();
  });
  afterEach(async () => {
    await h.close();
  });

  it('creates accounts, credits, transfers, lists transactions, respects idempotency and atomicity', async () => {
    const alice = await req(h.baseUrl, '/api/accounts', {
      method: 'POST',
      body: JSON.stringify({ owner_name: 'Alice', currency: 'USD' }),
    });
    expect(alice.status).toBe(201);

    const bob = await req(h.baseUrl, '/api/accounts', {
      method: 'POST',
      body: JSON.stringify({ owner_name: 'Bob', currency: 'USD' }),
    });
    expect(bob.status).toBe(201);

    const credit = await req(h.baseUrl, `/api/accounts/${alice.body.id}/transactions`, {
      method: 'POST',
      body: JSON.stringify({
        type: 'CREDIT',
        amount: '500.00',
        description: 'Opening',
        idempotency_key: 'it-seed-1',
      }),
    });
    expect(credit.status).toBe(201);
    expect(credit.body.replay).toBe(false);

    const replay = await req(h.baseUrl, `/api/accounts/${alice.body.id}/transactions`, {
      method: 'POST',
      body: JSON.stringify({
        type: 'CREDIT',
        amount: '500.00',
        description: 'Opening',
        idempotency_key: 'it-seed-1',
      }),
    });
    expect(replay.status).toBe(201);
    expect(replay.body.replay).toBe(true);
    expect(replay.body.transaction.id).toBe(credit.body.transaction.id);

    const conflict = await req(h.baseUrl, `/api/accounts/${alice.body.id}/transactions`, {
      method: 'POST',
      body: JSON.stringify({
        type: 'CREDIT',
        amount: '1.00',
        idempotency_key: 'it-seed-1',
      }),
    });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('IDEMPOTENCY_CONFLICT');

    const transfer = await req(h.baseUrl, '/api/transfers', {
      method: 'POST',
      body: JSON.stringify({
        from_account_id: alice.body.id,
        to_account_id: bob.body.id,
        amount: '120.25',
        description: 'Shared rent',
        idempotency_key: 'it-rent-1',
      }),
    });
    expect(transfer.status).toBe(201);
    expect(transfer.body.transfer.debit_transaction_id).toBeTypeOf('number');
    expect(transfer.body.transfer.credit_transaction_id).toBeTypeOf('number');

    const aliceAfter = await req(h.baseUrl, `/api/accounts/${alice.body.id}`);
    const bobAfter = await req(h.baseUrl, `/api/accounts/${bob.body.id}`);
    expect(aliceAfter.body.balance).toBe('379.75');
    expect(bobAfter.body.balance).toBe('120.25');

    const aliceTx = await req(h.baseUrl, `/api/accounts/${alice.body.id}/transactions`);
    expect(aliceTx.body.transactions).toHaveLength(2);
    const debitLeg = aliceTx.body.transactions.find(
      (t: { type: string }) => t.type === 'DEBIT',
    );
    expect(debitLeg.transfer_id).toBe(transfer.body.transfer.id);

    const bobTx = await req(h.baseUrl, `/api/accounts/${bob.body.id}/transactions`);
    expect(bobTx.body.transactions).toHaveLength(1);
    expect(bobTx.body.transactions[0].type).toBe('CREDIT');

    const overdraft = await req(h.baseUrl, '/api/transfers', {
      method: 'POST',
      body: JSON.stringify({
        from_account_id: alice.body.id,
        to_account_id: bob.body.id,
        amount: '9999.00',
      }),
    });
    expect(overdraft.status).toBe(422);
    expect(overdraft.body.error.code).toBe('INSUFFICIENT_FUNDS');

    const aliceFinal = await req(h.baseUrl, `/api/accounts/${alice.body.id}`);
    const bobFinal = await req(h.baseUrl, `/api/accounts/${bob.body.id}`);
    expect(aliceFinal.body.balance).toBe('379.75');
    expect(bobFinal.body.balance).toBe('120.25');
  });

  it('list filter + 404 shape over real HTTP', async () => {
    await req(h.baseUrl, '/api/accounts', {
      method: 'POST',
      body: JSON.stringify({ owner_name: 'Alice', currency: 'USD' }),
    });
    await req(h.baseUrl, '/api/accounts', {
      method: 'POST',
      body: JSON.stringify({ owner_name: 'Alice', currency: 'EUR' }),
    });
    const filtered = await req(h.baseUrl, '/api/accounts?currency=USD');
    expect(filtered.status).toBe(200);
    expect(filtered.body.accounts).toHaveLength(1);

    const missing = await req(h.baseUrl, '/api/accounts/9999');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });

  it('handles parallel debits safely over real HTTP', async () => {
    const acct = await req(h.baseUrl, '/api/accounts', {
      method: 'POST',
      body: JSON.stringify({ owner_name: 'Alice', currency: 'USD' }),
    });
    await req(h.baseUrl, `/api/accounts/${acct.body.id}/transactions`, {
      method: 'POST',
      body: JSON.stringify({ type: 'CREDIT', amount: '100.00' }),
    });

    const results = await Promise.all(
      Array.from({ length: 15 }, () =>
        req(h.baseUrl, `/api/accounts/${acct.body.id}/transactions`, {
          method: 'POST',
          body: JSON.stringify({ type: 'DEBIT', amount: '10.00' }),
        }),
      ),
    );
    const ok = results.filter((r) => r.status === 201).length;
    const fail = results.filter((r) => r.status === 422).length;
    expect(ok).toBe(10);
    expect(fail).toBe(5);

    const final = await req(h.baseUrl, `/api/accounts/${acct.body.id}`);
    expect(final.body.balance).toBe('0.00');
  });
});
