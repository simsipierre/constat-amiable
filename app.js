'use strict';

const KEY = 'constat-v1';
const CIRCUMSTANCES = [
  'En stationnement / à l’arrêt',
  'Quittait un stationnement / ouvrait une portière',
  'Prenait un stationnement',
  'Sortait d’un parking, d’un lieu privé, d’un chemin de terre',
  'S’engageait dans un parking, un lieu privé, un chemin de terre',
  'S’engageait sur une place à sens giratoire',
  'Roulait sur une place à sens giratoire',
  'Heurtait à l’arrière, en roulant dans le même sens et sur une même file',
  'Roulait dans le même sens et sur une file différente',
  'Changeait de file',
  'Doublait',
  'Virait à droite',
  'Virait à gauche',
  'Reculait',
  'Empiétait sur une voie réservée à la circulation en sens inverse',
  'Venait de droite (dans un carrefour)',
  'N’avait pas observé un signal de priorité ou un feu rouge'
];

// [titre, [[clé, libellé, type]]]
const VEHICLE_GROUPS = [
  ['6. Preneur d’assurance / assuré', [
    ['s_nom', 'Nom'], ['s_prenom', 'Prénom'], ['s_adresse', 'Adresse'], ['s_cp', 'Code postal'],
    ['s_pays', 'Pays'], ['s_contact', 'Téléphone ou e-mail']]],
  ['7. Véhicule à moteur', [
    ['v_marque', 'Marque, type'], ['v_immat', 'N° d’immatriculation'], ['v_pays', 'Pays d’immatriculation']]],
  ['7. Remorque (le cas échéant)', [
    ['r_immat', 'N° d’immatriculation'], ['r_pays', 'Pays d’immatriculation']]],
  ['8. Société d’assurance', [
    ['a_nom', 'Nom'], ['a_contrat', 'N° de contrat'], ['a_carte', 'N° de carte verte'],
    ['a_du', 'Attestation valable du', 'date'], ['a_au', 'au', 'date'],
    ['a_agence', 'Agence, bureau ou courtier'], ['a_adresse', 'Adresse de l’agence'],
    ['a_pays', 'Pays'], ['a_contact', 'Téléphone ou e-mail'],
    ['a_degats', 'Les dégâts matériels au véhicule sont-ils assurés par le contrat ?', 'yesno']]],
  ['9. Conducteur (voir permis de conduire)', [
    ['c_nom', 'Nom'], ['c_prenom', 'Prénom'], ['c_naissance', 'Date de naissance', 'date'],
    ['c_adresse', 'Adresse'], ['c_pays', 'Pays'], ['c_contact', 'Téléphone ou e-mail'],
    ['c_permis', 'Permis de conduire n°'], ['c_cat', 'Catégorie (A, B…)'],
    ['c_valide', 'Permis valable jusqu’au', 'date']]]
];

const STEPS = ['Accueil', 'Accident', 'Photos 3D', 'Véhicule A', 'Véhicule B', 'Circonstances', 'Croquis', 'Scène 3D', 'Compléments', 'Signatures', 'Terminer'];

const blankVehicle = () => ({ impact: null, degats: '', obs: '', circ: [], signature: '' });
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const blank = () => ({
  id: newId(), situation: 'normal', cond: {}, etat: { A: {}, B: {} }, people: {}, recits: {},
  step: 0, date: '', heure: '', pays: 'France', lieu: '', gps: null,
  blesses: '', autresVehicules: '', autresObjets: '', temoins: '',
  A: blankVehicle(), B: blankVehicle(),
  sketch: { road: 'carrefour', items: [] },
  photos: []
});

// Complète un constat enregistré par une version précédente.
function normalize(raw) {
  const b = blank();
  return { ...b, ...raw, id: raw.id || 'initial', A: { ...b.A, ...raw.A }, B: { ...b.B, ...raw.B },
    sketch: { ...b.sketch, ...raw.sketch }, etat: { ...b.etat, ...raw.etat } };
}
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    return raw ? normalize(raw) : blank();
  } catch { return blank(); }
}

let state = load();
const app = document.getElementById('app');
const savedEl = document.getElementById('saved');

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    savedEl.textContent = 'Enregistré sur cet appareil';
    savedEl.className = '';
  } catch {
    savedEl.textContent = 'Mémoire pleine : retirez des photos';
    savedEl.className = 'warn';
  }
}

