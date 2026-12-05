'use strict';

/* Dossier assureur : un seul fichier HTML, consultable hors ligne. */

async function sha256(blob) {
  if (!crypto.subtle) return '';
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const DOSSIER_CSS = `
body{font:15px/1.45 system-ui,sans-serif;margin:0;background:#f2f4f8;color:#17202e}
main{max-width:1000px;margin:auto;padding:16px}
section{background:#fff;border:1px solid #d5dbe5;border-radius:12px;padding:16px;margin-bottom:16px;overflow-x:auto}
.stage3d{position:relative}.view3d{display:block;width:100%;height:auto;touch-action:none;border-radius:8px;cursor:grab}
.overlay3d{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}.overlay3d[hidden]{display:none}
.tools{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.btn{font:inherit;padding:7px 11px;border-radius:8px;border:1px solid #1d4ed8;background:#fff;color:#1d4ed8;cursor:pointer}
.timeline,.timeline input{display:block;width:100%}.photo3d img{max-width:100%;max-height:70vh}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{border:1px solid #d5dbe5;padding:5px;text-align:left;vertical-align:top}
td img{width:150px;cursor:pointer}code{font-size:11px;word-break:break-all}
.page{font-size:11px;min-width:700px}.p-title{text-align:center}.p-head{display:grid;grid-template-columns:repeat(3,1fr);gap:2px 10px;border:1px solid #000;padding:6px}.span{grid-column:1/-1}
.p-body{display:grid;grid-template-columns:1fr 240px 1fr;gap:5px;margin-top:5px}.p-col,.p-circ,.p-foot>div{border:1px solid #000;padding:6px;min-width:0}
.p-col.A{background:#e8f1fd}.p-col.B{background:#fdf5da}.l,.free{white-space:pre-wrap;overflow-wrap:anywhere}.l i{font-style:normal;color:#555}
h3,h4{margin:5px 0 2px}.c{display:grid;grid-template-columns:16px 1fr 16px;gap:4px;border-bottom:1px solid #ddd;padding:2px 0}
.p-impact{width:110px;margin:20px auto 5px}.p-impact svg{width:100%;overflow:visible}
.p-foot{display:grid;grid-template-columns:1fr 360px 1fr;gap:5px;margin-top:5px}.p-foot img{width:100%}
`;

async function buildDossier(shots) {
  await loadMap();
  const large = [], rows = [];
  for (const s of shots) {
    large.push(await shrink(s.blob, 1600));
    rows.push({ s, hash: s.hash || await sha256(s.blob) });
  }
  const data = sceneData(shots, large);
  const names = photoNames(shots);

  buildSheet();
  const source = document.getElementById('sheet');
  const copy = source.querySelector('.page').cloneNode(true);
  const originals = source.querySelectorAll('.page canvas');
  copy.querySelectorAll('canvas').forEach((c, i) => c.replaceWith(h('img', { src: originals[i].toDataURL(), alt: 'Croquis' })));

  const when = ms => ms ? new Date(ms).toLocaleString('fr-FR') : 'inconnue';
  const gps = p => p ? `${p.lat}, ${p.lon} (± ${p.acc} m)` : 'non relevée';
  const table = h('table', {},
    h('tr', {}, ['Photo', 'Description', 'Traçabilité'].map(t => h('th', {}, t))),
    rows.map(({ s, hash }, i) => h('tr', {},
      h('td', {}, h('img', { 'data-photo': i, alt: names[i] })),
      h('td', {}, data.photos[i].label, h('br'), names[i]),
      h('td', {}, `Origine : ${s.source === 'camera' ? 'prise depuis l’application' : 'importée'}`, h('br'),
        `Date du fichier : ${when(s.date)}`, h('br'), `Ajoutée le : ${when(s.addedAt)}`, h('br'),
        `Position GPS à l’ajout : ${gps(s.gps)}`, h('br'), 'Empreinte SHA-256 : ', h('code', {}, hash || 'indisponible')))));

  const summary = h('section', {},
    h('h1', {}, 'Dossier d’accident'),
    h('p', {}, `Accident du ${frDate(state.date) || '?'} à ${state.heure || '?'} — ${state.lieu || 'lieu non renseigné'}`),
    h('p', {}, `Position GPS : ${gps(state.gps)}`),
    h('p', {}, `Véhicule A : ${state.A.v_marque || '?'} ${state.A.v_immat || ''} — Véhicule B : ${state.B.v_marque || '?'} ${state.B.v_immat || ''}`),
    h('p', {}, `Blessés : ${state.blesses || 'non renseigné'} · Photos : ${shots.length} · Signatures : ${['A', 'B'].filter(id => state[id].signature).join(' et ') || 'aucune'}`),
    h('p', {}, `Repères de mesure : ${state.repere || 'aucun'}`));

  const limits = h('p', {}, h('b', {}, 'Portée de ce document : '),
    'la scène 3D illustre le croquis et les déclarations, ce n’est pas un relevé mesuré. Les positions des photos sont estimées ou placées à la main. ' +
    'Les empreintes permettent de vérifier qu’un fichier original n’a pas changé depuis sa création ; elles ne prouvent pas à elles seules son authenticité.');

  const media = await caseMedia(), players = [];
  let budget = 40e6;
  for (const [i, r] of media.entries()) {
    const inline = r.blob.size <= budget;
    if (inline) budget -= r.blob.size;
    const src = inline ? await new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(r.blob); }) : null;
    players.push(h('div', {}, h('p', {}, `${MEDIA[r.group]} — ${mediaName(r, i)}`),
      src ? h(r.group === 'video' ? 'video' : 'audio', { controls: true, src, style: 'max-width:100%' }) : h('p', {}, 'Fichier trop lourd : voir le ZIP complet.'),
      h('code', {}, `SHA-256 : ${r.hash}`)));
  }
  const mediaBlock = h('div', {}, players);
  const extra = h('div', {}, extraNodes());
  const items = checklist(shots), done = items.filter(i => i[1]).length;
  summary.append(h('p', {}, `Complétude : ${Math.round(done / items.length * 100)} %${done < items.length ? ' — non renseigné : ' + items.filter(i => !i[1]).map(i => i[0]).join(', ') : ''}`));

  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  const script = `${Scene3D}\n${mountViewer}\nconst DATA=${json};\n` +
    `const open=mountViewer(document.getElementById('viewer'),DATA,Scene3D);\n` +
    `document.querySelectorAll('img[data-photo]').forEach(img=>{img.src=DATA.photos[img.dataset.photo].src;img.onclick=()=>{open(+img.dataset.photo);document.getElementById('viewer').scrollIntoView()}});`;

  return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    `<title>Dossier d’accident</title><style>${DOSSIER_CSS}</style></head><body><main>` +
    summary.outerHTML +
    `<section><h2>Scène 3D</h2><div id="viewer"></div>${limits.outerHTML}</section>` +
    `<section><h2>Constat</h2>${copy.outerHTML}</section>` +
    (extraSections().length ? `<section><h2>Informations complémentaires (hors constat signé)</h2>${extra.outerHTML}</section>` : '') +
    (players.length ? `<section><h2>Audio et vidéo</h2>${mediaBlock.outerHTML}</section>` : '') +
    `<section><h2>Photos et traçabilité</h2>${rows.length ? table.outerHTML : '<p>Aucune photo.</p>'}</section>` +
    `</main><script>${script}<\/script></body></html>`;
}

