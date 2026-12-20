/** @type {import('tailwindcss').Config} */
// Tailwind compilato in build (prima era il CDN "play", che compila le classi nel browser a ogni avvio)
export default {
  content: ['./index.html', './App.tsx', './index.tsx', './usePWAInstall.ts', './services/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  future: {
    // Su touch gli stili hover restano "appiccicati" dopo il tocco: attivali solo dove esiste un vero puntatore
    hoverOnlyWhenSupported: true,
  },
  theme: { extend: {} },
  plugins: [],
};