// Toute modification du contenu annule les signatures déjà apposées.
function changed() {
  if (state.A.signature || state.B.signature) {
    state.A.signature = state.B.signature = '';
    save();
    toast('Le constat a été modifié : les signatures sont à refaire.');
    return;
  }
  save();
}

function toast(msg) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast', role: 'alert' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 4000);
}

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter(c => c != null && c !== false));
  return el;
}

function field(obj, key, label, type = 'text') {
  if (type === 'yesno') {
    const name = 'r' + Math.random().toString(36).slice(2);
    return h('fieldset', { class: 'yesno' }, h('legend', {}, label),
      ['non', 'oui'].map(v => h('label', {},
        h('input', { type: 'radio', name, checked: obj[key] === v, onchange: () => { obj[key] = v; changed(); } }),
        v === 'oui' ? 'Oui' : 'Non')));
  }
  const input = type === 'area' ? h('textarea', { rows: 3 }) : h('input', { type });
  input.value = obj[key] || '';
  input.addEventListener('input', () => { obj[key] = input.value; changed(); });
  return h('label', { class: 'field' + (type === 'area' ? ' wide' : '') }, h('span', {}, label), input);
}

const card = (title, ...children) => h('section', { class: 'card' }, h('h2', {}, title), h('div', { class: 'grid' }, ...children));

/* ---------- Étape 1 : accident ---------- */
function stepAccident() {
  const lieu = field(state, 'lieu', '2. Lieu précis (rue, ville, point de repère)', 'area');
  const gps = h('button', { type: 'button', class: 'btn ghost small', onclick: async () => {
    try { state.gps = await getPosition(); } catch { return toast('Position non obtenue.'); }
    const pos = `GPS ${state.gps.lat}, ${state.gps.lon}`;
    if (!state.lieu.includes('GPS ')) state.lieu = state.lieu ? `${state.lieu} (${pos})` : pos;
    lieu.querySelector('textarea').value = state.lieu;
    changed();
  } }, 'Ajouter ma position GPS');
  const now = h('button', { type: 'button', class: 'btn ghost small', onclick: () => {
    const d = new Date(), two = n => String(n).padStart(2, '0');
    state.date = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
    state.heure = `${two(d.getHours())}:${two(d.getMinutes())}`;
    changed(); render();
  } }, 'C’est maintenant');
  return [
    h('p', { class: 'notice' }, 'En cas de blessés, appelez d’abord le 112. Mettez-vous en sécurité avant de remplir le constat.'),
    card('Date et lieu',
      field(state, 'date', '1. Date de l’accident', 'date'),
      field(state, 'heure', 'Heure', 'time'),
      field(state, 'pays', 'Pays'),
      lieu, h('div', { class: 'tools wide' }, now, gps)),
    card('Conséquences et témoins',
      field(state, 'blesses', '3. Blessé(s), même léger(s) ?', 'yesno'),
      field(state, 'autresVehicules', '4. Dégâts à des véhicules autres que A et B ?', 'yesno'),
      field(state, 'autresObjets', '4. Dégâts à des objets autres que des véhicules ?', 'yesno'),
      field(state, 'temoins', '5. Témoins : noms, adresses, téléphones', 'area'))
  ];
}

/* ---------- Étapes 2-3 : véhicules ---------- */
const SVGNS = 'http://www.w3.org/2000/svg';
function carSvg(impact) {
  const arrow = impact ? (() => {
    const x = impact.x * 200, y = impact.y * 300;
    const a = Math.atan2(y - 150, x - 100) * 180 / Math.PI;
    return `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 0 L22 -13 L22 -5 L52 -5 L52 5 L22 5 L22 13 Z" fill="#d6262b"/></g>`;
  })() : '';
  return `<svg xmlns="${SVGNS}" viewBox="0 0 200 300" role="img" aria-label="Véhicule vu de dessus, avant en haut">
    <g fill="none" stroke="#333" stroke-width="2.5">
      <rect x="55" y="45" width="90" height="210" rx="30" fill="#fff"/>
      <path d="M65 110 Q100 90 135 110 L128 135 L72 135 Z M72 200 L128 200 L135 222 Q100 235 65 222 Z"/>
      <path d="M55 105 L43 112 M145 105 L157 112"/>
    </g>
    <g fill="#333"><rect x="46" y="68" width="9" height="34" rx="3"/><rect x="145" y="68" width="9" height="34" rx="3"/><rect x="46" y="198" width="9" height="34" rx="3"/><rect x="145" y="198" width="9" height="34" rx="3"/></g>
    <text x="100" y="30" text-anchor="middle" font-size="13" font-family="sans-serif" fill="#555">AVANT</text>
    ${arrow}</svg>`;
}

