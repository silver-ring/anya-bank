import { api, type Account } from '../api.js';

function formatDate(raw: string): string {
  try {
    return new Date(raw).toLocaleString();
  } catch {
    return raw;
  }
}

export async function renderAccountsView(host: HTMLElement): Promise<void> {
  host.innerHTML = '<div class="empty">Loading accounts&hellip;</div>';
  try {
    const { accounts } = await api.listAccounts();
    if (accounts.length === 0) {
      host.innerHTML = '<div class="empty">No accounts yet. Create one via POST /api/accounts.</div>';
      return;
    }
    host.innerHTML = '<h2 style="margin:0 0 0.8rem;">Accounts</h2>';
    const frag = document.createDocumentFragment();
    for (const a of accounts) {
      frag.appendChild(accountCard(a));
    }
    host.appendChild(frag);
  } catch (err) {
    host.innerHTML = `<div class="error">${(err as Error).message}</div>`;
  }
}

function accountCard(a: Account): HTMLElement {
  const el = document.createElement('div');
  el.className = 'card';
  el.setAttribute('role', 'link');
  el.setAttribute('tabindex', '0');
  el.addEventListener('click', () => {
    window.location.hash = `#/accounts/${a.id}`;
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      window.location.hash = `#/accounts/${a.id}`;
    }
  });
  el.innerHTML = `
    <div>
      <div class="owner">${escape(a.owner_name)}</div>
      <div class="sub">#${a.id} &middot; ${a.currency} &middot; opened ${formatDate(a.created_at)}</div>
    </div>
    <div class="balance">${escape(a.balance)} ${a.currency}</div>
  `;
  return el;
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
