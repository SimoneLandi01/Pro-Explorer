/** Nomi dei tipi di punto della mappa Montagna (campo kind del livello pois). */
export const MAP_POI_LABELS: Record<string, string> = {
  // Fino alla mappa del 24/12/2026 c'era solo `water`, fontane qualsiasi e acqua potabile insieme: chi l'ha ancora sul telefono vede quel nome (difetto 150)
  drinking: 'Acqua potabile', fountain: 'Fontana (acqua non garantita)', water: 'Fontana o acqua potabile', spring: 'Sorgente', camp: 'Campeggio', viewpoint: 'Punto panoramico',
  lift: 'Stazione impianto', cave: 'Grotta', bus: 'Fermata bus', picnic: 'Area picnic',
  guidepost: 'Cartello sentieri', climbing: 'Falesia', takeoff: 'Decollo parapendio',
  parking: 'Parcheggio', food: 'Ristoro', shelter: 'Riparo', info: 'Punto informazioni',
  restaurant: 'Ristorante', cafe: 'Caffè', bar: 'Bar', hotel: 'Albergo', bench: 'Panchina', toilets: 'Bagno pubblico',
  church: 'Chiesa o cappella', cross: 'Croce o capitello', tower: 'Antenna', sos: 'Telefono di emergenza', board: 'Bacheca', lake: 'Lago',
};
