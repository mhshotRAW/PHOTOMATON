'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const wait = ms => new Promise(r => setTimeout(r, ms));
const CW = 600, CH = 450; // tamaño de cada foto (4:3)

const state = {
  n: 3, timer: 3, style: 'clasico', filter: 'normal', color: '#c42a47',
  photos: [], slots: [], stream: null, source: 'camera', stripCanvas: null
};

/* ---------- Navegación ---------- */
function show(id, anim) {
  if (id !== 'camera') stopCam();
  $$('.screen').forEach(s => s.classList.remove('active', 'anim-iris', 'anim-tray', 'anim-fade'));
  const el = $('#' + id);
  el.classList.add('active');
  if (anim) el.classList.add(anim);
  if (id === 'camera') startCam();
  window.scrollTo(0, 0);
}

$$('[data-go]').forEach(b => b.addEventListener('click', () => {
  const to = b.dataset.go;
  if (to === 'camera') { state.source = 'camera'; show('camera', 'anim-iris'); }
  else if (to === 'upload') { state.source = 'upload'; renderSlots(); show('upload', 'anim-tray'); }
  else show(to, 'anim-fade');
}));

/* ---------- Entrada y salida ---------- */
const booth = $('#booth'), enterBtn = $('#enter');
enterBtn.addEventListener('click', () => {
  enterBtn.disabled = true;
  booth.classList.add('open');
  setTimeout(() => booth.classList.add('zoom'), 900);
  setTimeout(() => {
    show('menu', 'anim-fade');
    booth.classList.remove('open', 'zoom');
    enterBtn.disabled = false;
  }, 1900);
});
$('#exit').addEventListener('click', () => show('intro', 'anim-fade'));

/* ---------- Selectores (botones segmentados) ---------- */
function syncSeg() {
  $$('.seg').forEach(seg => {
    const g = seg.dataset.group;
    [...seg.children].forEach(b => b.classList.toggle('on', String(state[g]) === b.dataset.v));
  });
}
$$('.seg button').forEach(b => b.addEventListener('click', () => {
  const g = b.parentElement.dataset.group;
  state[g] = (g === 'n' || g === 'timer') ? +b.dataset.v : b.dataset.v;
  syncSeg();
  if (g === 'n') { renderSlots(); updateUploadBtn(); }
  if (g === 'style' || g === 'filter') drawPreview();
}));
$('#color').addEventListener('input', e => {
  state.color = e.target.value; state.style = 'color'; syncSeg(); drawPreview();
});
syncSeg();

/* ---------- Cámara ---------- */
const video = $('#video'), count = $('#count'), flash = $('#flash');
async function startCam() {
  $('#camMsg').textContent = '';
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false
    });
    video.srcObject = state.stream;
  } catch (e) {
    $('#camMsg').textContent = 'No se pudo usar la cámara. Permite el acceso o usa "Subir fotos".';
  }
}
function stopCam() {
  if (state.stream) { state.stream.getTracks().forEach(t => t.stop()); state.stream = null; }
}
function grab() {
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const x = c.getContext('2d');
  const vw = video.videoWidth, vh = video.videoHeight;
  let sw = vw, sh = vw * 3 / 4;
  if (sh > vh) { sh = vh; sw = vh * 4 / 3; }
  x.translate(CW, 0); x.scale(-1, 1); // efecto espejo
  x.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, CW, CH);
  return c;
}
$('#start').addEventListener('click', async () => {
  if (!state.stream) return;
  const btn = $('#start'); btn.disabled = true;
  state.photos = [];
  for (let i = 0; i < state.n; i++) {
    $('#progress').textContent = `Foto ${i + 1} de ${state.n}`;
    for (let s = state.timer; s > 0; s--) {
      count.textContent = s;
      count.classList.remove('pop'); void count.offsetWidth; count.classList.add('pop');
      await wait(1000);
    }
    count.textContent = '';
    flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
    state.photos.push(grab());
    await wait(700);
  }
  $('#progress').textContent = '';
  btn.disabled = false;
  goResult();
});

