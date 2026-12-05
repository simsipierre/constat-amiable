'use strict';

/* Informations complémentaires : facultatives et hors du constat signé,
   les modifier n'efface donc pas les signatures. */

const SITUATIONS = {
  normal: ['Accident entre deux véhicules', []],
  refus: ['L’autre conducteur refuse de signer', [
    'Restez calme, n’insistez pas.', 'Relevez la plaque, la marque, la couleur et, si possible, l’assureur.',
    'Remplissez votre partie, signez et trouvez des témoins.', 'Envoyez votre constat seul à votre assureur. En cas de menace, appelez le 17.']],
  fuite: ['Délit de fuite', [
    'Ne poursuivez pas le véhicule.', 'Notez tout de suite la plaque (même partielle), la marque, la couleur et la direction.',
    'Relevez les témoins et photographiez les traces et débris.', 'Déposez plainte à la police ou à la gendarmerie et prévenez votre assureur.',
    'En France, le Fonds de garantie (FGAO) peut intervenir, surtout en cas de blessure.']],
  nonassure: ['L’autre conducteur n’est pas assuré', [
    'Appelez la police ou la gendarmerie.', 'Remplissez le constat avec son identité et sa plaque.',
    'Prévenez votre assureur ; en France, le Fonds de garantie (FGAO) peut intervenir.']],
  seul: ['Accident seul (aucun autre véhicule)', [
    'Remplissez uniquement le véhicule A.', 'Décrivez l’obstacle heurté et photographiez-le.', 'Si un bien appartenant à autrui est abîmé, relevez les coordonnées du propriétaire ou prévenez la mairie.']],
  usager: ['Avec un piéton ou un cycliste', [
    'En cas de blessure, même légère, appelez le 112.', 'Notez l’identité de la personne à la place du véhicule B.', 'Relevez les témoins.']],
  plusieurs: ['Plus de deux véhicules', [
    'Établissez un constat avec chaque conducteur concerné par un choc avec vous.', 'À l’étape « Terminer », utilisez « Autre véhicule impliqué » pour garder l’accident et votre fiche.']]
};
const needsB = () => !['seul', 'fuite', 'usager'].includes(state.situation);
const needsSignatureB = () => needsB() && !['refus', 'nonassure'].includes(state.situation);

const CONDITIONS = [
  ['meteo', 'Météo', ['Temps clair', 'Pluie', 'Neige', 'Brouillard', 'Vent fort']],
  ['chaussee', 'Chaussée', ['Sèche', 'Mouillée', 'Verglacée', 'Enneigée', 'Gravillons ou boue']],
  ['lumiere', 'Luminosité', ['Plein jour', 'Aube ou crépuscule', 'Nuit éclairée', 'Nuit non éclairée']],
  ['vitesse', 'Limitation de vitesse (km/h)'],
  ['signalisation', 'Feux, panneaux, marquages']
];
const CONDITION_VEHICLE = [
  ['roulant', 'Véhicule roulant ?', ['Oui', 'Non']],
  ['airbags', 'Airbags déclenchés ?', ['Non', 'Oui']],
  ['km', 'Kilométrage'], ['vin', 'N° de série (VIN)'],
  ['remorquage', 'Remorquage (société, destination)'],
  ['expert', 'Où l’expert peut voir le véhicule']
];
const PEOPLE = [
  ['passagers', 'Passagers (noms, véhicule)'], ['blessures', 'Blessures signalées'],
  ['police', 'Intervention police / gendarmerie', ['Non', 'Police', 'Gendarmerie']],
  ['pv', 'N° de procès-verbal ou service contacté'], ['autre', 'Autre véhicule ou usager non décrit (plaque, couleur, direction)']
];

function extraField(obj, [key, label, options]) {
  const input = options
    ? h('select', {}, ['', ...options].map(o => h('option', { value: o }, o || '—')))
    : h(['passagers', 'blessures', 'signalisation', 'autre'].includes(key) ? 'textarea' : 'input', {});
  input.value = obj[key] || '';
  input.addEventListener(options ? 'change' : 'input', () => { obj[key] = input.value; save(); });
  return h('label', { class: 'field' }, h('span', {}, label), input);
}

const fold = (title, open, ...children) => h('details', { class: 'card', open }, h('summary', {}, h('b', {}, title)), ...children);

