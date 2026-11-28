export interface CurrencyMeta {
  code: string;
  symbol: string;
  name: string;
  /** Approximate units per 1 USD (used for automatic cross-partner display conversion). */
  ratePerUsd: number;
  decimals: number;
}

export const SUPPORTED_CURRENCIES: readonly CurrencyMeta[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', ratePerUsd: 1, decimals: 2 },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', ratePerUsd: 4.45, decimals: 2 },
  { code: 'EGP', symbol: 'E£', name: 'Egyptian Pound', ratePerUsd: 49.2, decimals: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', ratePerUsd: 0.92, decimals: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', ratePerUsd: 0.79, decimals: 2 },
  { code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal', ratePerUsd: 3.75, decimals: 2 },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham', ratePerUsd: 3.67, decimals: 2 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', ratePerUsd: 1.34, decimals: 2 },
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', ratePerUsd: 15850, decimals: 0 },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', ratePerUsd: 1.39, decimals: 2 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', ratePerUsd: 1.53, decimals: 2 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', ratePerUsd: 154, decimals: 0 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', ratePerUsd: 84.4, decimals: 2 },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira', ratePerUsd: 34.5, decimals: 2 },
  { code: 'QAR', symbol: 'QAR', name: 'Qatari Riyal', ratePerUsd: 3.64, decimals: 2 },
  { code: 'KWD', symbol: 'KD', name: 'Kuwaiti Dinar', ratePerUsd: 0.31, decimals: 2 },
] as const;

export const DEFAULT_CURRENCY_CODE = 'USD';

export function normalizeCurrencyCode(raw?: string | null): string {
  const cleaned = String(raw || '').trim().toUpperCase();
  const matched = SUPPORTED_CURRENCIES.find((c) => c.code === cleaned);
  return matched ? matched.code : DEFAULT_CURRENCY_CODE;
}

export function getCurrencyMeta(code?: string | null): CurrencyMeta {
  const norm = normalizeCurrencyCode(code);
  return SUPPORTED_CURRENCIES.find((c) => c.code === norm) ?? SUPPORTED_CURRENCIES[0];
}

export function convertCurrencyAmount(
  amount: number,
  fromCurrency?: string | null,
  toCurrency?: string | null
): number {
  if (!Number.isFinite(amount)) return 0;
  const from = getCurrencyMeta(fromCurrency);
  const to = getCurrencyMeta(toCurrency);
  if (from.code === to.code) {
    return Math.round(amount * Math.pow(10, to.decimals)) / Math.pow(10, to.decimals);
  }
  const usdValue = amount / from.ratePerUsd;
  const converted = usdValue * to.ratePerUsd;
  const factor = Math.pow(10, to.decimals);
  return Math.round(converted * factor) / factor;
}

export function formatSingleCurrency(amount: number, currencyCode?: string | null): string {
  const meta = getCurrencyMeta(currencyCode);
  const safe = Number.isFinite(amount) ? amount : 0;
  const formattedNumber = safe.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  const needsSpace = meta.symbol.length > 1 || /[A-Za-z]/.test(meta.symbol);
  return needsSpace ? `${meta.symbol} ${formattedNumber}` : `${meta.symbol}${formattedNumber}`;
}

/**
 * Formats an amount in the viewer's own preferred currency.
 * When the original item was recorded in a different currency (e.g. partner's country currency),
 * automatically converts to the viewer's currency and appends the original amount in parentheses:
 *   e.g. "E£ 1,105.62 (RM 100.00)"
 */
export function formatAmountForViewer(
  amount: number,
  originalCurrency: string | null | undefined,
  viewerCurrency: string | null | undefined
): string {
  const origCode = normalizeCurrencyCode(originalCurrency);
  const viewCode = normalizeCurrencyCode(viewerCurrency);
  if (origCode === viewCode) {
    return formatSingleCurrency(amount, viewCode);
  }
  const converted = convertCurrencyAmount(amount, origCode, viewCode);
  return `${formatSingleCurrency(converted, viewCode)} (${formatSingleCurrency(amount, origCode)})`;
}
