'use strict';

/* Ces deux fonctions sont volontairement autonomes : leur code source est recopié
   tel quel dans le dossier assureur (Function.toString). N'y utilisez rien d'extérieur. */

function Scene3D(canvas, data, onPhoto) {
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height, F = W * 0.9, NEAR = 0.3;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const plan = (x, y, h = 0) => [(x - 400) * 0.05, h, (y - 250) * 0.05];

  let orbit = { yaw: 0.5, pitch: 0.75, dist: 30, target: [0, 0, 0] };
  let fixed = null, time = 0.5, cam, markers = [], timer = 0;
  const ground = new Image();
  ground.onload = () => draw();
  ground.src = data.ground;

  function camera() {
    let pos, target;
    if (fixed) ({ pos, target } = fixed);
    else {
      const { yaw, pitch, dist } = orbit; target = orbit.target;
      pos = add(target, [dist * Math.cos(pitch) * Math.sin(yaw), dist * Math.sin(pitch), dist * Math.cos(pitch) * Math.cos(yaw)]);
    }
    const f = norm(sub(target, pos)), r = norm(cross(f, [0, 1, 0]));
    return { pos, f, r, u: cross(r, f) };
  }
  const toCam = p => { const d = sub(p, cam.pos); return [dot(d, cam.r), dot(d, cam.u), dot(d, cam.f)]; };
  const toScreen = c => [W / 2 + c[0] / c[2] * F, H / 2 - c[1] / c[2] * F];

  function clip(points) {
    const out = [];
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      if (a[2] >= NEAR) out.push(a);
      if ((a[2] >= NEAR) !== (b[2] >= NEAR)) {
        const k = (NEAR - a[2]) / (b[2] - a[2]);
        out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, NEAR]);
      }
    });
    return out;
  }

  function path(points) {
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.closePath();
  }

  // Plaque le plan (route, carte, tracés) sur le sol, triangle par triangle.
  function triangle(uv) {
    const cams = uv.map(([x, y]) => toCam(plan(x, y)));
    if (cams.some(c => c[2] < NEAR)) return;
    const s = cams.map(toScreen);
    const [[u0, v0], [u1, v1], [u2, v2]] = uv, [[x0, y0], [x1, y1], [x2, y2]] = s;
    const den = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
    const a = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) / den;
    const c = ((x2 - x0) * (u1 - u0) - (x1 - x0) * (u2 - u0)) / den;
    const b = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) / den;
    const d = ((y2 - y0) * (u1 - u0) - (y1 - y0) * (u2 - u0)) / den;
    const cx = (x0 + x1 + x2) / 3, cy = (y0 + y1 + y2) / 3;
    ctx.save();
    path(s.map(([x, y]) => { const l = Math.hypot(x - cx, y - cy) || 1; return [x + (x - cx) / l, y + (y - cy) / l]; }));
    ctx.clip();
    ctx.transform(a, b, c, d, x0 - a * u0 - c * v0, y0 - b * u0 - d * v0);
    ctx.drawImage(ground, 0, 0, 800, 500);
    ctx.restore();
  }

  function drawGround() {
    if (!ground.complete || !ground.naturalWidth) return;
    const step = 25;
    for (let x = 0; x < 800; x += step) for (let y = 0; y < 500; y += step) {
      triangle([[x, y], [x + step, y], [x + step, y + step]]);
      triangle([[x, y], [x + step, y + step], [x, y + step]]);
    }
  }

  function poseAt(car, t) {
    const before = t <= 0.5;
    const a = before ? car.pre : car, b = before ? car : car.post;
    let k = before ? t * 2 : (t - 0.5) * 2;
    if (!before) k = 1 - (1 - k) * (1 - k);
    const turn = ((b.angle - a.angle) % 360 + 540) % 360 - 180;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle: a.angle + turn * k };
  }

  function carFaces(car) {
    const p = poseAt(car, time), o = plan(p.x, p.y), rad = p.angle * Math.PI / 180;
    const fw = [Math.cos(rad), 0, Math.sin(rad)], side = [-Math.sin(rad), 0, Math.cos(rad)];
    const at = (x, y, z) => [o[0] + fw[0] * x + side[0] * z, y, o[2] + fw[2] * x + side[2] * z];
    const faces = [];
    const prism = (profile, half, color, offset = 0) => {
      const l = profile.map(([x, y]) => at(x, y, offset - half)), r = profile.map(([x, y]) => at(x, y, offset + half));
      faces.push({ pts: l, color }, { pts: r, color });
      l.forEach((pt, i) => { const j = (i + 1) % l.length; faces.push({ pts: [pt, l[j], r[j], r[i]], color }); });
    };
    const body = car.type === 'A' ? [31, 111, 209] : [224, 161, 0];
    prism([[-2.25, 0.35], [2.25, 0.35], [2.25, 0.75], [1.2, 0.95], [-2.15, 1], [-2.25, 0.85]], 0.92, body);
    prism([[-1.7, 0.97], [1.1, 0.94], [0.4, 1.45], [-1.2, 1.45]], 0.82, [120, 150, 175]);
    prism([[-1.2, 1.45], [0.4, 1.45], [0.35, 1.5], [-1.15, 1.5]], 0.82, body);
    for (const wx of [-1.4, 1.4]) for (const wz of [-0.88, 0.88]) {
      prism(Array.from({ length: 8 }, (_, i) => [wx + 0.34 * Math.cos(i * Math.PI / 4), 0.34 + 0.34 * Math.sin(i * Math.PI / 4)]), 0.13, [35, 35, 38], wz);
    }
    const labels = [{ at: at(0, 2.3, 0), text: car.type, color: 'rgb(' + body + ')' }];
    if (car.impact) labels.push({ at: at((150 - car.impact.y * 300) / 210 * 4.5, 0.8, (car.impact.x * 200 - 100) / 90 * 1.85), dot: true });
    return { faces, labels };
  }

  function draw() {
    cam = camera();
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#bcd4ee'); sky.addColorStop(1, '#dfe3e8');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    drawGround();
    const faces = [], labels = [];
    data.cars.forEach(car => { const c = carFaces(car); faces.push(...c.faces); labels.push(...c.labels); });
    faces.map(face => {
      const c = face.pts.map(toCam);
      return { face, c: clip(c), depth: c.reduce((s, p) => s + p[2], 0) / c.length };
    }).filter(x => x.c.length > 2).sort((a, b) => b.depth - a.depth).forEach(({ face, c }) => {
      const n = norm(cross(sub(face.pts[1], face.pts[0]), sub(face.pts[2], face.pts[0])));
      const light = 0.55 + 0.45 * Math.abs(dot(n, norm([0.4, 1, 0.25])));
      ctx.fillStyle = ctx.strokeStyle = 'rgb(' + face.color.map(v => Math.round(v * light)) + ')';
      ctx.lineWidth = 0.6; path(c.map(toScreen)); ctx.fill(); ctx.stroke();
    });
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    labels.forEach(l => {
      const c = toCam(l.at);
      if (c[2] < NEAR) return;
      const [x, y] = toScreen(c);
      ctx.beginPath(); ctx.arc(x, y, l.dot ? 7 : 13, 0, 7);
      ctx.fillStyle = l.dot ? '#e11d2a' : l.color; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      if (l.text) { ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.fillText(l.text, x, y); }
    });
    markers = [];
    if (!fixed) data.photos.forEach((photo, i) => {
      if (!photo.pos) return;
      const c = toCam(photo.pos);
      if (c[2] < NEAR) return;
      const [x, y] = toScreen(c);
      const tip = add(photo.pos, norm(sub(photo.look, photo.pos)).map(v => v * 0.9)), tc = toCam(tip);
      if (tc[2] >= NEAR) { const [tx, ty] = toScreen(tc); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.strokeStyle = '#6d28d9'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fillStyle = '#6d28d9'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      markers.push({ i, x, y, depth: c[2] });
    });
  }

  const pointers = new Map();
  let moved = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); if (pointers.size === 1) moved = 0; });
  canvas.addEventListener('pointermove', e => {
    const old = pointers.get(e.pointerId);
    if (!old) return;
    const dx = e.clientX - old[0], dy = e.clientY - old[1];
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved < 6 || fixed) { pointers.set(e.pointerId, [e.clientX, e.clientY]); return; }
    if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
      const was = Math.hypot(old[0] - other[0], old[1] - other[1]), is = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
      zoom(was / (is || 1));
    } else {
      orbit.yaw -= dx * 0.008;
      orbit.pitch = Math.max(0.08, Math.min(1.55, orbit.pitch + dy * 0.006));
      draw();
    }
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
  });
  canvas.addEventListener('pointerup', e => {
    pointers.delete(e.pointerId);
    if (moved >= 6) return;
    const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
    const hit = markers.filter(m => Math.hypot(m.x - x, m.y - y) < 18).sort((a, b) => a.depth - b.depth)[0];
    if (hit) onPhoto(hit.i);
  });
  canvas.addEventListener('pointercancel', e => pointers.delete(e.pointerId));
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
  function zoom(k) { if (fixed) return; orbit.dist = Math.max(5, Math.min(70, orbit.dist * k)); draw(); }
  function stop() { clearInterval(timer); timer = 0; }

  draw();
  return {
    zoom, stop,
    setTime(t) { stop(); time = t; draw(); },
    play(onTick) {
      stop(); time = 0;
      timer = setInterval(() => {
        if (!canvas.isConnected) return stop();
        time = Math.min(1, time + 0.012); draw(); onTick(time);
        if (time >= 1) stop();
      }, 40);
    },
    view(name) {
      fixed = null;
      if (name === 'top') orbit = { yaw: 0, pitch: 1.55, dist: 40, target: [0, 0, 0] };
      else if (name === 'free') orbit = { yaw: 0.5, pitch: 0.75, dist: 30, target: [0, 0, 0] };
      else {
        const car = data.cars.find(c => c.type === name);
        if (car) { const p = poseAt(car, time), a = p.angle * Math.PI / 180; fixed = { pos: plan(p.x - 170 * Math.cos(a), p.y - 170 * Math.sin(a), 3.2), target: plan(p.x + 120 * Math.cos(a), p.y + 120 * Math.sin(a), 0.5) }; }
      }
      draw();
    },
    lookFrom(i) { const p = data.photos[i]; if (p.pos) { stop(); time = 0.5; fixed = { pos: p.pos, target: p.look }; draw(); } }
  };
}

