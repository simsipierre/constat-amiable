'use strict';

/* Prise de vues guidée pour la photogrammétrie.
   Les photos originales (pleine résolution) vont dans IndexedDB : localStorage est trop petit. */

const SHOOTS = [
  { id: 'preuves', dir: '0-preuves', title: 'Photos indispensables', target: 8, proof: true,
    tip: 'Cadrez de face, de près, sans reflet. Les chiffres et lettres doivent être lisibles.' },
  { id: 'scene', dir: '1-scene', title: 'Vue d’ensemble de la scène', target: 20,
    tip: 'Avant de déplacer les véhicules si c’est sans danger. Faites le tour de toute la scène à 5–10 m, un pas entre chaque photo.' },
  { id: 'vehA', dir: '2-vehicule-A', title: 'Tour du véhicule A', target: 36, ring: true,
    tip: 'À 2–3 m, véhicule entier dans l’image. Trois tours : à hauteur de taille, au-dessus de la tête, puis accroupi.' },
  { id: 'vehB', dir: '3-vehicule-B', title: 'Tour du véhicule B', target: 36, ring: true,
    tip: 'Même méthode que pour le véhicule A.' },
  { id: 'degats', dir: '4-degats', title: 'Gros plans des dégâts', target: 15,
    tip: 'À 50 cm–1 m, en tournant autour de chaque zone abîmée. Les photos doivent se recouvrir largement.' },
  { id: 'sol', dir: '5-sol-signalisation', title: 'Traces au sol, débris, signalisation', target: 10,
    tip: 'Traces de freinage, débris, marquages, panneaux, feux.' }
];
const HEIGHTS = ['à hauteur de taille', 'bras levés, au-dessus de la tête', 'accroupi'];

