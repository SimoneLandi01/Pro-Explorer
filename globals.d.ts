// Costanti inserite da Vite al momento della compilazione (vite.config.ts)
declare const __WEB_VERSION__: string;
/** Menu Mappe nuovo (MapsSheet): vero dalla 1.3.0, falso solo compilando con NEVE_PROVA=0. */
declare const __NEVE_PROVA__: boolean;

declare module '*.webp' {
  const url: string;
  export default url;
}

declare module '*.json?url' {
  const url: string;
  export default url;
}
