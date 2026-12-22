// Costanti inserite da Vite al momento della compilazione (vite.config.ts)
declare const __WEB_VERSION__: string;
/** Vero solo nell'app di prova: accende la neve stimata. */
declare const __NEVE_PROVA__: boolean;

declare module '*.webp' {
  const url: string;
  export default url;
}

declare module '*.json?url' {
  const url: string;
  export default url;
}
