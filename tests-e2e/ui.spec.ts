import { test, expect, type APIRequestContext } from '@playwright/test';

async function seed(request: APIRequestContext): Promise<{ alice: number; bob: number }> {
  const alice = await request.post('/api/accounts', {
    data: { owner_name: `Alice ${Date.now()}`, currency: 'USD' },
  });
  expect(alice.ok()).toBeTruthy();
  const aliceBody = await alice.json();

  const bob = await request.post('/api/accounts', {
    data: { owner_name: `Bob ${Date.now()}`, currency: 'USD' },
  });
  expect(bob.ok()).toBeTruthy();
  const bobBody = await bob.json();

  const credit = await request.post(`/api/accounts/${aliceBody.id}/transactions`, {
    data: { type: 'CREDIT', amount: '500.00', description: 'Opening balance' },
  });
  expect(credit.ok()).toBeTruthy();

  const transfer = await request.post('/api/transfers', {
    data: {
      from_account_id: aliceBody.id,
      to_account_id: bobBody.id,
      amount: '125.50',
      description: 'Shared rent',
    },
  });
  expect(transfer.ok()).toBeTruthy();

  return { alice: aliceBody.id, bob: bobBody.id };
}

test.describe('Anya Bank UI e2e', () => {
  test('accounts screen lists seeded accounts with balances', async ({ page, request }) => {
    const { alice, bob } = await seed(request);

    await page.goto('/');
    await expect(page.locator('h1')).toHaveText('Anya Bank');
    await expect(page.locator('h2').first()).toHaveText('Accounts');

    const cards = page.locator('.card');
    await expect(cards.filter({ hasText: `#${alice}` })).toBeVisible();
    await expect(cards.filter({ hasText: `#${bob}` })).toBeVisible();

    const aliceCard = cards.filter({ hasText: `#${alice}` });
    await expect(aliceCard.locator('.balance')).toHaveText('374.50 USD');

    const bobCard = cards.filter({ hasText: `#${bob}` });
    await expect(bobCard.locator('.balance')).toHaveText('125.50 USD');
  });

  test('clicking an account navigates to transactions with balance at top and back link', async ({
    page,
    request,
  }) => {
    const { alice } = await seed(request);

    await page.goto('/');
    const aliceCard = page.locator('.card').filter({ hasText: `#${alice}` });
    await aliceCard.click();

    await expect(page).toHaveURL(new RegExp(`#/accounts/${alice}$`));

    const hero = page.locator('.balance-hero');
    await expect(hero).toBeVisible();
    await expect(hero.locator('.amount')).toHaveText('374.50 USD');

    await expect(page.locator('h2').filter({ hasText: 'Transactions' })).toBeVisible();
    const rows = page.locator('.tx-row');
    await expect(rows).toHaveCount(2);

    const credit = rows.filter({ has: page.locator('.amount.CREDIT') });
    await expect(credit.first().locator('.amount')).toContainText('+500.00 USD');

    const debit = rows.filter({ has: page.locator('.amount.DEBIT') });
    await expect(debit.first().locator('.amount')).toContainText('-125.50 USD');

    await page.locator('a.btn-link', { hasText: 'Accounts' }).click();
    await expect(page).toHaveURL(/\/#?\/?$/);
    await expect(page.locator('h2').first()).toHaveText('Accounts');
  });

  test('api-docs page loads Swagger UI', async ({ page }) => {
    await page.goto('/api-docs/');
    await expect(page.locator('.swagger-ui').first()).toBeVisible();
    await expect(page.locator('.opblock')).not.toHaveCount(0);
  });
});
