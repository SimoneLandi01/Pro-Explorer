// Segnavia dei sentieri come sono dipinti sul posto. Un disegno solo per mappa, scheda e legenda.
// La sigla la scrive maps-build/sentieri.mjs (signOf): «sfondo|colore_disegno|scritta», per esempio «red|white_stripe|».
const COLORS: Record<string, string> = {
  white: '#ffffff', black: '#18181b', red: '#e0383e', blue: '#2f5fb3', green: '#2e8b3d', yellow: '#f5c518',
  orange: '#ef7d1a', brown: '#7a4a24', purple: '#7b3fa0', gray: '#8a8a90',
};
const S = 14;
const SHAPES: Record<string, (c: string) => string> = {
  bar: c => `<path d="M0 4.6h14v4.8H0z" fill="${c}"/>`,
  stripe: c => `<path d="M4.6 0h4.8v14H4.6z" fill="${c}"/>`,
  lower: c => `<path d="M0 7h14v7H0z" fill="${c}"/>`,
  dot: c => `<circle cx="7" cy="7" r="3.2" fill="${c}"/>`,
  circle: c => `<circle cx="7" cy="7" r="3.6" fill="none" stroke="${c}" stroke-width="2"/>`,
  cross: c => `<path d="M7 1.5v11M1.5 7h11" stroke="${c}" stroke-width="3"/>`,
  x: c => `<path d="M2.5 2.5l9 9M11.5 2.5l-9 9" stroke="${c}" stroke-width="2.6"/>`,
  diamond: c => `<path d="M7 1.8L12.2 7 7 12.2 1.8 7z" fill="${c}"/>`,
  triangle: c => `<path d="M7 2.2l5 9H2z" fill="${c}"/>`,
  triangle_line: c => `<path d="M7 3l4 7.4H3z" fill="none" stroke="${c}" stroke-width="1.8"/>`,
  frame: c => `<path d="M3 3h8v8H3z" fill="none" stroke="${c}" stroke-width="2"/>`,
  slash: c => `<path d="M1 13L13 1" stroke="${c}" stroke-width="3.4"/>`,
  backslash: c => `<path d="M1 1l12 12" stroke="${c}" stroke-width="3.4"/>`,
  rectangle: c => `<path d="M2.5 4.5h9v5h-9z" fill="${c}"/>`,
};
const escape = (t: string) => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

/** Il segnavia della legenda: strisce bianche e rosse, il più comune sulle nostre montagne */
export const COMMON_SIGN = 'red|white_bar|';
export const SIGN_PREFIX = 'trail:';

/** Segnavia in SVG; vuoto se la sigla non si capisce. scale: ingrandimento per lo schermo. */
export function trailSignSvg(sign: string, scale = 1): string {
  const [back, drawing = '', text = ''] = sign.split('|');
  const bg = COLORS[back];
  if (!bg) return '';
  const [, tone, shape] = /^([a-z]+)_(.+)$/.exec(drawing) ?? [];
  const label = text.slice(0, 4), dark = back !== 'white' && back !== 'yellow';
  const w = label ? Math.max(S, 5 + label.length * 5.4) : S;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${S * scale}" viewBox="0 0 ${w} ${S}">`
    + `<clipPath id="r"><rect width="${w}" height="${S}" rx="2.6"/></clipPath><g clip-path="url(#r)"><path d="M0 0h${w}v${S}H0z" fill="${bg}"/>${COLORS[tone] && SHAPES[shape] ? SHAPES[shape](COLORS[tone]) : ''}</g>`
    + (label && `<text x="${w / 2}" y="10.3" text-anchor="middle" font-family="sans-serif" font-size="8.6" font-weight="600" fill="${dark ? '#ffffff' : '#18181b'}">${escape(label)}</text>`)
    // Bordo sottile: un segnavia bianco si vede anche sulla neve e sui prati chiari
    + `<rect x=".35" y=".35" width="${w - 0.7}" height="${S - 0.7}" rx="2.3" fill="none" stroke="${back === 'white' ? '#52525b' : '#ffffff'}" stroke-width=".7"/></svg>`;
}
