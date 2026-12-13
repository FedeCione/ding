import { describe, expect, it } from 'vitest';
import { currencyFor, money, toCents } from './money';

describe('money', () => {
  it('writes amounts the way each language does', () => {
    expect(money(125_000, 'es', '$')).toBe('$ 1.250');
    expect(money(125_000, 'en', '$')).toBe('$1,250');
    expect(money(1_850, 'es', '€')).toBe('18,50 €');
    expect(money(1_850, 'en', '€')).toBe('€18.50');
    expect(money(-4_000, 'es', '$')).toBe('-$ 40');
  });

  it('reads what a person types', () => {
    expect(toCents('1.250')).toBe(125_000);
    expect(toCents('1250,50')).toBe(125_050);
    expect(toCents('1,250.50')).toBe(125_050);
    expect(toCents('18.5')).toBe(1_850);
    expect(toCents('$ 40')).toBe(4_000);
    expect(toCents('abc')).toBeNull();
    expect(toCents('')).toBeNull();
  });

  it('uses euros in Europe and dollars elsewhere', () => {
    expect(currencyFor('Europe/Madrid')).toBe('€');
    expect(currencyFor('Atlantic/Canary')).toBe('€');
    expect(currencyFor('America/Mexico_City')).toBe('$');
    expect(currencyFor('Europe/London')).toBe('£');
  });
});
