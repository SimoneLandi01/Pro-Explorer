// Regole dei sentieri della mappa: quali vie formano un sentiero, che numero e che nome mostrare.
// Le usa build-sentieri.mjs; le prove sono in tests/sentieriMappa.test.ts.

const SAC = {
  hiking: 'T1', mountain_hiking: 'T2', demanding_mountain_hiking: 'T3',
  alpine_hiking: 'T4', demanding_alpine_hiking: 'T5', difficult_alpine_hiking: 'T6',
};
/** Prima i sentieri del posto, poi le lunghe vie che ci passano sopra */
const RANK = { lwn: 0, rwn: 2, nwn: 3, iwn: 4 };
/** Tratti fuori dal percorso principale: si evidenziano ma non allungano il sentiero */
const SIDE = /^(alternat|approach|connection|excursion|link)/;
const FERRATA = t => t.highway === 'via_ferrata' || Boolean(t.via_ferrata_scale);

const clean = v => String(v ?? '').replace(/\s+/g, ' ').trim();

/** Il nome senza il numero ripetuto; vuoto se dice solo «Sentiero CAI 512». */
export function trailName(name, ref) {
  let n = clean(name);
  if (!n) return '';
  if (ref && n.toLowerCase().startsWith(`${ref.toLowerCase()} `)) n = n.slice(ref.length).replace(/^[\s\-–:.]+/, '');
  const words = n.toLowerCase().split(/[\s.,:;/()\-–]+/).filter(w => w && w !== ref.toLowerCase());
  const generic = new Set(['sentiero', 'percorso', 'itinerario', 'wanderweg', 'weg', 'steig', 'cai', 'sat', 'avs', 'n', 'nr', 'num', 'numero', 'segnavia']);
  return words.every(w => generic.has(w)) ? '' : n;
}

const COLORS = new Set(['white', 'black', 'red', 'blue', 'green', 'yellow', 'orange', 'brown', 'purple', 'gray']);
/** Disegni che l'app sa fare (services/trailSign.ts); gli altri sono rari */
const SHAPES = new Set(['bar', 'stripe', 'lower', 'dot', 'circle', 'cross', 'x', 'diamond', 'triangle', 'triangle_line', 'frame', 'slash', 'backslash', 'rectangle']);
const color = v => { const n = v === 'grey' ? 'gray' : v; return COLORS.has(n) ? n : ''; };
const CLUB = /\b(CAI|SAT|AVS|C\.A\.I\.?|S\.A\.T\.?)\b|club alpino|alpinisti tridentini|alpenverein/i;

/**
 * Il segnavia dipinto sul posto, da `osmc:symbol` («red:red:white_stripe:512:black»), nella forma «sfondo|colore_disegno|scritta».
 * Il numero non si scrive: è nella scheda. Le sigle senza disegno (E7, AV2) sì.
 * Senza `osmc:symbol` un sentiero del CAI, della SAT o dell'AVS ha le strisce orizzontali bianche e rosse.
 */
export function signOf(tags) {
  const [, back = '', ...rest] = clean(tags['osmc:symbol']).split(':');
  const bg = color(back.split('_')[0]);
  const fg = rest.map(v => /^([a-z]+)_(.+)$/.exec(v)).find(m => m && color(m[1]) && SHAPES.has(m[2]));
  if (bg && fg) return `${bg}|${color(fg[1])}_${fg[2]}|`;
  const ref = clean(tags.ref);
  if (bg) {
    const text = [...rest].reverse().find(v => v && !color(v) && !v.includes('_')) || ref;
    if (text && text.length <= 4) return `${bg}||${text}`;
  }
  if (tags.cai_scale || CLUB.test(`${tags.operator || ''} ${tags.name || ''} ${tags.source || ''}`) || /^\d{3,4}[A-Z]?$/i.test(ref)) return 'red|white_bar|';
  return ref && ref.length <= 4 ? `white||${ref}` : '';
}

/** Numero e nome di una relazione o di una via; un «numero» lungo è in realtà un nome. */
function identity(t) {
  let ref = clean(t.ref);
  let name = clean(t.name);
  if (ref.length > 10) { name ||= ref; ref = ''; }
  return { ref, name: trailName(name, ref) };
}

/** Relazioni -> sentieri. Un percorso diviso in tappe con lo stesso numero (o senza) è un sentiero solo. */
export function trailsFromRelations(relations) {
  const byId = new Map(relations.map(r => [r.id, r]));
  const absorbed = new Set();
  const collect = (r, ref, seen) => {
    if (seen.has(r.id)) return [];
    seen.add(r.id);
    return r.members.flatMap(m => {
      if (m.type === 'way') return [{ way: m.ref, side: SIDE.test(m.role || '') }];
      const child = m.type === 'relation' && byId.get(m.ref);
      const own = child ? clean(child.tags.ref) : '';
      if (!child || (own && own !== ref)) return [];
      absorbed.add(child.id);
      return collect(child, ref, seen);
    });
  };
  const all = relations.map(r => ({ r, members: collect(r, clean(r.tags.ref), new Set()) }));
  return all.filter(({ r }) => !absorbed.has(r.id)).flatMap(({ r, members }) => {
    const { ref, name } = identity(r.tags);
    if (!ref && !name) return [];
    return [{ id: String(r.id), ref, name, sign: signOf(r.tags), cai: clean(r.tags.cai_scale), from: clean(r.tags.from), to: clean(r.tags.to), rank: RANK[r.tags.network] ?? 1, members }];
  });
}

