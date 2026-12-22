import { describe, expect, it } from 'vitest';
import { parseWebcamList, photoAge } from '../services/webcams.ts';

const cam = { id: 'a', nome: 'Pordoi', la: 46.48, lo: 11.82, credito: 'x', img: 'https://esempio.it/a.jpg' };
const list = (w: any) => ({ versione: 1, creato: '2026-12-22T12:00:00+00:00', webcam: [w] });

describe('webcam', () => {
  it('scarta le voci non valide e tiene le altre', () => {
    const bad = [{ ...cam, img: 'http://esempio.it/a.jpg' }, { ...cam, img: undefined, pagina: 'javascript:alert(1)' }, { ...cam, img: undefined }, { ...cam, la: null }, null];
    for (const w of bad) expect(parseWebcamList(list(w))).toBeNull();
    expect(parseWebcamList({ ...list(cam), webcam: [...bad, cam] })?.webcam).toEqual([cam]);
    expect(parseWebcamList({ versione: 1, webcam: 'no' })).toBeNull();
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
