import { api, type Transaction } from '../api.js';

function formatDate(raw: string): string {
  try {
    return new Date(raw).toLocaleString();
  } catch {
    return raw;
  }
}

function escape(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[c]!);
}

export async function renderTransactionsView(host: HTMLElement, accountId: number): Promise<void> {
  host.innerHTML = '<div class="empty">Loading&hellip;</div>';
  try {
    const [account, list] = await Promise.all([
      api.getAccount(accountId),
      api.listTransactions(accountId),
    ]);

    const header = document.createElement('div');
    header.innerHTML = `
      <a class="btn-link" href="#/">&larr; Accounts</a>
      <div class="balance-hero">
        <div>
          <div class="label">${escape(account.owner_name)} &middot; #${account.id}</div>
          <div class="amount">${escape(account.balance)} ${account.currency}</div>
        </div>
        <div class="sub">${account.currency} account</div>
      </div>
      <h2 style="margin:0.5rem 0 0.5rem;">Transactions</h2>
    `;
    host.innerHTML = '';
    host.appendChild(header);

    if (list.transactions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No transactions yet.';
      host.appendChild(empty);
      return;
    }

    for (const tx of list.transactions) {
      host.appendChild(txRow(tx, account.currency));
    }
  } catch (err) {
    host.innerHTML = `<div class="error">${(err as Error).message}</div>`;
  }
}

function txRow(tx: Transaction, currency: string): HTMLElement {
  const row = document.createElement('div');
  row.className = 'tx-row';
  const sign = tx.type === 'CREDIT' ? '+' : '-';
  const desc = tx.description ?? (tx.transfer_id ? `Transfer #${tx.transfer_id}` : tx.type);
  row.innerHTML = `
    <div>
      <div class="desc">${escape(desc)}</div>
      <div class="meta">${formatDate(tx.created_at)}</div>
    </div>
    <div class="amount ${tx.type}">${sign}${escape(tx.amount)} ${currency}</div>
  `;
  return row;
}
