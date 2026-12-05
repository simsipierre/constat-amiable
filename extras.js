'use strict';

/* ---------- Accueil et urgence ---------- */
function stepHome() {
  const big = (title, text, onclick) => h('button', { type: 'button', class: 'big', onclick }, h('b', {}, title), h('span', {}, text));
  return [
    h('p', { class: 'notice' }, h('b', {}, 'Version d’essai. '), 'Application non officielle. ', h('a', { href: 'confidentialite.html' }, 'Confidentialité et limites')),
    h('section', { class: 'card urgent' },
      h('h2', {}, 'D’abord, la sécurité'),
      h('ol', {},
        h('li', {}, 'Allumez les feux de détresse et mettez le gilet réfléchissant.'),
        h('li', {}, 'Mettez les passagers à l’abri, placez le triangle si c’est sans danger.'),
        h('li', {}, 'En cas de blessé, appelez les secours et ne le déplacez pas sans nécessité.')),
      h('div', { class: 'tools' },
        h('a', { class: 'btn danger', href: 'tel:112' }, 'Appeler le 112'),
        h('a', { class: 'btn ghost', href: 'tel:15' }, 'SAMU 15'),
        h('a', { class: 'btn ghost', href: 'tel:17' }, 'Police 17'),
        h('a', { class: 'btn ghost', href: 'sms:114' }, 'SMS 114 (sourds)'))),
    big('J’ai un accident', 'Remplir le constat pas à pas', () => go(1)),
    big('Prendre les photos', 'À faire avant de déplacer les véhicules, si c’est sans danger', () => go(2)),
    h('button', { type: 'button', class: 'big alt', onclick: () => go(8) }, h('b', {}, 'Cas particulier'), h('span', {}, 'Délit de fuite, refus de signer, accident seul, piéton…')),
    h('details', { class: 'card' }, h('summary', {}, h('b', {}, 'Mon profil : à préparer à l’avance')),
      h('p', { class: 'hint' }, 'Saisissez une fois vos informations. Elles restent sur cet appareil.'),
      VEHICLE_GROUPS.map(([title, fields]) => [h('h3', {}, title), h('div', { class: 'grid' }, fields.map(([k, l, t]) => profileField(k, l, t)))])),
    historyCard(),
    lockCard(),
    h('p', { class: 'hint' }, 'En France, la déclaration à l’assureur doit en général être faite sous 5 jours ouvrés.')
  ];
}

/* ---------- Profil et échange de fiches ---------- */
const PROFILE_KEY = 'constat-profil';
const VEHICLE_KEYS = VEHICLE_GROUPS.flatMap(([, fields]) => fields.map(f => f[0]));
function readProfile() { try { return JSON.parse(localStorage.getItem(PROFILE_KEY)) || {}; } catch { return {}; } }

function profileField(key, label, type = 'text') {
  const profile = readProfile();
  const input = type === 'yesno'
    ? h('select', {}, [['', '—'], ['non', 'Non'], ['oui', 'Oui']].map(([v, l]) => h('option', { value: v }, l)))
    : h('input', { type });
  input.value = profile[key] || '';
  input.addEventListener('input', () => {
    const p = readProfile(); p[key] = input.value;
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  });
  return h('label', { class: 'field' }, h('span', {}, label), input);
}

// N'accepte que les champs connus, sous forme de texte court.
function fillVehicle(id, source) {
  let n = 0;
  for (const k of VEHICLE_KEYS) {
    if (typeof source[k] === 'string' && source[k]) { state[id][k] = source[k].slice(0, 200); n++; }
  }
  if (n) { changed(); render(); }
  toast(n ? `${n} champs remplis. Vérifiez-les.` : 'Aucune information à reprendre.');
}

const encodeCard = obj => 'CONSTAT1:' + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(obj))));
const decodeCard = text => {
  const body = text.trim().match(/CONSTAT1:([A-Za-z0-9+/=]+)/)[1];
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body), c => c.charCodeAt(0))));
};

function vehicleHelpers(id) {
  const share = async () => {
    const data = Object.fromEntries(VEHICLE_KEYS.filter(k => state[id][k]).map(k => [k, state[id][k]]));
    if (!Object.keys(data).length) return toast('Remplissez d’abord cette fiche.');
    const text = encodeCard(data);
    try {
      if (navigator.share) await navigator.share({ title: 'Fiche constat', text });
      else { await navigator.clipboard.writeText(text); toast('Fiche copiée : collez-la dans un message.'); }
    } catch (e) { if (e.name !== 'AbortError') prompt('Copiez ce code :', text); }
  };
  const receive = () => {
    const text = prompt('Collez ici le code de la fiche reçue :');
    if (!text) return;
    try { fillVehicle(id, decodeCard(text)); } catch { toast('Code non reconnu.'); }
  };
  const b = (label, fn) => h('button', { type: 'button', class: 'btn ghost small', onclick: fn }, label);
  return h('div', { class: 'tools helpers' },
    b('Remplir avec mon profil', () => fillVehicle(id, readProfile())),
    b('Recevoir la fiche de ce conducteur', receive),
    b('Partager cette fiche', share));
}