function situationCard() {
  const advice = h('ul', {});
  const paint = () => advice.replaceChildren(...SITUATIONS[state.situation][1].map(t => h('li', {}, t)));
  const select = h('select', { 'aria-label': 'Type de situation', onchange: e => { state.situation = e.target.value; save(); paint(); } },
    Object.entries(SITUATIONS).map(([v, [label]]) => h('option', { value: v }, label)));
  select.value = state.situation;
  paint();
  return fold('Situation particulière', state.situation !== 'normal', select, advice,
    h('p', { class: 'hint' }, 'En cas de désaccord, chacun écrit sa version dans ses observations. Personne n’est obligé d’accepter celle de l’autre.'));
}

/* ---------- Audio et vidéo ---------- */
let recorder = null;

async function addMedia(group, blob, name) {
  try {
    const hash = await sha256(blob);
    await tx('readwrite', s => s.add({ case: state.id, group, blob, name, hash, addedAt: Date.now() }));
  } catch { toast('Fichier non enregistré (mémoire pleine ?).'); }
}
const caseMedia = async () => (await caseRecords()).filter(r => MEDIA[r.group]);
const MEDIA = { audioA: 'Récit audio du conducteur A', audioB: 'Récit audio du conducteur B', video: 'Vidéo' };
function mediaName(r, i) {
  const ext = (r.name.match(/\.([a-z0-9]{2,5})$/i)?.[1] || 'bin').toLowerCase();
  return `6-audio-video/${r.group}-${i + 1}.${ext}`;
}

function mediaList(group) {
  const list = h('div', {});
  const paint = async () => {
    const items = (await caseMedia().catch(() => [])).filter(r => r.group === group);
    list.replaceChildren(...items.map(r => {
      const player = h(group === 'video' ? 'video' : 'audio', { controls: true, src: URL.createObjectURL(r.blob), class: 'player' });
      return h('div', {}, player, h('button', { type: 'button', class: 'link', onclick: async () => { await tx('readwrite', s => s.delete(r.id)); paint(); } }, 'Retirer'));
    }));
  };
  paint();
  return { list, paint };
}

function recordButton(group, done) {
  const btn = h('button', { type: 'button', class: 'btn ghost small' }, '● Enregistrer ma version');
  btn.onclick = async () => {
    if (recorder?.state === 'recording') return recorder.stop();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return toast('Micro indisponible ou refusé.'); }
    const chunks = [], rec = recorder = new MediaRecorder(stream);
    rec.ondataavailable = e => chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const type = rec.mimeType || 'audio/webm';
      await addMedia(group, new Blob(chunks, { type }), type.includes('mp4') ? 'recit.m4a' : 'recit.webm');
      btn.textContent = '● Enregistrer ma version'; done();
    };
    rec.start(); btn.textContent = '■ Arrêter l’enregistrement';
  };
  return btn;
}

const importer = (label, accept, group, done) => h('label', { class: 'btn ghost small' }, label,
  h('input', { type: 'file', accept, class: 'hidden-file', onchange: async e => {
    for (const f of e.target.files) await addMedia(group, f, f.name);
    e.target.value = ''; done();
  } }));

function narrative(id) {
  const media = mediaList('audio' + id);
  return fold(`Récit du conducteur ${id}`, false,
    h('p', { class: 'hint' }, 'Version libre, avec ses mots. Enregistrez une personne uniquement avec son accord.'),
    h('div', { class: 'grid' }, extraField(state.recits, [id, 'Récit écrit'])),
    h('div', { class: 'tools' }, recordButton('audio' + id, media.paint), importer('Importer un audio', 'audio/*', 'audio' + id, media.paint)),
    media.list);
}

function stepExtras() {
  const video = mediaList('video');
  const group = (obj, fields) => h('div', { class: 'grid' }, fields.map(f => extraField(obj, f)));
  return [
    h('p', { class: 'notice ok' }, 'Tout est facultatif : remplissez ce qui est utile. Ces informations accompagnent le constat sans en faire partie.'),
    situationCard(),
    fold('Conditions au moment de l’accident', false, group(state.cond, CONDITIONS)),
    fold('État du véhicule A', false, group(state.etat.A, CONDITION_VEHICLE)),
    fold('État du véhicule B', false, group(state.etat.B, CONDITION_VEHICLE)),
    fold('Personnes et forces de l’ordre', false, group(state.people, PEOPLE)),
    narrative('A'), narrative('B'),
    fold('Vidéo de la scène ou caméra embarquée', false,
      h('div', { class: 'tools' }, importer('Filmer', 'video/*', 'video', video.paint), importer('Importer une vidéo', 'video/*', 'video', video.paint)),
      video.list)
  ];
}

