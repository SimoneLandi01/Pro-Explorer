// Calcoli geografici: distanze, direzione, alba e tramonto, tempi di cammino CAI.
import { fmtDuration } from './poiText.ts';

export const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371; 
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

export const getDistanceFromPointToSegment = (p: any, v: any, w: any) => {
  const R = 6371; 
  const x = (p.lng - v.lng) * Math.cos((v.lat + p.lat) / 2 * (Math.PI / 180));
  const y = p.lat - v.lat;
  const l2 = Math.pow((w.lng - v.lng) * Math.cos((v.lat + w.lat) / 2 * (Math.PI / 180)), 2) + Math.pow(w.lat - v.lat, 2);
  if (l2 === 0) return Math.sqrt(x*x + y*y) * (Math.PI / 180) * R;
  let t = ((p.lng - v.lng) * (w.lng - v.lng) + (p.lat - v.lat) * (w.lat - v.lat)) / (l2 / (Math.cos((v.lat + w.lat) / 2 * (Math.PI / 180)) ** 2));
  const dx = w.lng - v.lng;
  const dy = w.lat - v.lat;
  let t_param = ((p.lng - v.lng) * dx + (p.lat - v.lat) * dy) / (dx*dx + dy*dy);
  t_param = Math.max(0, Math.min(1, t_param));
  const closestLng = v.lng + t_param * dx;
  const closestLat = v.lat + t_param * dy;
  const dLat = (p.lat - closestLat) * (Math.PI / 180);
  const dLng = (p.lng - closestLng) * (Math.PI / 180);
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) + Math.cos(closestLat * (Math.PI/180)) * Math.cos(p.lat * (Math.PI/180)) * Math.sin(dLng/2) * Math.sin(dLng/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

/** Distanza in pixel di un punto dello schermo da una linea già proiettata */
export const lineDistancePx = (line: { x: number; y: number }[], p: { x: number; y: number }) => {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], dx = line[i].x - a.x, dy = line[i].y - a.y, l2 = dx * dx + dy * dy;
    const f = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(p.x - a.x - dx * f, p.y - a.y - dy * f));
  }
  return best;
};

export const isPointNearPolyline = (point: any, polyline: any[], maxDistKm: number) => {
  if (polyline.length === 0) return false;
  if (Math.abs(point.lat - polyline[0][0]) > 1 && Math.abs(point.lng - polyline[0][1]) > 1) return false; 
  for (let i = 0; i < polyline.length - 1; i++) {
    const v = { lat: polyline[i][0], lng: polyline[i][1] };
    const w = { lat: polyline[i+1][0], lng: polyline[i+1][1] };
    const dist = getDistanceFromPointToSegment(point, v, w);
    if (dist <= maxDistKm) return true;
  }
  return false;
};

// --- [MODULAR FEATURE 2 & 4] SOLAR EPHEMERIS, AZIMUTH & CAI WALKING TIME CALCULATOR ---
export const computeBearing = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const lat1Rad = (lat1 * Math.PI) / 180;
  const lat2Rad = (lat2 * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2Rad);
  const x =
    Math.cos(lat1Rad) * Math.sin(lat2Rad) -
    Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLon);
  const deg = Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const cardinal = dirs[Math.round(deg / 45) % 8];
  return { deg, cardinal };
};

/** Alba, tramonto e fine del crepuscolo in minuti dalla mezzanotte (ora del telefono). Orizzonte piatto, come nelle
 *  tabelle ufficiali: in montagna il sole appare più tardi per le cime intorno, mai prima per la quota. */
const sunMinutes = (lat: number, lng: number, now: Date) => {
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - start.getTime()) / 86400000);
  const rad = Math.PI / 180;

  // Declinazione solare ed equazione del tempo (approssimazione astronomica NOAA)
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (12 - 12) / 24);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const zenithOfficial = 90.833 * rad;
  const zenithCivil = 96.0 * rad;

  const calcHourAngle = (zenithRad: number) => {
    const cosHA =
      Math.cos(zenithRad) / (Math.cos(lat * rad) * Math.cos(decl)) -
      Math.tan(lat * rad) * Math.tan(decl);
    return Math.acos(Math.max(-1, Math.min(1, cosHA))) / rad;
  };

  const haSun = calcHourAngle(zenithOfficial);
  const haCivil = calcHourAngle(zenithCivil);
  const tzOffsetMin = -now.getTimezoneOffset();

  const solarNoonMin = 720 - 4 * lng - eqTime + tzOffsetMin;
  const sunriseMin = solarNoonMin - haSun * 4;
  const sunsetMin = solarNoonMin + haSun * 4;
  const civilDuskMin = solarNoonMin + haCivil * 4;
  return { sunriseMin, sunsetMin, civilDuskMin };
};