/* ---------- Dictée vocale ---------- */
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
function addDictation(root) {
  if (!Speech) return;
  root.querySelectorAll('textarea').forEach(area => {
    const btn = h('button', { type: 'button', class: 'link' }, '🎤 Dicter');
    btn.addEventListener('click', e => {
      e.preventDefault();
      const rec = new Speech();
      rec.lang = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES', de: 'de-DE' }[lang];
      rec.onresult = ev => { area.value = `${area.value} ${ev.results[0][0].transcript}`.trim(); area.dispatchEvent(new Event('input')); };
      rec.onerror = () => toast('Dictée indisponible (micro refusé ou pas de réseau).');
      rec.onend = () => { btn.textContent = '🎤 Dicter'; };
      btn.textContent = '● Parlez…';
      try { rec.start(); } catch { rec.onend(); }
    });
    area.after(btn);
  });
}

/* ---------- Position et fond de carte ---------- */
function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('indisponible'));
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) }),
      reject, { enableHighAccuracy: true, timeout: 10000 });
  });
}

let mapImage = null;
function loadMap() {
  if (!state.sketch.map) { mapImage = null; return Promise.resolve(); }
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => { mapImage = img; resolve(); };
    img.onerror = () => resolve();
    img.src = state.sketch.map;
  });
}

// Compose un fond de 40 m × 25 m à partir des tuiles OpenStreetMap.
async function fetchMap(lat, lon) {
  const z = 19, n = 256 * 2 ** z, rad = lat * Math.PI / 180;
  const mpp = 156543.03392 * Math.cos(rad) / 2 ** z;
  const cx = (lon + 180) / 360 * n, cy = (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2 * n;
  const k = mpp / 0.05, left = cx - 400 / k, top = cy - 250 / k;
  const canvas = h('canvas', { width: SW, height: SH }), ctx = canvas.getContext('2d'), jobs = [];
  for (let tx = Math.floor(left / 256); tx <= Math.floor((cx + 400 / k) / 256); tx++) {
    for (let ty = Math.floor(top / 256); ty <= Math.floor((cy + 250 / k) / 256); ty++) {
      jobs.push(new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.referrerPolicy = 'strict-origin-when-cross-origin';
        img.onload = () => { ctx.drawImage(img, (tx * 256 - left) * k, (ty * 256 - top) * k, 256 * k + 1, 256 * k + 1); resolve(); };
        img.onerror = reject;
        img.src = `https://tile.openstreetmap.org/${z}/${tx}/${ty}.png`;
      }));
    }
  }
  await Promise.all(jobs);
  ctx.fillStyle = '#fff'; ctx.fillRect(SW - 250, SH - 20, 250, 20);
  ctx.fillStyle = '#222'; ctx.font = '13px sans-serif'; ctx.textAlign = 'right';
  ctx.fillText('© les contributeurs d’OpenStreetMap', SW - 6, SH - 5);
  return canvas.toDataURL('image/jpeg', 0.85);
}

async function useMap() {
  if (!confirm('Pour afficher la carte, la position de l’accident sera envoyée à openstreetmap.org. Continuer ?')) return false;
  try {
    state.gps ||= await getPosition();
    state.sketch.map = await fetchMap(state.gps.lat, state.gps.lon);
  } catch { toast('Carte indisponible (position ou réseau).'); return false; }
  await loadMap();
  state.sketch.road = 'carte';
  changed();
  return true;
}

/* ---------- Reconstitution 3D ---------- */
function sceneData(shots, sources) {
  const cars = state.sketch.items.filter(i => i.type === 'A' || i.type === 'B').map(i => ({
    type: i.type, x: i.x, y: i.y, angle: i.angle, pre: pose(i, 'pre'), post: pose(i, 'post'), impact: state[i.type].impact
  }));
  const ground = h('canvas', { width: SW, height: SH }), ctx = ground.getContext('2d');
  drawRoad(ctx, state.sketch.road);
  state.sketch.items.filter(i => i.type !== 'A' && i.type !== 'B').forEach(i => drawItem(ctx, i));
  const count = {};
  const photos = shots.map((s, index) => {
    const shoot = SHOOTS.find(x => x.id === s.group);
    count[s.group] = (count[s.group] || 0) + 1;
    const spot = photoSpot(s, cars);
    const what = shoot.proof ? PROOFS[s.slot][0] : `${shoot.title}, photo ${count[s.group]} (${spot.how})`;
    return { src: sources[index], ...spot, label: s.warn ? `${what} — ${s.warn}` : what };
  });
  return { ground: ground.toDataURL('image/jpeg', 0.9), cars, photos };
}

const toWorld = (x, y, height) => [(x - 400) * 0.05, height, (y - 250) * 0.05];