let dbPromise;
function db() {
  return dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open('constat-photos', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
}

async function tx(mode, action) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction('photos', mode);
    const req = action(t.objectStore('photos'));
    t.oncomplete = () => resolve(req.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

const caseRecords = async (id = state.id) => (await tx('readonly', s => s.getAll())).filter(r => (r.case || 'initial') === id);
const allShots = async () => (await caseRecords()).filter(r => SHOOTS.some(s => s.id === r.group));
async function clearShots(id = state.id) {
  for (const r of await caseRecords(id)) await tx('readwrite', s => s.delete(r.id));
}

function freeSlot(shots) {
  const used = new Set(shots.map(s => s.slot));
  let n = 0;
  while (used.has(n)) n++;
  return n;
}

function nextHint(shoot, n) {
  if (n >= shoot.target) return 'Objectif atteint. Vous pouvez ajouter des photos sur les zones difficiles.';
  if (!shoot.ring) return `Encore ${shoot.target - n} photo(s) conseillée(s).`;
  return `Prochaine : position ${n % 12 + 1} sur 12, ${HEIGHTS[Math.floor(n / 12)]}.`;
}

function ringSvg(n, used) {
  const turn = Math.min(2, Math.floor(n / 12));
  const dots = Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 + 90) * Math.PI / 180;
    const fill = used.has(turn * 12 + i) ? '#1f9d55' : turn * 12 + i === n ? '#1d4ed8' : '#d5dbe5';
    return `<circle cx="${(60 + 46 * Math.cos(a)).toFixed(1)}" cy="${(60 + 46 * Math.sin(a)).toFixed(1)}" r="8" fill="${fill}"/>`;
  }).join('');
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><rect x="45" y="30" width="30" height="60" rx="10" fill="none" stroke="#333" stroke-width="2"/>
    <text x="60" y="48" text-anchor="middle" font-size="9" font-family="sans-serif">avant</text>${dots}</svg>`;
}

function picker(shoot, fixedSlot, refresh, label, source, attrs, cls) {
  const add = async e => {
    const files = [...e.target.files];
    e.target.value = '';
    let gps = null;
    if (source === 'camera' && state.gpsPhotos) gps = await getPosition().catch(() => null);
    navigator.storage?.persist?.();
    for (const file of files) {
      try {
        const thumb = await shrink(file, 220), thumbLarge = await shrink(file, 900);
        const slot = fixedSlot ?? freeSlot((await allShots()).filter(s => s.group === shoot.id));
        const hash = await sha256(file), warn = await qualityWarning(thumbLarge);
        await tx('readwrite', s => s.add({ case: state.id, group: shoot.id, slot, blob: file, thumb, thumbLarge, name: file.name, date: file.lastModified, addedAt: Date.now(), source, gps, hash, warn }));
        if (warn) toast(`Photo ${warn} : vérifiez-la et refaites-la tant que vous êtes sur place.`);
      } catch { toast(`Photo non enregistrée (illisible ou mémoire pleine) : ${file.name}`); }
    }
    refresh();
  };
  return h('label', { class: 'btn ' + cls }, label,
    h('input', { type: 'file', accept: 'image/*', class: 'hidden-file', onchange: add, ...attrs }));
}

function shotFigure(s, label, refresh) {
  return h('figure', {}, h('img', { src: s.thumb, alt: label, loading: 'lazy' }),
    s.warn ? h('figcaption', {}, `⚠️ ${s.warn}`) : null,
    h('button', { type: 'button', class: 'link', onclick: async () => { await tx('readwrite', st => st.delete(s.id)); refresh(); } }, 'Retirer'));
}

function shootCard(shoot, shots, refresh) {
  if (shoot.proof) return proofCard(shoot, shots, refresh);
  const mine = shots.filter(s => s.group === shoot.id);
  const ring = shoot.ring && h('div', { class: 'ring' });
  const next = freeSlot(mine);
  if (ring) ring.innerHTML = ringSvg(next, new Set(mine.map(s => s.slot)));
  return card(`${shoot.title} (${mine.length} / ${shoot.target})`,
    h('div', { class: 'wide' },
      h('p', { class: 'hint' }, shoot.tip),
      h('progress', { max: shoot.target, value: Math.min(mine.length, shoot.target), 'aria-label': shoot.title }),
      ring,
      h('p', {}, h('b', {}, nextHint(shoot, shoot.ring ? next : mine.length))),
      h('div', { class: 'tools' },
        picker(shoot, null, refresh, 'Prendre une photo', 'camera', { capture: 'environment' }, 'small'),
        picker(shoot, null, refresh, 'Importer', 'import', { multiple: true }, 'ghost small'))),
    mine.some(s => s.warn) ? h('p', { class: 'notice wide' }, `${mine.filter(s => s.warn).length} photo(s) à vérifier (floues ou sombres).`) : null,
    mine.length ? h('details', { class: 'wide' }, h('summary', {}, 'Voir les photos'),
      h('div', { class: 'photos' }, mine.map((s, i) => shotFigure(s, `${shoot.title} ${i + 1}`, refresh)))) : null);
}

/* ---------- ZIP sans compression (les JPEG sont déjà compressés) ---------- */
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function makeZip(files) {
  const parts = [], central = [];
  let offset = 0, centralSize = 0;
  const record = (size, values) => {
    const view = new DataView(new ArrayBuffer(size));
    let p = 0;
    for (const [bytes, v] of values) { bytes === 2 ? view.setUint16(p, v, true) : view.setUint32(p, v, true); p += bytes; }
    return new Uint8Array(view.buffer);
  };
  const now = new Date();
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1;
  const date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
  for (const { path, blob } of files) {
    const name = new TextEncoder().encode(path);
    const crc = crc32(new Uint8Array(await blob.arrayBuffer()));
    const common = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, date], [4, crc], [4, blob.size], [4, blob.size], [2, name.length], [2, 0]];
    const local = record(30, [[4, 0x04034b50], ...common]);
    parts.push(local, name, blob);
    const entry = record(46, [[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]);
    central.push(entry, name);
    offset += local.length + name.length + blob.size;
    centralSize += entry.length + name.length;
  }
  const end = record(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, centralSize], [4, offset], [2, 0]]);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}

function stepPhotos3D() {
  const list = h('div', {});
  const total = h('p', {}, '');
  const refresh = async () => {
    try {
      const shots = await allShots();
      const open = [...list.querySelectorAll('details')].filter(d => d.open).map(d => d.closest('.card').dataset.shoot);
      list.replaceChildren(...SHOOTS.map(s => {
        const el = shootCard(s, shots, refresh);
        el.dataset.shoot = s.id;
        if (open.includes(s.id) && el.querySelector('details')) el.querySelector('details').open = true;
        return el;
      }));
      const mo = shots.reduce((sum, s) => sum + s.blob.size, 0) / 1e6;
      total.textContent = `${shots.length} photo(s) enregistrée(s), ${mo.toFixed(0)} Mo.`;
    } catch {
      list.replaceChildren(h('p', { class: 'notice' }, 'Ce navigateur ne permet pas d’enregistrer les photos (navigation privée ?).'));
    }
  };
  refresh();
  const repere = h('textarea', { rows: 2, placeholder: 'Ex. : 4,20 m entre la roue avant gauche de A et le panneau STOP' });
  repere.value = state.repere || '';
  repere.addEventListener('input', () => { state.repere = repere.value; save(); });
  return [
    h('div', { class: 'notice' }, h('b', {}, 'Votre sécurité d’abord. '),
      'Pour un bon modèle 3D : photos nettes, sans zoom ni flash, chaque photo recouvrant la précédente d’au moins 70 %, plaques et dégâts visibles.'),
    list,
    card('Échelle', h('label', { class: 'field wide' }, h('span', {}, 'Une ou deux distances mesurées sur place'), repere)),
    card('Traçabilité',
      h('label', { class: 'check wide' }, h('input', { type: 'checkbox', checked: !!state.gpsPhotos, onchange: e => { state.gpsPhotos = e.target.checked; save(); } }),
        'Enregistrer la position GPS avec les photos prises'),
      h('div', { class: 'wide' }, total,
        h('p', { class: 'hint' }, 'L’export se fait à la dernière étape. Pour un vrai modèle 3D : décompressez le ZIP puis lancez l’outil fourni sur un Mac, un dossier à la fois.')))
  ];
}