function impactPicker(v) {
  const box = h('div', { class: 'impact' });
  const draw = () => { box.innerHTML = carSvg(v.impact); };
  box.addEventListener('click', e => {
    const r = box.querySelector('svg').getBoundingClientRect();
    v.impact = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    draw(); changed();
  });
  draw();
  return h('div', { class: 'wide' },
    h('p', { class: 'hint' }, 'Touchez le véhicule à l’endroit du premier choc.'), box,
    h('button', { type: 'button', class: 'link', onclick: () => { v.impact = null; draw(); changed(); } }, 'Effacer la flèche'));
}

function stepVehicle(id) {
  const v = state[id];
  return [
    h('p', { class: 'banner ' + id }, `Véhicule ${id}`),
    vehicleHelpers(id),
    ...VEHICLE_GROUPS.map(([title, fields]) => card(title, ...fields.map(([k, l, t]) => field(v, k, l, t)))),
    card('10. Point de choc initial', impactPicker(v)),
    card('11 et 14. Dégâts et observations',
      field(v, 'degats', '11. Dégâts apparents', 'area'),
      field(v, 'obs', '14. Mes observations', 'area'))
  ];
}

/* ---------- Étape 4 : circonstances ---------- */
function stepCircumstances() {
  const totals = {};
  const box = (id, i) => h('input', {
    type: 'checkbox', class: id, checked: state[id].circ.includes(i), 'aria-label': `Véhicule ${id} : ${CIRCUMSTANCES[i]}`,
    onchange: e => {
      const set = new Set(state[id].circ);
      e.target.checked ? set.add(i) : set.delete(i);
      state[id].circ = [...set].sort((a, b) => a - b);
      totals[id].textContent = set.size;
      changed();
    }
  });
  totals.A = h('b', {}, String(state.A.circ.length));
  totals.B = h('b', {}, String(state.B.circ.length));
  return [card('12. Circonstances',
    h('div', { class: 'wide circ' },
      h('p', { class: 'hint' }, 'Cochez les cases utiles pour préciser le croquis.'),
      h('div', { class: 'circ-row head' }, h('span', { class: 'tag A' }, 'A'), h('span', {}), h('span', { class: 'tag B' }, 'B')),
      CIRCUMSTANCES.map((txt, i) => h('div', { class: 'circ-row' }, box('A', i), h('span', {}, `${i + 1}. ${txt}`), box('B', i))),
      h('div', { class: 'circ-row total' }, totals.A, h('span', {}, 'Nombre de cases cochées'), totals.B)))];
}

/* ---------- Étape 5 : croquis ---------- */
const SW = 800, SH = 500;

const isCar = it => it.type === 'A' || it.type === 'B';
// Position d'un véhicule avant le choc, au choc ou après.
function pose(it, phase) {
  if (!isCar(it) || phase === 'choc') return it;
  if (it[phase]) return it[phase];
  const back = phase === 'pre' ? 160 : 0, a = it.angle * Math.PI / 180;
  return { x: Math.round(it.x - back * Math.cos(a)), y: Math.round(it.y - back * Math.sin(a)), angle: it.angle };
}

function drawRoad(ctx, road) {
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, SW, SH);
  if (road === 'carte' && mapImage) ctx.drawImage(mapImage, 0, 0, SW, SH);
  if (road === 'vierge' || road === 'carte') return;
  ctx.strokeStyle = '#777'; ctx.lineWidth = 2;
  const line = (x1, y1, x2, y2, dash) => {
    ctx.setLineDash(dash ? [14, 12] : []);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.setLineDash([]);
  };
  if (road === 'droite') {
    line(0, 160, SW, 160); line(0, 340, SW, 340); line(0, 250, SW, 250, true);
  } else if (road === 'carrefour') {
    for (const y of [160, 340]) { line(0, y, 310, y); line(490, y, SW, y); }
    for (const x of [310, 490]) { line(x, 0, x, 160); line(x, 340, x, SH); }
    line(0, 250, 310, 250, true); line(490, 250, SW, 250, true);
    line(400, 0, 400, 160, true); line(400, 340, 400, SH, true);
  } else if (road === 'rondpoint') {
    const circle = (r, from, to, dash) => {
      ctx.setLineDash(dash ? [14, 12] : []);
      ctx.beginPath(); ctx.arc(400, 250, r, from, to); ctx.stroke(); ctx.setLineDash([]);
    };
    circle(65, 0, Math.PI * 2); circle(122, 0, Math.PI * 2, true);
    const a = Math.asin(55 / 180), dx = Math.cos(a) * 180;
    for (let q = 0; q < 4; q++) circle(180, q * Math.PI / 2 + a, (q + 1) * Math.PI / 2 - a);
    line(0, 195, 400 - dx, 195); line(0, 305, 400 - dx, 305);
    line(400 + dx, 195, SW, 195); line(400 + dx, 305, SW, 305);
    line(345, 0, 345, 250 - dx); line(455, 0, 455, 250 - dx);
    line(345, 250 + dx, 345, SH); line(455, 250 + dx, 455, SH);
  }
}

