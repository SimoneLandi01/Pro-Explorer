// Simboli disegnati per l'app e scelti dal proprietario fra nove (richiesta 73, 31/12/2026). Stesso tratto di quelli di
// lucide: si usano allo stesso modo.
import { createLucideIcon } from 'lucide-react';

/** Chi corre in salita */
export const TrailRunner = createLucideIcon('trail-runner', [
  ['circle', { cx: '14.6', cy: '3.3', r: '1.7', key: 'testa' }],
  ['path', { d: 'm12.8 7-2.6 4.8', key: 'busto' }],
  ['path', { d: 'm12.8 7 2.4 2.7 3-.8', key: 'braccio1' }],
  ['path', { d: 'M12.8 7 9 6.9 6.9 9.4', key: 'braccio2' }],
  ['path', { d: 'm10.2 11.8 3.8 1.8-.4 3.6', key: 'gamba1' }],
  ['path', { d: 'm10.2 11.8-2 3.6-3.8.4', key: 'gamba2' }],
  ['path', { d: 'm3 21.5 18-5', key: 'pendio' }],
]);

/** Chi sale con le pelli */
export const SkiTourer = createLucideIcon('ski-tourer', [
  ['circle', { cx: '12.6', cy: '3.5', r: '1.7', key: 'testa' }],
  ['path', { d: 'm11.5 7-1.9 5.2', key: 'busto' }],
  ['path', { d: 'm11.5 7 2.2 2.9 3.3.3', key: 'braccio' }],
  ['path', { d: 'm16.2 6.8 2.3 9.7', key: 'bastone' }],
  ['path', { d: 'm9.6 12.2 3.6 2 .8 3.7', key: 'gamba1' }],
  ['path', { d: 'm9.6 12.2-1.9 7.3', key: 'gamba2' }],
  ['path', { d: 'M3 21l16.5-4.7c1-.3 1.6-.8 2-1.6', key: 'sci' }],
]);

/** Due ciaspole */
export const Snowshoes = createLucideIcon('snowshoes', [
  ['path', { d: 'M6.5 20c-.5-.9-.7-2-.7-3C3.9 16.2 3 14.2 3 11.7V8.5a3.5 3.5 0 0 1 7 0v3.2c0 2.5-.9 4.5-2.8 5.3 0 1-.2 2.1-.7 3z', key: 'sinistra' }],
  ['path', { d: 'M3.1 9.8h6.8M3.5 13.3h6', key: 'traverse1' }],
  ['path', { d: 'M17.5 22c-.5-.9-.7-2-.7-3-1.9-.8-2.8-2.8-2.8-5.3v-3.2a3.5 3.5 0 0 1 7 0v3.2c0 2.5-.9 4.5-2.8 5.3 0 1-.2 2.1-.7 3z', key: 'destra' }],
  ['path', { d: 'M14.1 11.8h6.8M14.5 15.3h6', key: 'traverse2' }],
]);
