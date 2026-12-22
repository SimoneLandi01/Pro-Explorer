import { describe, expect, it } from 'vitest';
import { isWebcamList, photoAge } from '../services/webcams.ts';

const cam = { id: 'a', nome: 'Pordoi', la: 46.48, lo: 11.82, credito: 'x', img: 'https://esempio.it/a.jpg' };
const list = (w: any) => ({ versione: 1, creato: '2026-12-22T12:00:00+00:00', webcam: [w] });

describe('webcam', () => {
  it('accetta solo elenchi completi e indirizzi https', () => {
    expect(isWebcamList(list(cam))).toBe(true);
    expect(isWebcamList(list({ ...cam, img: 'http://esempio.it/a.jpg' }))).toBe(false);
    expect(isWebcamList(list({ ...cam, img: undefined, pagina: 'javascript:alert(1)' }))).toBe(false);
    expect(isWebcamList(list({ ...cam, img: undefined }))).toBe(false);
    expect(isWebcamList(list({ ...cam, la: null }))).toBe(false);
    expect(isWebcamList({ versione: 1, webcam: 'no' })).toBe(false);
  });
  it('dice quanto è vecchia la foto', () => {
    const now = new Date(2026, 11, 22, 14, 0).getTime();
    expect(photoAge(cam, now - 12 * 60e3, now)).toEqual({ text: 'Foto delle 13:48, 12 minuti fa', old: false });
    expect(photoAge(cam, now - 5 * 3600e3, now)).toEqual({ text: 'Foto delle 09:00, 5 ore fa', old: true });
    expect(photoAge(cam, now - 20 * 3600e3, now).text).toBe('Foto del 21/12 alle 18:00, 20 ore fa');
    expect(photoAge(cam, null, now).old).toBe(true);
    expect(photoAge({ ...cam, ora_in_foto: true }, now, now).text).toContain('scritta nella foto');
  });
});
