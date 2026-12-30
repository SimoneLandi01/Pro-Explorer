// Orari, telefono, email e sito di un punto, scritti allo stesso modo in tutte le schede.
import type { InspectFact } from '../services/mapInspect.ts';

/** Orari OSM (opening_hours) in italiano: «Jun 01-Sep 30 08:30-17:30» → «giu 01-set 30 08:30-17:30».
 *  Le frasi tra virgolette le ha scritte una persona: restano nella loro lingua. */
export function italianHours(h: string) {
  const words: Record<string, string> = {
    Jan: 'gen', Feb: 'feb', Mar: 'mar', Apr: 'apr', May: 'mag', Jun: 'giu', Jul: 'lug', Aug: 'ago', Sep: 'set', Oct: 'ott', Nov: 'nov', Dec: 'dic',
    Mo: 'lun', Tu: 'mar', We: 'mer', Th: 'gio', Fr: 'ven', Sa: 'sab', Su: 'dom', PH: 'festivi', off: 'chiuso', closed: 'chiuso', open: 'aperto',
  };
  const short = (t: string) => t.replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Mo|Tu|We|Th|Fr|Sa|Su|PH|off|closed|open)\b/g, w => words[w]).replace(/;\s*/g, ' · ').replace('24/7', 'sempre aperto');
  return h.split('"').map((t, i) => (i % 2 ? t : short(t))).join('');
}

/** Numero da comporre. «(0)» si fa solo dall'Italia: con un altro prefisso va tolto. */
const dial = (n: string) => `tel:${(/^\s*\+(?!39)/.test(n) ? n.replace('(0)', '') : n).replace(/[^\d+]/g, '')}`;

/** Una riga per dato, solo se c'è. In OpenStreetMap più numeri stanno nello stesso campo, separati da «;»: qui i primi due. */
export function contactFacts(p: { hours?: string; phone?: string; email?: string; website?: string }): InspectFact[] {
  const out: InspectFact[] = [], split = (v = '') => [...new Set(v.split(';').map(x => x.trim()).filter(Boolean))];
  if (p.hours) out.push({ label: 'Orari', value: italianHours(p.hours) });
  // Più di 15 cifre non sono un numero: sono due, separati da un trattino o da una barra
  const phones = split(p.phone).flatMap(n => (n.replace(/\D/g, '').length > 15 ? n.split(/\s*[-/,]\s*/).filter(Boolean) : n));
  phones.slice(0, 2).forEach((n, i) => out.push({ label: i ? 'Altro telefono' : 'Telefono', value: n, href: dial(n) }));
  const [email] = split(p.email);
  if (email?.includes('@')) out.push({ label: 'Email', value: email, href: `mailto:${email}` });
  if (p.website) out.push({ label: 'Sito', value: p.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), href: /^https?:/.test(p.website) ? p.website : `https://${p.website}` });
  return out;
}
