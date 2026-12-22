import type { Money } from './models';

export const DEFAULT_CURRENCY = 'IRR';

export const SUPPORTED_CURRENCIES: readonly string[] = ['IRR', 'USD', 'EUR', 'GBP', 'AED', 'TRY'];

const ISO_4217_REGEX = /^[A-Z]{3}$/;

export function isValidCurrencyCode(code: string): boolean {
  return typeof code === 'string' && ISO_4217_REGEX.test(code.trim().toUpperCase());
}

export function normalizeCurrencyCode(code: string): string {
  const upper = code.trim().toUpperCase();
  if (!isValidCurrencyCode(upper)) {
    throw new Error(`Invalid ISO 4217 currency code: "${code}"`);
  }
  return upper;
}

export function createMoney(amount: number, currency: string = DEFAULT_CURRENCY): Money {
  if (!Number.isFinite(amount)) {
    throw new Error(`Invalid money amount: ${amount}`);
  }
  return {
    amount,
    currency: normalizeCurrencyCode(currency),
  };
}

export function isValidMoney(value: unknown): value is Money {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.amount === 'number' &&
    Number.isFinite(candidate.amount) &&
    typeof candidate.currency === 'string' &&
    isValidCurrencyCode(candidate.currency)
  );
}

/**
 * Adds two Money values ONLY when they share the exact same ISO 4217 currency.
 * Never performs silent currency conversion.
 */
export function addMoneySameCurrency(a: Money, b: Money): Money {
  const curA = normalizeCurrencyCode(a.currency);
  const curB = normalizeCurrencyCode(b.currency);
  if (curA !== curB) {
    throw new Error(
      `Currency mismatch: cannot add ${curA} and ${curB} without an explicit FX conversion service.`
    );
  }
  return { amount: a.amount + b.amount, currency: curA };
}

export interface CurrencyTotalsSummary {
  byCurrency: Record<string, number>;
  currencies: string[];
  mixedCurrencies: boolean;
  /** Non-null only when zero or one currency is present. */
  singleCurrencyTotal: Money | null;
}

/**
 * Aggregates Money items strictly grouped by ISO 4217 currency.
 * When mixed currencies exist, `singleCurrencyTotal` is `null` and `mixedCurrencies` is `true`.
 */
export function sumMoneyByCurrency(
  items: Money[],
  fallbackCurrency: string = DEFAULT_CURRENCY
): CurrencyTotalsSummary {
  const byCurrency: Record<string, number> = {};
  for (const item of items) {
    const code = normalizeCurrencyCode(item.currency);
    byCurrency[code] = (byCurrency[code] ?? 0) + item.amount;
  }
  const currencies = Object.keys(byCurrency);
  if (currencies.length === 0) {
    const code = normalizeCurrencyCode(fallbackCurrency);
    return {
      byCurrency: {},
      currencies: [],
      mixedCurrencies: false,
      singleCurrencyTotal: { amount: 0, currency: code },
    };
  }
  if (currencies.length === 1) {
    const only = currencies[0];
    return {
      byCurrency,
      currencies,
      mixedCurrencies: false,
      singleCurrencyTotal: { amount: byCurrency[only], currency: only },
    };
  }
  return {
    byCurrency,
    currencies,
    mixedCurrencies: true,
    singleCurrencyTotal: null,
  };
}

/**
 * Divides a Money amount by a positive scalar while preserving currency.
 * Returns null when denominator is zero/invalid.
 */
export function divideMoney(total: Money | null, denominator: number): Money | null {
  if (!total || !denominator || denominator <= 0 || !Number.isFinite(denominator)) {
    return null;
  }
  return {
    amount: total.amount / denominator,
    currency: normalizeCurrencyCode(total.currency),
  };
}
