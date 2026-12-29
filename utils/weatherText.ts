// Codici e indici del meteo detti a parole, uguali in tutta l'app.

/** Codice WMO di Open-Meteo, un'ora di previsione. */
export const weatherDescription = (code: number): string => {
  if (code === 0) return 'Cielo sereno';
  if (code === 1) return 'Quasi sereno';
  if (code === 2) return 'Nuvolosità variabile';
  if (code === 3) return 'Cielo coperto';
  if (code <= 48) return 'Nebbia o nubi basse';
  if ([56, 57, 66, 67].includes(code)) return 'Pioggia che gela';
  if (code <= 67) return 'Pioggia';
  if (code <= 77) return 'Neve o nevischio';
  if (code <= 82) return 'Rovesci di pioggia';
  if (code <= 86) return 'Rovesci di neve';
  if (code >= 95) return 'Temporali';
  return 'Variabile';
};

/** Cielo nell'ora che comincia. Open-Meteo scrive nuvole e nebbia di quel momento, ma pioggia, neve e temporali dell'ora
 *  appena finita: quelli dell'ora che comincia stanno nel codice dell'ora dopo (difetto 176). */
export const hourSky = (code: number | null, next: number | null | undefined): number | null =>
  next == null || (code !== null && code < 51 && next < 51) ? code : next;

/** Fasce dell'Organizzazione mondiale della sanità, sull'indice arrotondato. */
export const uvLevel = (uv: number): string => {
  const n = Math.round(uv);
  return n < 3 ? 'basso' : n < 6 ? 'moderato' : n < 8 ? 'alto' : n < 11 ? 'molto alto' : 'estremo';
};

/** Fasce dell'indice europeo della qualità dell'aria (european_aqi). */
export const airLevel = (aqi: number): string =>
  aqi <= 20 ? 'buona' : aqi <= 40 ? 'discreta' : aqi <= 60 ? 'moderata' : aqi <= 80 ? 'scarsa' : aqi <= 100 ? 'molto scarsa' : 'pessima';