/* ---------- Subir fotos ---------- */
function drawSlot(s, x) {
  x.fillStyle = '#000'; x.fillRect(0, 0, CW, CH);
  x.save();
  x.translate(CW / 2 + s.ox, CH / 2 + s.oy);
  x.rotate(s.rot * Math.PI / 2);
  const odd = s.rot % 2 !== 0;
  const rw = odd ? s.img.height : s.img.width, rh = odd ? s.img.width : s.img.height;
  const k = Math.max(CW / rw, CH / rh) * s.zoom;
  x.scale(k, k);
  x.drawImage(s.img, -s.img.width / 2, -s.img.height / 2);
  x.restore();
}
function refreshSlotCanvas(s) {
  if (!s.canvas) { s.canvas = document.createElement('canvas'); s.canvas.width = CW; s.canvas.height = CH; }
  drawSlot(s, s.canvas.getContext('2d'));
}
function renderSlots() {
  const grid = $('#slots'); grid.innerHTML = '';
  for (let i = 0; i < state.n; i++) {
    const b = document.createElement('button');
    b.className = 'slot'; b.type = 'button';
    const s = state.slots[i];
    if (s) {
      b.classList.add('full');
      const im = document.createElement('img');
      im.src = s.canvas.toDataURL('image/jpeg', .6); im.alt = `Foto ${i + 1}`;
      b.appendChild(im);
      b.addEventListener('click', () => openEditor(i));
    } else {
      b.textContent = `+ Foto ${i + 1}`;
      b.addEventListener('click', () => $('#file').click());
    }
    grid.appendChild(b);
  }
  updateUploadBtn();
}
function updateUploadBtn() {
  let ok = true;
  for (let i = 0; i < state.n; i++) if (!state.slots[i]) ok = false;
  $('#goResultUp').disabled = !ok;
}
function loadImg(file) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im); im.onerror = rej;
    im.src = URL.createObjectURL(file);
  });
}
$('#pick').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', async e => {
  for (const f of e.target.files) {
    let i = -1;
    for (let k = 0; k < state.n; k++) if (!state.slots[k]) { i = k; break; }
    if (i < 0) break;
    try {
      const s = { img: await loadImg(f), rot: 0, zoom: 1, ox: 0, oy: 0 };
      refreshSlotCanvas(s); state.slots[i] = s;
    } catch (_) { /* archivo no válido */ }
  }
  e.target.value = '';
  renderSlots();
});
$('#clear').addEventListener('click', () => { state.slots = []; renderSlots(); });
$('#goResultUp').addEventListener('click', () => {
  state.photos = state.slots.slice(0, state.n).map(s => s.canvas);
  goResult();
});

/* ---------- Editor (rencuadrar / girar) ---------- */
const ed = $('#editor'), edc = $('#edCanvas'), edx = edc.getContext('2d');
let cur = null, curIdx = -1, drag = null;
function openEditor(i) {
  curIdx = i; cur = { ...state.slots[i] };
  $('#zoom').value = cur.zoom;
  ed.showModal(); drawSlot(cur, edx);
}
edc.addEventListener('pointerdown', e => {
  drag = { x: e.clientX, y: e.clientY, ox: cur.ox, oy: cur.oy };
  edc.setPointerCapture(e.pointerId);
});
edc.addEventListener('pointermove', e => {
  if (!drag) return;
  const k = CW / edc.getBoundingClientRect().width;
  cur.ox = drag.ox + (e.clientX - drag.x) * k;
  cur.oy = drag.oy + (e.clientY - drag.y) * k;
  drawSlot(cur, edx);
});
edc.addEventListener('pointerup', () => { drag = null; });
$('#zoom').addEventListener('input', e => { cur.zoom = +e.target.value; drawSlot(cur, edx); });
$('#rotL').addEventListener('click', () => { cur.rot = (cur.rot + 3) % 4; cur.ox = cur.oy = 0; drawSlot(cur, edx); });
$('#rotR').addEventListener('click', () => { cur.rot = (cur.rot + 1) % 4; cur.ox = cur.oy = 0; drawSlot(cur, edx); });
$('#edCancel').addEventListener('click', () => ed.close());
$('#edOk').addEventListener('click', () => {
  const s = state.slots[curIdx];
  Object.assign(s, { rot: cur.rot, zoom: cur.zoom, ox: cur.ox, oy: cur.oy });
  refreshSlotCanvas(s); ed.close(); renderSlots();
});

