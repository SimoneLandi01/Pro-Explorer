// Costanti inserite da Vite al momento della compilazione (vite.config.ts)
declare const __WEB_VERSION__: string;

declare module '*.webp' {
  const url: string;
  export default url;
}

declare module '*.json?url' {
  const url: string;
  export default url;
}