/** Vie con numero o nome proprio ma senza relazione: quelle che si toccano e si chiamano uguale sono un sentiero. */
export function trailsFromWays(ways, taken) {
  const groups = new Map();
  for (const w of ways) {
    const t = w.tags || {};
    if (taken.has(w.id) || t.area === 'yes') continue;
    const path = ['path', 'bridleway', 'via_ferrata'].includes(t.highway) || (['footway', 'steps'].includes(t.highway) && t.sac_scale);
    const { ref, name } = identity(t);
    if (!path || (!ref && !name)) continue;
    const key = ref || name;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ w, ref, name });
  }
  const out = [];
  for (const list of groups.values()) {
    const at = new Map(), parent = list.map((_, i) => i);
    const root = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    list.forEach(({ w }, i) => { for (const n of w.refs) { if (at.has(n)) parent[root(i)] = root(at.get(n)); else at.set(n, i); } });
    const parts = new Map();
    list.forEach((x, i) => { const k = root(i); if (!parts.has(k)) parts.set(k, []); parts.get(k).push(x); });
    for (const part of parts.values()) {
      out.push({
        id: `w${Math.min(...part.map(x => x.w.id))}`, ref: part[0].ref, name: part.find(x => x.name)?.name || '', sign: signOf({ ...part[0].w.tags, ref: part[0].ref }),
        cai: clean(part.find(x => x.w.tags.cai_scale)?.w.tags.cai_scale), from: '', to: '', rank: 1, members: part.map(x => ({ way: x.w.id, side: false })),
      });
    }
  }
  return out;
}

/** Unisce le vie dello stesso gruppo una dopo l'altra: etichette meglio distribuite e meno pezzi. */
export function mergeLines(lines) {
  const ends = new Map();
  const put = (n, i) => { if (!ends.has(n)) ends.set(n, []); ends.get(n).push(i); };
  lines.forEach((l, i) => { put(l[0], i); put(l.at(-1), i); });
  const used = new Set(), out = [];
  const grow = line => {
    for (;;) {
      const tip = line.at(-1), near = ends.get(tip);
      const next = near.length === 2 && near.find(i => !used.has(i));
      if (next === undefined || next === false) return line;
      used.add(next);
      const l = lines[next];
      line.push(...(l[0] === tip ? l.slice(1) : l.slice(0, -1).reverse()));
    }
  };
  lines.forEach((l, i) => {
    if (used.has(i)) return;
    used.add(i);
    out.push(grow(grow([...l]).reverse()));
  });
  return out;
}

/**
 * Il sentiero come linea sola, dalla partenza all'arrivo: le vie nell'ordine della relazione, girate dove serve.
 * null se non è una linea continua (rami, pezzi mancanti): lì salita e profilo sarebbero inventati.
 */
export function trailLine(lines) {
  const used = lines.filter(l => l.length > 1);
  if (!used.length) return null;
  const chain = list => {
    const [first, second] = list;
    let out = [...first];
    if (second && first[0] !== first.at(-1) && ![second[0], second.at(-1)].includes(first.at(-1))) out.reverse();
    for (const l of list.slice(1)) {
      if (l[0] === out.at(-1)) out.push(...l.slice(1));
      else if (l.at(-1) === out.at(-1)) out.push(...l.slice(0, -1).reverse());
      else return null;
    }
    return out;
  };
  const merged = () => { const m = mergeLines(used); return m.length === 1 ? m[0] : null; };
  return chain(used) ?? merged();
}

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** Quote in metri, due caratteri l'una: le rilegge trailProfile in services/mapInspect.ts */
export const packEles = eles => eles.map(e => { const v = Math.min(4095, Math.max(0, Math.round(e))); return DIGITS[v >> 6] + DIGITS[v & 63]; }).join('');