/** Vero prima dell'alba e dopo il tramonto. */
export const isNightAt = (lat: number, lng: number, date: Date): boolean => {
  const { sunriseMin, sunsetMin } = sunMinutes(lat, lng, date);
  const m = date.getHours() * 60 + date.getMinutes();
  return m < sunriseMin || m >= sunsetMin;
};

/** Unico calcolo di alba e tramonto dell'app: schede, meteo e icone di notte. */
export const computeSolarTimes = (lat: number, lng: number, now: Date = new Date()) => {
  const { sunriseMin, sunsetMin, civilDuskMin } = sunMinutes(lat, lng, now);

  const formatMin = (m: number) => {
    const norm = ((Math.round(m) % 1440) + 1440) % 1440;
    const hh = String(Math.floor(norm / 60)).padStart(2, '0');
    const mm = String(norm % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  const nowMin = now.getHours() * 60 + now.getMinutes();
  let remainingLightLabel = 'Notte (oltre il crepuscolo)';
  let isDaylight = false;

  if (nowMin < sunriseMin) {
    const diff = Math.round(sunriseMin - nowMin);
    remainingLightLabel = `Alba tra ${fmtDuration(diff)}`;
  } else if (nowMin <= sunsetMin) {
    isDaylight = true;
    const diff = Math.round(sunsetMin - nowMin);
    remainingLightLabel = `${fmtDuration(diff)} di luce residua`;
  } else if (nowMin <= civilDuskMin) {
    const diff = Math.round(civilDuskMin - nowMin);
    remainingLightLabel = `Crepuscolo (${fmtDuration(diff)} di luce civile)`;
  }

  return {
    sunrise: formatMin(sunriseMin),
    sunset: formatMin(sunsetMin),
    civilTwilightEnd: formatMin(civilDuskMin),
    remainingLightLabel,
    isDaylight,
  };
};

export const computeCaiWalkingEstimate = (
  fromLat: number,
  fromLng: number,
  fromAlt: number,
  toLat: number,
  toLng: number,
  toAlt: number,
  pace?: { horizSpeedKmh?: number; ascentSpeedMh?: number; descentSpeedMh?: number }
) => {
  const linearDistKm = getDistance(fromLat, fromLng, toLat, toLng);
  // Fattore tortuosità sentiero alpino medio (~1.25x rispetto alla linea d'aria)
  const trailDistKm = linearDistKm * 1.25;
  const deltaH = Math.round((toAlt || 0) - (fromAlt || 0));

  // Formula CAI / Munter calibrata con profilo passo utente (default 4 km/h, +350 m/h, -500 m/h)
  const hSpeed = Math.max(1.5, pace?.horizSpeedKmh || 4.0);
  const upSpeed = Math.max(100, pace?.ascentSpeedMh || 350.0);
  const downSpeed = Math.max(150, pace?.descentSpeedMh || 500.0);
  const horizHours = trailDistKm / hSpeed;
  const vertHours = deltaH >= 0 ? deltaH / upSpeed : Math.abs(deltaH) / downSpeed;
  const totalHours = Math.max(horizHours, vertHours) + 0.5 * Math.min(horizHours, vertHours);
  const totalMinutes = Math.max(5, Math.round(totalHours * 60));
  const caiTimeFormatted = fmtDuration(totalMinutes);
  const { deg, cardinal } = computeBearing(fromLat, fromLng, toLat, toLng);

  return {
    linearDistKm,
    trailDistKm,
    deltaH,
    totalMinutes,
    caiTimeFormatted,
    bearingDeg: deg,
    bearingCardinal: cardinal,
  };
};