function photoNames(shots) {
  const count = {};
  return shots.map(s => {
    const shoot = SHOOTS.find(x => x.id === s.group);
    const n = count[s.group] = (count[s.group] || 0) + 1;
    const ext = (s.name.match(/\.([a-z0-9]{2,5})$/i)?.[1] || 'jpg').toLowerCase();
    return `${shoot.dir}/${shoot.id}-${String(n).padStart(3, '0')}.${ext}`;
  });
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function exportDossier() {
  const html = await buildDossier(await allShots());
  download(new Blob([html], { type: 'text/html' }), `dossier-accident-${state.date || 'sans-date'}.html`);
}

async function exportZip() {
  const shots = await allShots(), names = photoNames(shots);
  const files = shots.map((s, i) => ({ path: names[i], blob: s.blob }));
  const proofs = ['fichier;sha256'];
  for (const [i, s] of shots.entries()) proofs.push(`${names[i]};${s.hash || await sha256(s.blob)}`);
  for (const [i, r] of (await caseMedia()).entries()) {
    files.push({ path: mediaName(r, i), blob: r.blob });
    proofs.push(`${mediaName(r, i)};${r.hash}`);
  }
  files.push({ path: 'dossier-assureur.html', blob: new Blob([await buildDossier(shots)]) });
  files.push({ path: 'empreintes.csv', blob: new Blob([proofs.join('\n')]) });
  const { photos, ...constat } = state;
  files.push({ path: 'constat.json', blob: new Blob([JSON.stringify(constat, null, 2)]) });
  download(await makeZip(files), `accident-${state.date || 'sans-date'}-complet.zip`);
}

function exportCard() {
  const run = (label, job, cls) => h('button', {
    type: 'button', class: 'btn ' + cls, onclick: async e => {
      const btn = e.currentTarget;
      btn.disabled = true; toast('Préparation en cours…');
      try { await job(); toast('Fichier créé.'); } catch (err) { console.error(err); toast('Export impossible (mémoire insuffisante ?).'); }
      btn.disabled = false;
    }
  }, label);
  return card('Dossier pour l’assurance',
    h('p', { class: 'wide' }, 'Un fichier unique avec le constat, la scène 3D animée, les photos et leur traçabilité. L’assureur l’ouvre dans son navigateur. Il contient des données personnelles : ne l’envoyez qu’aux personnes concernées.'),
    h('div', { class: 'tools wide' }, run('Télécharger le dossier assureur', exportDossier, ''), run('Tout télécharger (ZIP avec photos originales)', exportZip, 'ghost')));
}
