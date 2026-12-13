import { describe, expect, it } from 'vitest';
import {
  cashFloat,
  currencyFor,
  money,
  nicePrice,
  priceScale,
  toCents,
} from './money';

describe('money', () => {
  it('writes amounts the way each language does', () => {
    // A no-break space keeps the sign and the amount on one line.
    expect(money(125_000, 'es', '$')).toBe('$\u00a01.250');
    expect(money(125_000, 'en', '$')).toBe('$1,250');
    expect(money(1_850, 'es', '€')).toBe('18,50\u00a0€');
    expect(money(1_850, 'en', '€')).toBe('€18.50');
    expect(money(-4_000, 'es', '$')).toBe('-$\u00a040');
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

describe('local prices', () => {
  it('prices the sample in what things cost where the business is', () => {
    expect(priceScale('America/Argentina/Buenos_Aires')).toBe(700);
    expect(priceScale('America/Mexico_City')).toBe(17);
    expect(priceScale('America/Bogota')).toBe(2000);
    expect(priceScale('Europe/Madrid')).toBe(1);
    expect(priceScale('America/New_York')).toBe(1);
    expect(currencyFor('America/Lima')).toBe('S/');
    expect(money(4_500, 'es', 'S/')).toBe('S/\u00a045');
  });

  it('rounds to prices a shop would print', () => {
    expect(nicePrice(12_600)).toBe(12_500);
    expect(nicePrice(12_800)).toBe(13_000);
    expect(nicePrice(1_440)).toBe(1_400);
    expect(nicePrice(306)).toBe(310);
    expect(nicePrice(18)).toBe(18);
    expect(nicePrice(18.4)).toBe(18);
  });

  it('starts the drawer with a float worth about forty dollars', () => {
    expect(cashFloat('Europe/Madrid')).toBe(40_00);
    expect(cashFloat('America/Argentina/Cordoba')).toBe(28_000_00);
  });
});
