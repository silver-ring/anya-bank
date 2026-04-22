import { z } from 'zod';
import { SUPPORTED_CURRENCIES } from '../money.js';

export const CreateAccountBody = z
  .object({
    owner_name: z.string().trim().min(1).max(200),
    currency: z.enum(SUPPORTED_CURRENCIES),
  })
  .strict();

export type CreateAccountBody = z.infer<typeof CreateAccountBody>;

export const ListAccountsQuery = z
  .object({
    owner_name: z.string().trim().min(1).max(200).optional(),
    currency: z.enum(SUPPORTED_CURRENCIES).optional(),
  })
  .strict();

export type ListAccountsQuery = z.infer<typeof ListAccountsQuery>;
