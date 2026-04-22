import { renderAccountsView } from './views/accounts.js';
import { renderTransactionsView } from './views/transactions.js';

const view = document.getElementById('view') as HTMLElement;
const nav = document.getElementById('nav') as HTMLElement;

function route(): void {
  const hash = window.location.hash || '#/';
  const match = /^#\/accounts\/(\d+)$/.exec(hash);
  if (match) {
    const id = Number.parseInt(match[1]!, 10);
    nav.innerHTML = `<a href="#/">All accounts</a>`;
    void renderTransactionsView(view, id);
    return;
  }
  nav.innerHTML = '';
  void renderAccountsView(view);
}

window.addEventListener('hashchange', route);
route();
