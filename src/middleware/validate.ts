import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny, infer as ZInfer } from 'zod';
import { AppError } from '../errors.js';

type Source = 'body' | 'query' | 'params';

export function validate<S extends ZodTypeAny>(
  schema: S,
  source: Source = 'body',
) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const raw = source === 'body' ? req.body : source === 'query' ? req.query : req.params;
    const result = schema.safeParse(raw);
    if (!result.success) {
      return next(result.error);
    }
    // stash parsed value without overwriting express' own request fields
    (req as unknown as Record<string, unknown>)[`parsed_${source}`] = result.data as ZInfer<S>;
    next();
  };
}

export function parsed<T>(req: Request, source: Source = 'body'): T {
  const v = (req as unknown as Record<string, unknown>)[`parsed_${source}`];
  if (v === undefined) {
    throw new AppError('INTERNAL_ERROR', `Missing parsed ${source}.`);
  }
  return v as T;
}

export function parseIdParam(raw: string, label: string): number {
  const id = Number.parseInt(raw, 10);
  if (!Number.isInteger(id) || id <= 0 || String(id) !== raw) {
    throw new AppError('VALIDATION_ERROR', `Invalid ${label}.`, { value: raw });
  }
  return id;
}
