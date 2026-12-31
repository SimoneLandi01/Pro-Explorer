/** @type {import('tailwindcss').Config} */
// Tailwind compilato in build (prima era il CDN "play", che compila le classi nel browser a ogni avvio)
export default {
  content: ['./index.html', './App.tsx', './index.tsx', './usePWAInstall.ts', './services/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  future: {
    // Su touch gli stili hover restano "appiccicati" dopo il tocco: attivali solo dove esiste un vero puntatore
    hoverOnlyWhenSupported: true,
  },
  theme: {
    // Stile scelto dal proprietario (docs/regole-interazione.md, «Stile scelto»): cinque testi e tre angoli, e basta.
    // Le misure dei testi stanno in index.css, così «Grandezza dei testi» le cambia tutte insieme.
    // Una classe fuori da qui non esiste più: la trova tests/stile.test.ts.
    fontSize: {
      '2xs': 'var(--testo-1)',
      xs: ['var(--testo-2)', { lineHeight: '1.334' }],
      sm: ['var(--testo-3)', { lineHeight: '1.43' }],
      base: ['var(--testo-4)', { lineHeight: '1.47' }],
      lg: ['var(--testo-5)', { lineHeight: '1.4' }],
    },
    // 2xl schede, xl pulsanti e riquadri, full tondo; md solo caselle da spuntare e targhette
    borderRadius: { none: '0', md: '6px', xl: '12px', '2xl': '16px', full: '9999px' },
    extend: {
      // Contrasto (docs/regole-interazione.md): i grigi dei testi e i pulsanti pieni stanno in index.css,
      // così «Contrasto alto» li cambia tutti insieme. Sfondi e bordi zinc restano quelli di Tailwind.
      textColor: { zinc: { 400: 'rgb(var(--testo-400) / <alpha-value>)', 500: 'rgb(var(--testo-500) / <alpha-value>)', 600: 'rgb(var(--testo-500) / <alpha-value>)' } },
      placeholderColor: { zinc: { 500: 'rgb(var(--testo-500) / <alpha-value>)', 600: 'rgb(var(--testo-500) / <alpha-value>)' } },
      borderColor: { zinc: { 700: 'rgb(var(--bordo-700) / <alpha-value>)', 800: 'rgb(var(--bordo-800) / <alpha-value>)' } },
      backgroundColor: { orange: { 600: 'rgb(var(--arancio-600) / <alpha-value>)' }, emerald: { 600: 'rgb(var(--verde-600) / <alpha-value>)' } },
    },
  },
  plugins: [],
};
