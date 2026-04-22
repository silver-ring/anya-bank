export const MINOR_UNIT_SCALE = 100;

const DECIMAL_RE = /^(0|[1-9]\d*)(\.\d{1,2})?$/;

export function isValidAmountString(raw: string): boolean {
  return DECIMAL_RE.test(raw);
}

export function toMinorUnits(raw: string): number {
  if (!isValidAmountString(raw)) {
    throw new Error(`invalid amount: ${raw}`);
  }
  const [whole, frac = ''] = raw.split('.');
  const fracPadded = (frac + '00').slice(0, 2);
  const minor = Number(whole) * MINOR_UNIT_SCALE + Number(fracPadded);
  if (!Number.isSafeInteger(minor)) {
    throw new Error(`amount out of safe range: ${raw}`);
  }
  return minor;
}

export function fromMinorUnits(minor: number): string {
  if (!Number.isInteger(minor) || minor < 0) {
    throw new Error(`invalid minor amount: ${minor}`);
  }
  const whole = Math.floor(minor / MINOR_UNIT_SCALE);
  const frac = minor % MINOR_UNIT_SCALE;
  return `${whole}.${frac.toString().padStart(2, '0')}`;
}

export const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP'] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export function isSupportedCurrency(v: string): v is SupportedCurrency {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(v);
}
