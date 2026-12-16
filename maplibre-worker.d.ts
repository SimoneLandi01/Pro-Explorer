// Import Vite "?worker&url": restituisce l'indirizzo del file del worker impacchettato
declare module '*.mjs?url' {
  const url: string;
  export default url;
}