function mountViewer(root, data, makeScene) {
  const el = (tag, props, children) => {
    const node = Object.assign(document.createElement(tag), props || {});
    (children || []).forEach(c => node.append(c));
    return node;
  };
  const button = (text, onclick) => el('button', { type: 'button', textContent: text, onclick, className: 'btn ghost small' });
  const canvas = el('canvas', { width: 900, height: 600, className: 'view3d' });
  canvas.setAttribute('aria-label', 'Reconstitution 3D de l’accident');
  const overlay = el('img', { className: 'overlay3d', alt: '' });
  overlay.hidden = true;
  const panel = el('div', { className: 'photo3d' });
  const slider = el('input', { type: 'range', min: 0, max: 100, value: 50 });
  slider.setAttribute('aria-label', 'Déroulé de l’accident');
  let scene;
  const close = () => { overlay.hidden = true; panel.replaceChildren(); };
  const open = i => {
    const p = data.photos[i];
    const big = el('img', { src: p.src, alt: p.label });
    const tools = [button('Fermer', () => { close(); scene.view('free'); })];
    if (p.pos) {
      tools.unshift(button('Se placer à cet endroit', () => {
        scene.lookFrom(i); slider.value = 50;
        overlay.src = p.src; overlay.hidden = false; overlay.style.opacity = 0.5;
        const fade = el('input', { type: 'range', min: 0, max: 100, value: 50, oninput: e => { overlay.style.opacity = e.target.value / 100; } });
        panel.replaceChildren(el('label', {}, ['Transparence de la photo ', fade]), el('div', { className: 'tools' }, [button('Fermer', () => { close(); scene.view('free'); })]));
      }));
    }
    panel.replaceChildren(el('p', { textContent: p.label }), big, el('div', { className: 'tools' }, tools));
  };
  scene = makeScene(canvas, data, open);
  slider.oninput = () => { close(); scene.setTime(slider.value / 100); };
  const view = name => () => { close(); scene.view(name); };
  root.append(
    el('div', { className: 'stage3d' }, [canvas, overlay]),
    el('div', { className: 'tools' }, [
      button('▶ Rejouer l’accident', () => { close(); scene.view('free'); scene.play(t => { slider.value = t * 100; }); }),
      button('Vue libre', view('free')), button('Vue du dessus', view('top')),
      button('Vue conducteur A', view('A')), button('Vue conducteur B', view('B')),
      button('+', () => scene.zoom(0.8)), button('−', () => scene.zoom(1.25))
    ]),
    el('label', { className: 'timeline' }, ['Avant ← choc → après', slider]),
    panel
  );
  return open;
}