const measureLabel = m => m.real ? `${m.real} m (mesuré)` : `≈ ${(Math.hypot(m.x2 - m.x1, m.y2 - m.y1) * 0.05).toFixed(1).replace('.', ',')} m (croquis)`;

function drawItem(ctx, it) {
  ctx.save();
  if (it.type === 'stroke') {
    ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    it.pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.stroke();
  } else if (it.type === 'measure') {
    ctx.strokeStyle = ctx.fillStyle = '#b4136b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(it.x1, it.y1); ctx.lineTo(it.x2, it.y2); ctx.stroke();
    for (const [x, y] of [[it.x1, it.y1], [it.x2, it.y2]]) { ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); }
    ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = '#fff';
    const label = measureLabel(it), x = (it.x1 + it.x2) / 2, y = (it.y1 + it.y2) / 2 - 9;
    ctx.strokeText(label, x, y); ctx.fillText(label, x, y);
  } else if (it.type === 'text') {
    ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#111';
    ctx.fillText(it.text, it.x, it.y);
  } else {
    ctx.translate(it.x, it.y); ctx.rotate(it.angle * Math.PI / 180);
    if (it.type === 'arrow') {
      ctx.fillStyle = '#111';
      ctx.beginPath();
      [[-45, -4], [15, -4], [15, -14], [45, 0], [15, 14], [15, 4], [-45, 4]].forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.fill();
    } else {
      ctx.fillStyle = it.type === 'A' ? '#1f6fd1' : '#e0a100';
      ctx.beginPath(); ctx.roundRect(-45, -23, 90, 46, 12); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(14, -18, 12, 36);
      ctx.fillStyle = '#111'; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(it.type, -10, 1);
    }
  }
  ctx.restore();
}