// Lignes [titre, [[libellé, valeur]]] des seules informations renseignées.
function extraSections() {
  const rows = (obj, fields) => fields.filter(f => obj[f[0]]).map(f => [f[1], obj[f[0]]]);
  return [
    ['Situation', state.situation === 'normal' ? [] : [['Type', SITUATIONS[state.situation][0]]]],
    ['Conditions', rows(state.cond, CONDITIONS)],
    ['État du véhicule A', rows(state.etat.A, CONDITION_VEHICLE)],
    ['État du véhicule B', rows(state.etat.B, CONDITION_VEHICLE)],
    ['Personnes et forces de l’ordre', rows(state.people, PEOPLE)],
    ['Récits (hors constat signé)', ['A', 'B'].filter(id => state.recits[id]).map(id => [`Conducteur ${id}`, state.recits[id]])]
  ].filter(s => s[1].length);
}
const extraNodes = () => extraSections().map(([title, rows]) => h('div', {}, h('h4', {}, title), rows.map(([l, v]) => line(l, v))));

/* ---------- Photos obligatoires et contrôle de qualité ---------- */
const PROOFS = [
  ['Plaque du véhicule A', 'plaque'], ['Plaque du véhicule B', 'plaque'],
  ['N° de série (VIN) de A', 'vin'], ['N° de série (VIN) de B', 'vin'],
  ['Compteur kilométrique de A', 'compteur'], ['Compteur kilométrique de B', 'compteur'],
  ['Attestation d’assurance de A', 'document'], ['Attestation d’assurance de B', 'document']
];
const GUIDES = {
  plaque: '<rect x="12" y="28" width="96" height="24" rx="3"/><text x="60" y="45">AB-123-CD</text>',
  vin: '<path d="M10 62 L22 22 H98 L110 62"/><rect x="25" y="42" width="70" height="12"/><text x="60" y="36">bas du pare-brise</text>',
  compteur: '<circle cx="60" cy="40" r="28"/><path d="M60 40 L77 27"/><rect x="44" y="48" width="32" height="10"/>',
  document: '<rect x="30" y="8" width="60" height="64" rx="3"/><path d="M40 24H80M40 36H80M40 48H68"/>'
};

function qualityWarning(source) {
  return new Promise(resolve => {
    const img = new Image();
    img.onerror = () => resolve('');
    img.onload = () => {
      const k = 400 / Math.max(img.width, img.height), w = Math.round(img.width * k), ht = Math.round(img.height * k);
      const c = h('canvas', { width: w, height: ht }), ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, w, ht);
      const px = ctx.getImageData(0, 0, w, ht).data;
      const grey = new Float32Array(w * ht);
      let light = 0;
      for (let i = 0; i < grey.length; i++) { grey[i] = .299 * px[i * 4] + .587 * px[i * 4 + 1] + .114 * px[i * 4 + 2]; light += grey[i]; }
      let sum = 0, sq = 0, n = 0;
      for (let y = 1; y < ht - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x, v = 4 * grey[i] - grey[i - 1] - grey[i + 1] - grey[i - w] - grey[i + w];
        sum += v; sq += v * v; n++;
      }
      const sharp = sq / n - (sum / n) ** 2;
      resolve(light / grey.length < 45 ? 'trop sombre' : sharp < 35 ? 'peut-être floue' : '');
    };
    img.src = source;
  });
}

function proofCard(shoot, shots, refresh) {
  const mine = shots.filter(s => s.group === shoot.id);
  return card(`${shoot.title} (${new Set(mine.map(s => s.slot)).size} / ${PROOFS.length})`,
    h('p', { class: 'hint wide' }, shoot.tip),
    PROOFS.map(([label, guide], slot) => {
      const taken = mine.filter(s => s.slot === slot);
      const frame = h('div', { class: 'guide' });
      frame.innerHTML = `<svg viewBox="0 0 120 80" aria-hidden="true" fill="none" stroke="#1d4ed8" stroke-width="2" font-size="9" text-anchor="middle">${GUIDES[guide]}</svg>`;
      return h('div', { class: 'proof' }, h('b', {}, `${taken.length ? '✅ ' : ''}${label}`),
        taken.length ? h('div', { class: 'photos' }, taken.map(s => shotFigure(s, label, refresh))) : frame,
        h('div', { class: 'tools' },
          picker(shoot, slot, refresh, taken.length ? 'Refaire / ajouter' : 'Photographier', 'camera', { capture: 'environment' }, 'small'),
          picker(shoot, slot, refresh, 'Importer', 'import', {}, 'ghost small')));
    }));
}

