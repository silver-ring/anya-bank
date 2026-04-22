import { AppError } from '../errors.js';
import { isSupportedCurrency } from '../money.js';
import type { AccountFilters, AccountRepository, AccountRow } from '../repositories/accounts.js';

export class AccountService {
  constructor(private readonly repo: AccountRepository) {}

  create(owner_name: string, currency: string): AccountRow {
    if (!isSupportedCurrency(currency)) {
      throw new AppError('VALIDATION_ERROR', `Unsupported currency: ${currency}`, {
        currency,
      });
    }
    return this.repo.insert(owner_name, currency);
  }

  get(id: number): AccountRow {
    const row = this.repo.findById(id);
    if (!row) {
      throw new AppError('NOT_FOUND', `Account ${id} not found.`);
    }
    return row;
  }

  list(filters: AccountFilters): AccountRow[] {
    return this.repo.list(filters);
  }
}
