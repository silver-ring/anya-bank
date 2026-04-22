import { z } from 'zod';
import { isValidAmountString, toMinorUnits } from '../money.js';

const AmountString = z
  .string()
  .refine(isValidAmountString, { message: 'amount must be a decimal string with up to 2 decimal places' })
  .refine((v) => isValidAmountString(v) && toMinorUnits(v) > 0, {
    message: 'amount must be greater than zero',
  });

export const CreateTransactionBody = z
  .object({
    type: z.enum(['CREDIT', 'DEBIT']),
    amount: AmountString,
    description: z.string().trim().max(500).optional(),
    idempotency_key: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

export type CreateTransactionBody = z.infer<typeof CreateTransactionBody>;