/* ---------- Score de complétude ---------- */
function checklist(shots) {
  const ids = needsB() ? ['A', 'B'] : ['A'];
  const items = [['date de l’accident', state.date], ['lieu', state.lieu], ['blessés : oui ou non', state.blesses]];
  for (const id of ids) {
    const v = state[id];
    items.push([`immatriculation ${id}`, v.v_immat], [`assureur ${id}`, v.a_nom], [`nom du conducteur ${id}`, v.c_nom], [`point de choc ${id}`, v.impact]);
  }
  if (!needsB()) items.push(['description de l’autre partie ou de l’obstacle', state.people.autre || state.A.obs]);
  items.push(['signature A', state.A.signature]);
  if (needsSignatureB()) items.push(['signature B', state.B.signature]);
  items.push(['croquis avec un véhicule', state.sketch.items.some(isCar)]);
  if (shots) {
    items.push(['photo de la plaque A', shots.some(s => s.group === 'preuves' && s.slot === 0)]);
    if (needsB()) items.push(['photo de la plaque B', shots.some(s => s.group === 'preuves' && s.slot === 1)]);
    items.push(['au moins 10 photos', shots.length >= 10]);
  }
  return items.map(([label, ok]) => [label, !!ok]);
}

function scoreCard() {
  const body = h('div', { class: 'wide' });
  allShots().catch(() => []).then(shots => {
    const items = checklist(shots), done = items.filter(i => i[1]).length, pct = Math.round(done / items.length * 100);
    const gaps = items.filter(i => !i[1]).map(i => i[0]);
    body.replaceChildren(h('p', {}, h('b', {}, `Dossier complet à ${pct} %`)), h('progress', { max: 100, value: pct, 'aria-label': 'Complétude du dossier' }),
      h('p', {}, gaps.length ? `Il manque peut-être : ${gaps.join(', ')}.` : 'Rien ne manque dans la liste de contrôle.'));
  });
  return card('Complétude', body);
}

/* ---------- Rappel, historique et suivi ---------- */
// 5 jours ouvrés (week-ends exclus, jours fériés non pris en compte).
function deadline(date) {
  const d = new Date(`${date}T12:00:00`);
  for (let left = 5; left;) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) left--; }
  return d;
}
const icsDay = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

function reminderCard() {
  if (!state.date) return card('Rappel de déclaration', h('p', { class: 'wide' }, 'Indiquez la date de l’accident pour calculer l’échéance.'));
  const end = deadline(state.date), next = new Date(end); next.setDate(next.getDate() + 1);
  return card('Rappel de déclaration',
    h('p', { class: 'wide' }, `À déclarer à votre assureur avant le ${end.toLocaleDateString('fr-FR')} (5 jours ouvrés, sans compter les jours fériés ; vérifiez votre contrat).`),
    h('div', { class: 'wide' }, h('button', { type: 'button', class: 'btn ghost', onclick: () => {
      const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//constat//FR', 'BEGIN:VEVENT', `UID:constat-${state.id}`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${icsDay(end)}`, `DTEND;VALUE=DATE:${icsDay(next)}`,
        'SUMMARY:Dernier jour pour déclarer le sinistre', 'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:Déclarer le sinistre', 'END:VALARM',
        'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      download(new Blob([ics], { type: 'text/calendar' }), 'rappel-declaration.ics');
    } }, 'Ajouter à mon agenda')));
}

const HISTORY_KEY = 'constat-historique';
const STATUSES = ['À déclarer', 'Déclaré', 'Expertise', 'Réparation', 'Clos'];
function readHistory() { try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; } catch { return []; } }
function writeHistory(list) {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)); return true; } catch { toast('Mémoire pleine : historique non enregistré.'); return false; }
}
const hasContent = s => !!(s.date || s.lieu || s.A.v_immat || s.B.v_immat || s.sketch.items.length);

function archiveCurrent() {
  const list = readHistory(), old = list.find(e => e.data.id === state.id);
  const entry = { status: old?.status || STATUSES[0], note: old?.note || '', data: state };
  return writeHistory([entry, ...list.filter(e => e !== old)]);
}

function switchTo(next) {
  if (hasContent(state) && !archiveCurrent()) return;
  state = next; save(); loadMap().then(() => go(1));
}

function otherVehicle() {
  const next = blank();
  for (const k of ['date', 'heure', 'pays', 'lieu', 'gps', 'blesses', 'temoins']) next[k] = state[k];
  next.A = { ...state.A, impact: null, circ: [], signature: '', obs: '', degats: state.A.degats };
  next.situation = 'plusieurs';
  switchTo(next);
  toast('Nouveau constat créé. Le précédent est dans l’historique.');
}