function renderSketch(canvas, selected, phase = 'choc') {
  const ctx = canvas.getContext('2d');
  drawRoad(ctx, state.sketch.road);
  state.sketch.items.forEach(it => {
    if (isCar(it) && phase !== 'choc') { ctx.globalAlpha = .25; drawItem(ctx, it); ctx.globalAlpha = 1; }
    drawItem(ctx, { ...it, ...pose(it, phase) });
  });
  if (selected && selected.type !== 'stroke') {
    const p = pose(selected, phase);
    ctx.strokeStyle = '#d6262b'; ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 56, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
}

function stepSketch() {
  const canvas = h('canvas', { width: SW, height: SH, class: 'sketch', 'aria-label': 'Croquis de l’accident' });
  let mode = 'move', selected = null, drag = null, phase = 'choc';
  const paint = () => renderSketch(canvas, selected, phase);
  const editable = it => isCar(it) && phase !== 'choc' ? (it[phase] ||= { ...pose(it, phase) }) : it;
  const pos = e => {
    const r = canvas.getBoundingClientRect();
    return [Math.round((e.clientX - r.left) * SW / r.width), Math.round((e.clientY - r.top) * SH / r.height)];
  };
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = pos(e);
    if (mode === 'measure') {
      drag = { type: 'measure', x1: x, y1: y, x2: x, y2: y };
      state.sketch.items.push(drag); selected = null;
    } else if (mode === 'draw') {
      drag = { type: 'stroke', pts: [[x, y]] };
      state.sketch.items.push(drag); selected = null;
    } else {
      selected = [...state.sketch.items].reverse().find(i => i.type !== 'stroke' && Math.hypot(pose(i, phase).x - x, pose(i, phase).y - y) < 50) || null;
      drag = selected && { item: selected, dx: pose(selected, phase).x - x, dy: pose(selected, phase).y - y, moved: false };
    }
    paint();
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const [x, y] = pos(e);
    if (drag.type === 'stroke') drag.pts.push([x, y]);
    else if (drag.type === 'measure') { drag.x2 = x; drag.y2 = y; }
    else { const p = editable(drag.item); p.x = x + drag.dx; p.y = y + drag.dy; drag.moved = true; }
    paint();
  });
  const end = () => {
    if (drag?.type === 'measure') {
      if (Math.hypot(drag.x2 - drag.x1, drag.y2 - drag.y1) < 10) state.sketch.items.splice(state.sketch.items.indexOf(drag), 1);
      else {
        const real = prompt('Distance réellement mesurée, en mètres (laisser vide pour l’estimation du croquis) :');
        if (real?.trim()) drag.real = real.trim().slice(0, 8);
        changed();
      }
      paint();
    } else if (drag && (drag.type === 'stroke' || drag.moved)) changed();
    drag = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  const btn = (label, onclick, cls = '') => h('button', { type: 'button', class: 'btn ghost small ' + cls, onclick }, label);
  const add = item => { state.sketch.items.push(item); selected = item; setMode('move'); paint(); changed(); };
  const spawn = type => add({ type, x: type === 'A' ? 200 : type === 'B' ? 600 : 400, y: type === 'arrow' ? 100 : 295, angle: type === 'B' ? 180 : 0 });
  const moveBtn = btn('Déplacer', () => setMode('move'));
  const drawBtn = btn('Dessiner', () => setMode('draw'));
  const measureBtn = btn('📏 Mesurer', () => setMode('measure'));
  function setMode(m) {
    mode = m;
    moveBtn.setAttribute('aria-pressed', m === 'move');
    drawBtn.setAttribute('aria-pressed', m === 'draw');
    measureBtn.setAttribute('aria-pressed', m === 'measure');
  }
  const rotate = d => {
    if (!selected) return toast('Touchez d’abord un véhicule ou une flèche.');
    if (selected.angle === undefined) return;
    editable(selected).angle += d; paint(); changed();
  };
  const road = h('select', { 'aria-label': 'Fond de route', onchange: async e => {
    if (e.target.value === 'carte' && !state.sketch.map && !(await useMap())) { e.target.value = state.sketch.road; return; }
    state.sketch.road = e.target.value; paint(); changed();
  } },
    [['carrefour', 'Carrefour'], ['droite', 'Route droite'], ['rondpoint', 'Rond-point'], ['vierge', 'Page blanche'], ['carte', 'Carte du lieu (internet)']]
      .map(([v, l]) => h('option', { value: v, selected: state.sketch.road === v }, l)));
  const phases = h('div', { class: 'tools wide phases' }, [['pre', '1. Avant le choc'], ['choc', '2. Au moment du choc'], ['post', '3. Après le choc']]
    .map(([v, l]) => h('button', { type: 'button', class: 'btn ghost small', 'aria-pressed': v === phase, onclick: e => {
      phase = v; [...phases.children].forEach(b => b.setAttribute('aria-pressed', b === e.currentTarget)); paint();
    } }, l)));
  setMode('move'); paint();
  return [card('13. Croquis de l’accident au moment du choc',
    h('p', { class: 'hint wide' }, 'Précisez le tracé des voies, la direction des véhicules, leur position au choc, les signaux et les noms des rues.'),
    h('p', { class: 'hint wide' }, 'Placez d’abord les véhicules au moment du choc, puis déplacez-les en « Avant » et « Après » pour animer la scène 3D.'),
    phases,
    h('div', { class: 'tools wide' }, road,
      btn('+ Véhicule A', () => spawn('A')), btn('+ Véhicule B', () => spawn('B')), btn('+ Flèche', () => spawn('arrow')),
      btn('+ Texte', () => {
        const text = prompt('Texte (nom de rue, « STOP », « feu »…)');
        if (text) add({ type: 'text', text: text.slice(0, 40), x: 400, y: 60 });
      })),
    h('div', { class: 'wide' }, canvas),
    h('div', { class: 'tools wide' }, moveBtn, drawBtn, measureBtn,
      btn('↺ Pivoter', () => rotate(-15)), btn('↻ Pivoter', () => rotate(15)),
      btn('Supprimer', () => {
        if (!selected) return toast('Touchez d’abord l’élément à supprimer.');
        state.sketch.items.splice(state.sketch.items.indexOf(selected), 1); selected = null; paint(); changed();
      }),
      btn('Annuler le dernier', () => { if (state.sketch.items.pop()) { selected = null; paint(); changed(); } })))
  ];
}

