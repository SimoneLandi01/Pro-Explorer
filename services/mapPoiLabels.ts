/** Nomi dei tipi di punto della mappa Montagna (campo kind del livello pois). */
export const MAP_POI_LABELS: Record<string, string> = {
  // La mappa mette insieme fontane qualsiasi e acqua potabile: non si può promettere che si beva (difetto 150)
  water: 'Fontana o acqua potabile', spring: 'Sorgente', camp: 'Campeggio', viewpoint: 'Punto panoramico',
  lift: 'Stazione impianto', cave: 'Grotta', bus: 'Fermata bus', picnic: 'Area picnic',
  guidepost: 'Cartello sentieri', climbing: 'Falesia', takeoff: 'Decollo parapendio',
  parking: 'Parcheggio', food: 'Ristoro', shelter: 'Riparo', info: 'Punto informazioni',
  restaurant: 'Ristorante', cafe: 'Caffè', bar: 'Bar', hotel: 'Albergo', bench: 'Panchina', toilets: 'Bagni',
  church: 'Chiesa o cappella', cross: 'Croce o capitello', tower: 'Antenna', sos: 'Telefono di emergenza', board: 'Bacheca', lake: 'Lago',
};