function historyCard() {
  const box = h('div', {});
  const paint = () => {
    const list = readHistory().filter(e => e.data.id !== state.id);
    box.replaceChildren(...(list.length ? list.map(entry => {
      const d = entry.data;
      const update = patch => { const all = readHistory(); Object.assign(all.find(e => e.data.id === d.id), patch); writeHistory(all); };
      const status = h('select', { 'aria-label': 'Suivi', onchange: e => update({ status: e.target.value }) }, STATUSES.map(s => h('option', { value: s }, s)));
      status.value = entry.status;
      const note = h('input', { placeholder: 'Suivi : expert, garage, montant…', 'aria-label': 'Note de suivi' });
      note.value = entry.note;
      note.oninput = () => update({ note: note.value });
      return h('div', { class: 'entry' }, h('b', {}, `${frDate(d.date) || 'Sans date'} — ${d.lieu || 'lieu non renseigné'}`), status, note,
        h('div', { class: 'tools' },
          h('button', { type: 'button', class: 'btn ghost small', onclick: () => switchTo(normalize(d)) }, 'Ouvrir'),
          h('button', { type: 'button', class: 'link', onclick: async () => {
            if (!confirm('Supprimer définitivement ce constat et ses photos ?')) return;
            writeHistory(readHistory().filter(e => e.data.id !== d.id));
            await clearShots(d.id).catch(() => {}); paint();
          } }, 'Supprimer')));
    }) : [h('p', { class: 'hint' }, 'Aucun constat archivé.')]));
  };
  paint();
  return fold('Mes constats et suivi des réparations', false, box,
    h('button', { type: 'button', class: 'btn ghost small', onclick: () => {
      if (!hasContent(state)) return toast('Le constat en cours est vide.');
      switchTo(blank()); toast('Constat archivé.');
    } }, 'Archiver le constat en cours'));
}

/* ---------- Verrou d'accès ---------- */
const LOCK_KEY = 'constat-verrou';
async function pinHash(pin, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 150000 }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

function showLock() {
  const lock = JSON.parse(localStorage.getItem(LOCK_KEY) || 'null');
  if (!lock || document.querySelector('.lock')) return;
  const pin = h('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'Code' });
  const form = h('form', { class: 'card' }, h('h2', {}, 'Application verrouillée'), pin,
    h('div', { class: 'tools' }, h('button', { class: 'btn' }, 'Déverrouiller'),
      h('a', { class: 'btn danger', href: 'tel:112' }, 'Appeler le 112')),
    h('button', { type: 'button', class: 'link', onclick: async () => {
      if (!confirm('Code oublié : effacer définitivement tous les constats, photos et le profil ?')) return;
      await tx('readwrite', s => s.clear()).catch(() => {});
      Object.keys(localStorage).filter(k => k.startsWith('constat')).forEach(k => localStorage.removeItem(k));
      location.reload();
    } }, 'Code oublié'));
  const screen = h('div', { class: 'lock', role: 'dialog', 'aria-modal': 'true' }, form);
  const behind = [...document.body.children];
  form.onsubmit = async e => {
    e.preventDefault();
    if (await pinHash(pin.value, lock.salt) !== lock.hash) { pin.value = ''; return toast('Code incorrect.'); }
    screen.remove(); behind.forEach(el => { el.inert = false; });
  };
  behind.forEach(el => { el.inert = true; });
  document.body.append(screen);
}

function lockCard() {
  const active = !!localStorage.getItem(LOCK_KEY);
  const pin = h('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', placeholder: '4 chiffres ou plus', 'aria-label': 'Nouveau code' });
  return fold('Protéger l’application par un code', false,
    h('p', { class: 'hint' }, 'Ce code empêche d’ouvrir l’application, mais ne chiffre pas les données enregistrées sur l’appareil.'),
    active
      ? h('button', { type: 'button', class: 'btn ghost small', onclick: () => { localStorage.removeItem(LOCK_KEY); render(); toast('Code retiré.'); } }, 'Retirer le code')
      : h('div', { class: 'tools' }, pin, h('button', { type: 'button', class: 'btn small', onclick: async () => {
        if (!/^\d{4,}$/.test(pin.value)) return toast('Choisissez au moins 4 chiffres.');
        if (!crypto.subtle) return toast('Code indisponible dans ce navigateur.');
        const salt = crypto.randomUUID();
        localStorage.setItem(LOCK_KEY, JSON.stringify({ salt, hash: await pinHash(pin.value, salt) }));
        render(); toast('Code activé.');
      } }, 'Activer')));
}

let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > 5 * 60000) showLock();
});