/* ---------- Étape 6 : signatures ---------- */
function signaturePad(id) {
  const canvas = h('canvas', { width: 600, height: 220, class: 'sign', 'aria-label': `Signature du conducteur ${id}` });
  const ctx = canvas.getContext('2d');
  if (state[id].signature) {
    const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0); img.src = state[id].signature;
  }
  let last = null;
  const pos = e => {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) * 600 / r.width, (e.clientY - r.top) * 220 / r.height];
  };
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); last = pos(e); });
  canvas.addEventListener('pointermove', e => {
    if (!last) return;
    const p = pos(e);
    ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = '#0b2a6b';
    ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...p); ctx.stroke();
    last = p; canvas.dirty = true;
  });
  const end = () => {
    if (last && canvas.dirty) { state[id].signature = canvas.toDataURL(); canvas.dirty = false; save(); }
    last = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  return card(`15. Signature du conducteur ${id}`,
    h('div', { class: 'wide' }, canvas,
      h('button', { type: 'button', class: 'link', onclick: () => { ctx.clearRect(0, 0, 600, 220); state[id].signature = ''; save(); } }, 'Effacer')));
}

function stepSignatures() {
  return [
    h('p', { class: 'notice' }, 'Relisez tout avant de signer. La signature ne vaut pas reconnaissance de responsabilité : elle atteste les identités et les faits. Toute modification ensuite efface les deux signatures.'),
    signaturePad('A'), signaturePad('B')
  ];
}

/* ---------- Étape 7 : terminer ---------- */
function shrink(file, max = 1000) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = h('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', .7));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(); };
    img.src = url;
  });
}

function stepFinish() {
  const gallery = h('div', { class: 'photos wide' });
  const paintPhotos = () => gallery.replaceChildren(...state.photos.map((src, i) => h('figure', {},
    h('img', { src, alt: `Photo ${i + 1}` }),
    h('button', { type: 'button', class: 'link', onclick: () => { state.photos.splice(i, 1); save(); paintPhotos(); } }, 'Retirer'))));
  paintPhotos();
  const input = h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: async e => {
    for (const f of e.target.files) {
      try { state.photos.push(await shrink(f)); } catch { toast(`Image illisible : ${f.name}`); }
    }
    e.target.value = ''; save(); paintPhotos();
  } });
  return [
    scoreCard(),
    exportCard(),
    reminderCard(),
    card('Plusieurs véhicules', h('div', { class: 'wide' }, h('button', { type: 'button', class: 'btn ghost', onclick: otherVehicle }, 'Autre véhicule impliqué'))),
    card('Photos (ajoutées en annexe du PDF)', h('label', { class: 'field wide' }, h('span', {}, 'Véhicules, dégâts, plaques, lieux'), input), gallery),
    card('Créer le constat en PDF',
      h('p', { class: 'wide' }, 'Dans la fenêtre d’impression, choisissez « Enregistrer au format PDF ». Remettez un exemplaire à l’autre conducteur et envoyez le vôtre à votre assureur sous 5 jours ouvrés (règle en France).'),
      h('div', { class: 'wide' }, h('button', { type: 'button', class: 'btn', onclick: printSheet }, 'Imprimer / enregistrer en PDF')))
  ];
}

/* ---------- Document imprimable ---------- */
const frDate = d => d ? d.split('-').reverse().join('/') : '';
const yn = v => `${v === 'non' ? '☒' : '☐'} non  ${v === 'oui' ? '☒' : '☐'} oui`;
const line = (label, value) => h('div', { class: 'l' }, h('i', {}, label + ' : '), value || '');

function sheetVehicle(id) {
  const v = state[id];
  const impact = h('div', { class: 'p-impact' });
  impact.innerHTML = carSvg(v.impact);
  return h('div', { class: 'p-col ' + id },
    h('h3', {}, `Véhicule ${id}`),
    VEHICLE_GROUPS.map(([title, fields]) => [h('h4', {}, title), fields.map(([k, l, t]) =>
      line(l, t === 'date' ? frDate(v[k]) : t === 'yesno' ? yn(v[k]) : v[k]))]),
    h('h4', {}, '10. Point de choc initial'), impact,
    h('h4', {}, '11. Dégâts apparents'), h('div', { class: 'free' }, v.degats || ''),
    h('h4', {}, '14. Observations'), h('div', { class: 'free' }, v.obs || ''));
}

