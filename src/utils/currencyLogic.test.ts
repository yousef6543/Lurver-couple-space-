import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  convertCurrencyAmount,
  formatAmountForViewer,
  formatSingleCurrency,
  normalizeCurrencyCode,
} from './currencyLogic.ts';

describe('Multi-currency conversion and viewer formatting', () => {
  it('normalizes known currency codes and defaults unknown codes safely to USD', () => {
    assert.equal(normalizeCurrencyCode('myr'), 'MYR');
    assert.equal(normalizeCurrencyCode(' EGP '), 'EGP');
    assert.equal(normalizeCurrencyCode('UNKNOWN'), 'USD');
    assert.equal(normalizeCurrencyCode(undefined), 'USD');
  });

  it('keeps identical currencies unchanged with clean symbol formatting', () => {
    assert.equal(convertCurrencyAmount(100, 'MYR', 'MYR'), 100);
    assert.equal(formatSingleCurrency(100, 'MYR'), 'RM 100.00');
    assert.equal(formatAmountForViewer(100, 'MYR', 'MYR'), 'RM 100.00');
    assert.equal(formatAmountForViewer(45.5, 'USD', 'USD'), '$45.50');
  });

  it('converts partner currency to viewer currency and shows original currency in parentheses', () => {
    // RM 100 viewed by someone in Egypt (EGP)
    const formattedInEgp = formatAmountForViewer(100, 'MYR', 'EGP');
    assert.ok(formattedInEgp.startsWith('E£ '));
    assert.ok(formattedInEgp.endsWith('(RM 100.00)'));

    // E£ 1000 viewed by someone in Malaysia (MYR)
    const formattedInMyr = formatAmountForViewer(1000, 'EGP', 'MYR');
    assert.ok(formattedInMyr.startsWith('RM '));
    assert.ok(formattedInMyr.endsWith('(E£ 1,000.00)'));

    // Round-trip conversion stays within 1% rounding tolerance
    const toEgp = convertCurrencyAmount(100, 'MYR', 'EGP');
    const backToMyr = convertCurrencyAmount(toEgp, 'EGP', 'MYR');
    assert.ok(Math.abs(backToMyr - 100) < 0.1);
  });
});