function photoSpot(s, cars) {
  if (s.group === 'preuves') return { pos: null, look: null, how: 'document' };
  if (s.place) {
    const near = cars.map(c => ({ c, d: Math.hypot(c.x - s.place.x, c.y - s.place.y) })).sort((a, b) => a.d - b.d)[0];
    return { pos: toWorld(s.place.x, s.place.y, 1.6), look: near ? toWorld(near.c.x, near.c.y, 0.7) : [0, 0.5, 0], how: 'position placée à la main' };
  }
  const car = cars.find(c => 'veh' + c.type === s.group);
  if (car && s.slot < 36) {
    // Ellipse à environ 3 m de la carrosserie, en commençant par l'arrière.
    const rel = (180 + (s.slot % 12) * 30) * Math.PI / 180, a = car.angle * Math.PI / 180;
    const x = 110 * Math.cos(rel), y = 90 * Math.sin(rel);
    return {
      pos: toWorld(car.x + x * Math.cos(a) - y * Math.sin(a), car.y + x * Math.sin(a) + y * Math.cos(a), [1.1, 2.4, 0.6][Math.floor(s.slot / 12)]),
      look: toWorld(car.x, car.y, 0.7), how: 'position estimée d’après le guidage'
    };
  }
  return { pos: null, look: null, how: 'non placée' };
}

function stepRecon() {
  const box = h('div', { class: 'wide' }, h('p', {}, 'Préparation de la scène…'));
  const placing = h('div', { class: 'wide' });
  const urls = [];
  const build = async () => {
    let shots = [];
    try { shots = await allShots(); } catch { toast('Photos indisponibles.'); }
    await loadMap();
    const data = sceneData(shots, shots.map(s => s.thumbLarge || s.thumb));
    box.replaceChildren();
    if (!data.cars.length) box.append(h('p', { class: 'notice' }, 'Placez les véhicules A et B à l’étape « Croquis » pour les voir en 3D.'));
    mountViewer(box, data, Scene3D);
    const loose = shots.filter((s, i) => !data.photos[i].pos && s.group !== 'preuves');
    placing.replaceChildren(...(loose.length ? [
      h('p', {}, h('b', {}, `${loose.length} photo(s) à placer. `), 'Choisissez une photo, puis touchez sur le plan l’endroit d’où vous l’avez prise.'),
      placer(loose, build)] : []));
  };
  build();
  return [
    card('Reconstitution de l’accident',
      h('p', { class: 'hint wide' }, 'Tournez la scène avec le doigt. Les points violets sont les photos : touchez-en une. La scène suit votre croquis, ce n’est pas un relevé mesuré.'),
      box),
    card('Placer les photos', placing)
  ];
}

function placer(shots, done) {
  let chosen = shots[0];
  const plan = h('canvas', { width: SW, height: SH, class: 'sketch', 'aria-label': 'Plan : endroit de la prise de vue' });
  renderSketch(plan);
  const strip = h('div', { class: 'photos strip' }, shots.map((s, i) => h('button', {
    type: 'button', class: 'pick', 'aria-pressed': i === 0, onclick: e => {
      chosen = s;
      [...strip.children].forEach(c => c.setAttribute('aria-pressed', c === e.currentTarget));
    }
  }, h('img', { src: s.thumb, alt: `Photo à placer ${i + 1}` }))));
  plan.addEventListener('click', async e => {
    const r = plan.getBoundingClientRect();
    chosen.place = { x: Math.round((e.clientX - r.left) * SW / r.width), y: Math.round((e.clientY - r.top) * SH / r.height) };
    try { await tx('readwrite', st => st.put(chosen)); done(); } catch { toast('Position non enregistrée.'); }
  });
  return h('div', {}, strip, plan);
}

/* ---------- Langues (écrans de saisie ; le document imprimé reste en français) ---------- */
let lang = localStorage.getItem('constat-lang') || 'fr';
const LANGS = ['en', 'es', 'de'];
const DICT = new Map(I18N.map(row => [row[0], row.slice(1)]));
function translate(node) {
  if (lang === 'fr') return;
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const texts = node.nodeType === Node.TEXT_NODE ? [node] : [];
  while (walker.nextNode()) texts.push(walker.currentNode);
  for (const t of texts) {
    const raw = t.nodeValue, m = raw.match(/^(\d+\. )?(.*)$/s);
    const hit = DICT.get(raw) || DICT.get(m[2]);
    if (hit) t.nodeValue = (DICT.has(raw) ? '' : m[1] || '') + hit[LANGS.indexOf(lang)];
  }
}

function initExtras() {
  const select = h('select', { id: 'lang', 'aria-label': 'Langue / Language' },
    [['fr', 'Français'], ['en', 'English'], ['es', 'Español'], ['de', 'Deutsch']].map(([v, l]) => h('option', { value: v }, l)));
  select.value = lang;
  select.onchange = () => { lang = select.value; localStorage.setItem('constat-lang', lang); document.documentElement.lang = lang; render(); };
  document.querySelector('.top-row h1').after(select);
  document.documentElement.lang = lang;
  const watch = new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(translate)));
  for (const id of ['app', 'steps']) watch.observe(document.getElementById(id), { childList: true, subtree: true });
  loadMap().then(render);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