function buildSheet() {
  const sketch = h('canvas', { width: SW, height: SH });
  renderSketch(sketch);
  const sig = id => h('div', { class: 'p-sign ' + id }, h('h4', {}, `15. Signature conducteur ${id}`),
    state[id].signature ? h('img', { src: state[id].signature, alt: '' }) : null);
  const sheet = document.getElementById('sheet');
  sheet.replaceChildren(
    h('div', { class: 'page' },
      h('div', { class: 'p-title' }, h('h2', {}, 'Constat amiable d’accident automobile'),
        h('small', {}, 'Ne constitue pas une reconnaissance de responsabilité, mais un relevé des identités et des faits, servant à l’accélération du règlement.')),
      h('div', { class: 'p-head' },
        line('1. Date', frDate(state.date)), line('Heure', state.heure), line('Pays', state.pays),
        h('div', { class: 'span' }, line('2. Lieu', state.lieu)),
        line('3. Blessé(s), même léger(s)', yn(state.blesses)),
        line('4. Autres véhicules endommagés', yn(state.autresVehicules)),
        line('4. Autres objets endommagés', yn(state.autresObjets)),
        h('div', { class: 'span' }, line('5. Témoins', state.temoins))),
      h('div', { class: 'p-body' },
        sheetVehicle('A'),
        h('div', { class: 'p-circ' }, h('h3', {}, '12. Circonstances'),
          CIRCUMSTANCES.map((t, i) => h('div', { class: 'c' },
            h('b', {}, state.A.circ.includes(i) ? '☒' : '☐'), h('span', {}, `${i + 1}. ${t}`), h('b', {}, state.B.circ.includes(i) ? '☒' : '☐'))),
          h('div', { class: 'c' }, h('b', {}, String(state.A.circ.length)), h('span', {}, 'cases cochées'), h('b', {}, String(state.B.circ.length)))),
        sheetVehicle('B')),
      h('div', { class: 'p-foot' }, sig('A'), h('div', { class: 'p-sketch' }, h('h4', {}, '13. Croquis'), sketch), sig('B'))),
    state.photos.length ? h('div', { class: 'p-photos' }, h('h2', {}, `Annexe : photos (accident du ${frDate(state.date)})`),
      state.photos.map(src => h('img', { src, alt: '' }))) : '',
    extraSections().length ? h('div', { class: 'p-extra' }, h('h2', {}, 'Annexe : informations complémentaires (hors constat signé)'), extraNodes()) : ''
  );
}

function printSheet() { buildSheet(); window.print(); }
window.addEventListener('beforeprint', () => buildSheet());

/* ---------- Navigation ---------- */
const VIEWS = [() => stepHome(), stepAccident, () => stepPhotos3D(), () => stepVehicle('A'), () => stepVehicle('B'), stepCircumstances, stepSketch, () => stepRecon(), () => stepExtras(), stepSignatures, stepFinish];

function go(n) {
  state.step = Math.max(0, Math.min(STEPS.length - 1, n));
  save(); render(); window.scrollTo(0, 0);
}

function render() {
  const nav = document.getElementById('steps');
  nav.replaceChildren(...STEPS.map((s, i) => h('button', { type: 'button', 'aria-current': i === state.step ? 'step' : false, onclick: () => go(i) }, `${i + 1}. ${s}`)));
  app.replaceChildren(...VIEWS[state.step]());
  addDictation(app);
  nav.children[state.step].scrollIntoView({ block: 'nearest', inline: 'center' });
  document.getElementById('prev').disabled = state.step === 0;
  document.getElementById('next').disabled = state.step === STEPS.length - 1;
}

document.getElementById('prev').onclick = () => go(state.step - 1);
document.getElementById('next').onclick = () => go(state.step + 1);
document.getElementById('reset').onclick = () => {
  if (!confirm('Effacer définitivement le constat en cours sur cet appareil ?')) return;
  const old = state.id;
  writeHistory(readHistory().filter(e => e.data.id !== old));
  state = blank(); localStorage.removeItem(KEY); render();
  clearShots(old).catch(() => toast('Les photos n’ont pas pu être effacées.'));
};
