// Caselle numeriche (peso e zaino): scrivendo «72» la prima cifra diventava 35.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseNumber, settleNumber } from '../components/NumberField';

describe('caselle numeriche', () => {
  it('virgola e punto valgono uguale, il vuoto non è un numero', () => {
    expect([parseNumber('72,5'), parseNumber('72.5'), parseNumber(''), parseNumber(',')]).toEqual([72.5, 72.5, null, null]);
  });
  it('uscendo: vuota tiene il valore di prima, fuori limite prende il limite', () => {
    expect(settleNumber('', 80, 35, 160)).toBe(80);
    expect(settleNumber('7', 80, 35, 160)).toBe(35);
    expect(settleNumber('500', 80, 35, 160)).toBe(160);
    expect(settleNumber('72,54', 80, 35, 160)).toBe(72.5);
  });
  it('nessuna casella «number» corretta a ogni cifra nelle Impostazioni', () => {
    expect(readFileSync('components/SettingsPage.tsx', 'utf8')).not.toMatch(/type="number"/);
  });
});
