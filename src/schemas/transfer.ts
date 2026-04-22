import { z } from 'zod';
import { isValidAmountString, toMinorUnits } from '../money.js';

const AmountString = z
  .string()
  .refine(isValidAmountString, { message: 'amount must be a decimal string with up to 2 decimal places' })
  .refine((v) => isValidAmountString(v) && toMinorUnits(v) > 0, {
    message: 'amount must be greater than zero',
  });

const AccountId = z.number().int().positive();

export const CreateTransferBody = z
  .object({
    from_account_id: AccountId,
    to_account_id: AccountId,
    amount: AmountString,
    description: z.string().trim().max(500).optional(),
    idempotency_key: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

export type CreateTransferBody = z.infer<typeof CreateTransferBody>;