/** Salita, discesa, quote e profilo. elevation(lat, lng) legge il rilievo; climb è climbAlong dell'app: stesso calcolo dei GPX. */
export function trailClimb(line, elevation, climb) {
  const dists = [0], eles = [elevation(line[0][1], line[0][0])];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], len = meters(a, b), n = Math.max(1, Math.ceil(len / 20)), from = dists.at(-1);
    for (let k = 1; k <= n; k++) {
      eles.push(elevation(a[1] + ((b[1] - a[1]) * k) / n, a[0] + ((b[0] - a[0]) * k) / n));
      dists.push(from + (len * k) / n / 1000);
    }
  }
  if (eles.some(e => !(e > 0))) return null; // fuori dal rilievo
  const { up, down } = climb(eles, dists), total = dists.at(-1), steps = Math.min(48, Math.max(8, Math.round(total / 0.15)));
  let j = 0;
  const profile = Array.from({ length: steps + 1 }, (_, s) => {
    const d = (total * s) / steps;
    while (j < dists.length - 2 && dists[j + 1] < d) j++;
    const span = dists[j + 1] - dists[j];
    return span > 0 ? eles[j] + ((eles[j + 1] - eles[j]) * Math.min(1, (d - dists[j]) / span)) : eles[j];
  });
  return { u: Math.round(up), d: Math.round(down), lo: Math.round(Math.min(...profile, eles.reduce((a, b) => Math.min(a, b)))), hi: Math.round(eles.reduce((a, b) => Math.max(a, b))), p: packEles(profile) };
}

const meters = (a, b) => {
  const p = Math.PI / 180, x = (b[0] - a[0]) * p * Math.cos(((a[1] + b[1]) / 2) * p), y = (b[1] - a[1]) * p;
  return Math.hypot(x, y) * 6371008.8;
};

/**
 * Elementi GeoJSON dello strato `trails`: un elemento per ogni gruppo di vie con gli stessi sentieri e la stessa difficoltà.
 * ids: «,123,456,» per evidenziare un sentiero intero; sign: il segnavia; info: elenco JSON per la scheda.
 * climbOf(linea di [lng, lat]): trailClimb, se c'è il rilievo.
 */
export function trailFeatures({ ways, relations, nodes, inBox, climbOf = null }) {
  const coords = w => w.refs.map(n => nodes.get(n)).filter(Boolean);
  const fromRelations = trailsFromRelations(relations);
  const taken = new Set(fromRelations.flatMap(t => t.members.map(m => m.way)));
  const trails = [...fromRelations, ...trailsFromWays(ways.values(), taken)]
    .filter(t => t.members.some(m => { const w = ways.get(m.way); return w && coords(w).some(inBox); }))
    .sort((a, b) => a.rank - b.rank || a.ref.localeCompare(b.ref, 'it', { numeric: true }) || a.id.localeCompare(b.id));

  const onWay = new Map();
  for (const t of trails) {
    const seen = new Set();
    let main = 0, all = 0, hard = '', ferrata = false;
    const lines = [];
    for (const m of t.members) {
      const w = ways.get(m.way);
      if (!w || seen.has(m.way) || w.tags?.area === 'yes') continue;
      seen.add(m.way);
      const c = coords(w);
      let len = 0;
      for (let i = 1; i < c.length; i++) len += meters(c[i - 1], c[i]);
      all += len;
      if (!m.side) {
        main += len;
        lines.push(w.refs.filter(n => nodes.has(n)));
        const sac = SAC[w.tags?.sac_scale] || '';
        if (sac > hard) hard = sac;
        ferrata ||= FERRATA(w.tags || {});
      }
      if (!onWay.has(m.way)) onWay.set(m.way, []);
      onWay.get(m.way).push(t);
    }
    t.meters = Math.round(main || all);
    // Il grado del sentiero è quello del tratto più difficile
    t.hard = ferrata ? 'F' : hard;
    const line = climbOf && trailLine(lines);
    t.climb = line && climbOf(line.map(n => nodes.get(n)));
  }

  const groups = new Map();
  for (const [id, list] of onWay) {
    const w = ways.get(id), tags = w.tags || {}, ferrata = FERRATA(tags);
    const sac = ferrata ? '' : SAC[tags.sac_scale] || '';
    const ids = `,${list.map(t => t.id).join(',')},`, key = `${ids}|${sac}|${ferrata}`;
    if (!groups.has(key)) groups.set(key, { ids, sac, ferrata, list, lines: [] });
    // Tagliate al bordo dell'estratto: i nodi mancanti si saltano
    const refs = w.refs.filter(n => nodes.has(n));
    if (refs.length > 1) groups.get(key).lines.push(refs);
  }

  const out = [];
  for (const { ids, sac, ferrata, list, lines } of groups.values()) {
    const info = JSON.stringify(list.map(t => ({
      i: t.id, ...(t.ref && { r: t.ref }), ...(t.name && { n: t.name }), m: t.meters, ...(t.cai && { c: t.cai }), ...(t.from && t.to && { f: t.from, t: t.to }), ...(t.sign && { s: t.sign }), ...(t.hard && { g: t.hard }), ...t.climb,
    })));
    const sign = list.find(t => t.sign)?.sign;
    const properties = { ids, info, ...(sign && { sign }), ...(sac && { sac }), ...(ferrata && { ferrata: 1 }) };
    for (const l of mergeLines(lines)) out.push({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates: l.map(n => nodes.get(n)) } });
  }
  return { features: out, trails };
}