/* ---------- Tira ---------- */
function inkFor(hex) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 140 ? '#14182a' : '#f2f4f8';
}
function applyFilter(x, px, py, w, h, f) {
  if (f === 'normal') return;
  const d = x.getImageData(px, py, w, h), a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i], g = a[i + 1], b = a[i + 2];
    if (f === 'bn') { a[i] = a[i + 1] = a[i + 2] = .299 * r + .587 * g + .114 * b; }
    else {
      a[i] = Math.min(255, .393 * r + .769 * g + .189 * b);
      a[i + 1] = Math.min(255, .349 * r + .686 * g + .168 * b);
      a[i + 2] = Math.min(255, .272 * r + .534 * g + .131 * b);
    }
  }
  x.putImageData(d, px, py);
}
function drawStamp(x, cx, cy, ink) {
  const text = 'FOTOMATÓN ONLINE ★ FOTOMATÓN ONLINE ★ ';
  x.save(); x.translate(cx, cy); x.rotate(-0.2);
  x.strokeStyle = ink; x.fillStyle = ink; x.globalAlpha = .85;
  x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 54, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 1.5; x.beginPath(); x.arc(0, 0, 36, 0, Math.PI * 2); x.stroke();
  x.font = 'bold 11px Outfit, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const step = (Math.PI * 2) / text.length;
  for (let i = 0; i < text.length; i++) {
    x.save(); x.rotate(i * step); x.translate(0, -45); x.fillText(text[i], 0, 0); x.restore();
  }
  x.font = '14px "Bowlby One", Impact, sans-serif'; x.fillText('GRATIS', 0, 0);
  x.restore();
}
function renderStrip() {
  const n = state.photos.length, M = 44, G = 26, FOOT = 130;
  const W = CW + M * 2, H = M + n * CH + (n - 1) * G + FOOT;
  const themes = {
    clasico: { bg: '#fbfbfb', ink: '#14182a' },
    noche: { bg: '#121420', ink: '#f2f4f8' },
    retro: { bg: '#e9dcc0', ink: '#4a3524' },
    color: { bg: state.color, ink: inkFor(state.color) }
  };
  const t = themes[state.style];
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = t.bg; x.fillRect(0, 0, W, H);
  state.photos.forEach((p, i) => {
    const y = M + i * (CH + G);
    x.drawImage(p, M, y);
    applyFilter(x, M, y, CW, CH, state.filter);
  });
  // Solo la fecha + sello de la web
  const date = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  x.fillStyle = t.ink; x.textBaseline = 'middle'; x.textAlign = 'left';
  x.font = '38px "Bowlby One", Impact, sans-serif';
  x.fillText(date, M, H - FOOT / 2 + 4);
  drawStamp(x, W - M - 56, H - FOOT / 2 + 4, t.ink);
  return c;
}
function drawPreview() {
  if (!state.photos.length) return;
  state.stripCanvas = renderStrip();
  const box = $('#stripbox'); box.innerHTML = ''; box.appendChild(state.stripCanvas);
}
async function goResult() {
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  stopCam();
  syncSeg(); drawPreview(); show('result', 'anim-fade');
}
$('#retake').addEventListener('click', () => {
  if (state.source === 'upload') { renderSlots(); show('upload', 'anim-fade'); }
  else show('camera', 'anim-iris');
});

/* ---------- Salida y compartir ---------- */
$('#print').addEventListener('click', () => {
  show('done');
  $('#ready').hidden = true; $('#doneActions').hidden = true;
  const img = $('#stripImg'); img.classList.remove('out');
  state.stripCanvas.toBlob(blob => {
    state.blob = blob;
    const url = URL.createObjectURL(blob);
    $('#download').href = url;
    img.onload = () => {
      void img.offsetWidth; img.classList.add('out');
      setTimeout(() => { $('#ready').hidden = false; $('#doneActions').hidden = false; }, 2700);
    };
    img.src = url;
  }, 'image/png');
});

const pageUrl = encodeURIComponent(location.href.split('#')[0]);
const shareText = encodeURIComponent('Mi tira de fotomatón 📸 Hazte la tuya gratis');
$('#shWa').href = `https://wa.me/?text=${shareText}%20${pageUrl}`;
$('#shX').href = `https://twitter.com/intent/tweet?text=${shareText}&url=${pageUrl}`;
$('#shFb').href = `https://www.facebook.com/sharer/sharer.php?u=${pageUrl}`;
$('#shCopy').addEventListener('click', async e => {
  try { await navigator.clipboard.writeText(location.href); e.target.textContent = '¡Copiado!'; }
  catch (_) { e.target.textContent = 'No se pudo copiar'; }
  setTimeout(() => { e.target.textContent = 'Copiar enlace'; }, 1800);
});
if (navigator.share) {
  $('#nativeShare').hidden = false;
  $('#nativeShare').addEventListener('click', async () => {
    const data = { text: 'Mi tira de fotomatón 📸 Hazte la tuya gratis', url: location.href };
    try {
      const file = new File([state.blob], 'fotomaton.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) data.files = [file];
      await navigator.share(data);
    } catch (_) { /* cancelado */ }
  });
}
