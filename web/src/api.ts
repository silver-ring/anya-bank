export type Account = {
  id: number;
  owner_name: string;
  currency: string;
  balance: string;
  created_at: string;
};

export type Transaction = {
  id: number;
  account_id: number;
  type: 'CREDIT' | 'DEBIT';
  amount: string;
  description: string | null;
  external_idempotency_key: string | null;
  transfer_id: number | null;
  created_at: string;
};

const base = '/api';

async function req<T>(path: string): Promise<T> {
  const res = await fetch(`${base}${path}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = body?.error?.message ?? `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  listAccounts: (): Promise<{ accounts: Account[] }> => req('/accounts'),
  getAccount: (id: number): Promise<Account> => req(`/accounts/${id}`),
  listTransactions: (id: number): Promise<{ transactions: Transaction[] }> =>
    req(`/accounts/${id}/transactions`),
};
