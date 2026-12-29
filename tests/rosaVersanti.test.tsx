import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { AspectRose } from '../components/AvalancheCard';

// Difetto 160: senza versanti nel bollettino il cerchietto era tutto grigio, come se nessuno fosse critico
const critici = (aspects: string[]) => (renderToStaticMarkup(<AspectRose aspects={aspects} />).match(/#f97316/g) ?? []).length;
it('il cerchietto colora i versanti critici, tutti se il bollettino non li indica', () => {
  expect([critici(['N', 'NE']), critici([])]).toEqual([2, 8]);
});
