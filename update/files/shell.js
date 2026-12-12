// ============================================================
// WinOS shell: window manager, desktop, taskbar, start menu,
// first-run setup, lock screen, screensaver, power and downloads.
// ============================================================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const wins = new Map();
let seq = 0, z = 100, activeWin = null;
const layer = $('#windows');
let sessionActive = false;   // signed in and unlocked
let saverOn = false;
let lastActivity = Date.now();

// ---------- global UI helpers (used by apps too) ----------
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2400);
}

function modalOpen(html, onClick, onKey) {
  const m = $('#modal');
  m.innerHTML = html;
  m.classList.remove('hidden');
  const inp = $('.di', m);
  if (inp) { inp.focus(); inp.select(); inp.onkeydown = e => onKey(e, inp); }
  m.onclick = e => onClick(e, close);
  function close() { m.classList.add('hidden'); m.innerHTML = ''; m.onclick = null; }
  return close;
}

function askText(label, value, cb) {
  const close = modalOpen(`<div class="dlg"><div class="dt">${esc(label)}</div>
      <input class="di" type="text" value="${esc(value)}">
      <div class="dbtns"><button data-r="cancel">Cancel</button><button data-r="ok" class="pri">OK</button></div></div>`,
    (e, close) => {
      const r = e.target.dataset.r;
      if (r === 'ok') { const v = $('#modal .di').value.trim(); close(); cb(v); }
      else if (r === 'cancel' || e.target.id === 'modal') close();
    },
    (e, inp) => {
      if (e.key === 'Enter') { const v = inp.value.trim(); close(); cb(v); }
      if (e.key === 'Escape') close();
    });
  return close;
}
function showMessage(title, text) {
  modalOpen(`<div class="dlg"><div class="dt">${esc(title)}</div><div class="dmsg">${esc(text)}</div>
      <div class="dbtns"><button data-r="ok" class="pri">OK</button></div></div>`,
    (e, close) => { if (e.target.dataset.r === 'ok' || e.target.id === 'modal') close(); },
    () => {});
}

function showCtx(x, y, items) {
  const c = $('#ctx');
  c.innerHTML = items.map((it, i) => it === '-'
    ? '<div class="sep"></div>'
    : `<div class="mi" data-i="${i}">${esc(it.label)}</div>`).join('');
  c.style.left = Math.min(x, innerWidth - 220) + 'px';
  c.style.top = Math.min(y, innerHeight - items.length * 32 - 60) + 'px';
  c.classList.remove('hidden');
  c.onclick = e => {
    const mi = e.target.closest('.mi');
    hideCtx();
    if (mi) items[+mi.dataset.i].fn();
  };
}
function hideCtx() { $('#ctx').classList.add('hidden'); }

// ---------- window manager ----------
function openApp(id, data = {}) {
  const app = APPS[id];
  if (!app) return null;
  if (app.launch) return app.launch();
  if (app.single) {
    const ex = [...wins.values()].find(w => w.app === id);
    if (ex) { focusWin(ex); return ex; }
  }
  const n = ++seq;
  const count = wins.size;
  const el = document.createElement('div');
  el.className = 'win';
  el.style.width = app.size[0] + 'px';
  el.style.height = app.size[1] + 'px';
  el.style.left = (70 + (count * 32) % 320) + 'px';
  el.style.top = (30 + (count * 32) % 200) + 'px';
  el.innerHTML = `<div class="tb"><div class="ttl"><span class="wic">${ICON(app.icon, 16)}</span><span class="t">${esc(app.name)}</span></div>
    <div class="ctl"><button data-a="min" title="Minimize">${ICON('min', 14)}</button><button data-a="max" title="Maximize">${ICON('max', 14)}</button><button data-a="close" class="x" title="Close">${ICON('close', 14)}</button></div></div>
    <div class="body"></div><div class="rz"></div>`;
  layer.appendChild(el);

  const btn = document.createElement('button');
  btn.className = 'tbtn';
  btn.innerHTML = ICON(app.icon, 20);
  btn.title = app.name;
  btn.onclick = () => taskbarClick(w);
  btn.oncontextmenu = e => { e.preventDefault(); showAppMenu(e.clientX, e.clientY, id); };
  $('#taskItems').appendChild(btn);

  const pid = K.proc.spawn(id, app.name, app.mem || 40);
  const w = { id: n, pid, app: id, el, btn, min: false, max: false, saved: null, data, cleanups: [], refresh: null };
  w.api = {
    data, pid,
    setTitle(t) { el.querySelector('.t').textContent = t; btn.title = t; },
    close() { closeWin(w); },
    onClose(fn) { w.cleanups.push(fn); },
    open: openApp,
    get refresh() { return w.refresh; },
    set refresh(fn) { w.refresh = fn; }
  };
  wins.set(n, w);

  el.addEventListener('pointerdown', () => focusWin(w));
  el.querySelector('.ctl').onclick = e => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'min') minimize(w);
    if (a === 'max') toggleMax(w);
    if (a === 'close') closeWin(w);
  };
  el.querySelector('.tb').addEventListener('dblclick', e => { if (!e.target.closest('button')) toggleMax(w); });
  el.querySelector('.tb').addEventListener('pointerdown', e => {
    if (e.target.closest('button') || w.max) return;
    const sx = e.clientX, sy = e.clientY, ox = el.offsetLeft, oy = el.offsetTop;
    const mv = ev => {
      el.style.left = Math.max(-200, ox + ev.clientX - sx) + 'px';
      el.style.top = Math.max(0, oy + ev.clientY - sy) + 'px';
    };
    const up = ev => {
      removeEventListener('pointermove', mv);
      removeEventListener('pointerup', up);
      if (typeof snapOnDrop === 'function') snapOnDrop(w, ev);
    };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', up);
  });
  el.querySelector('.rz').addEventListener('pointerdown', e => {
    if (w.max) return;
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY, ow = el.offsetWidth, oh = el.offsetHeight;
    const mv = ev => {
      el.style.width = Math.max(280, ow + ev.clientX - sx) + 'px';
      el.style.height = Math.max(180, oh + ev.clientY - sy) + 'px';
    };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', up);
  });

  renderIntoWindow(w);
  focusWin(w);
  return w;
}

// Apps render inside a guard: a crash shows a "stopped working" panel instead of taking down the desktop
function renderIntoWindow(w) {
  const body = w.el.querySelector('.body');
  const app = APPS[w.app];
  body.innerHTML = '';
  try {
    app.render(body, w.api);
  } catch (err) {
    K.log('error', 'app', `${app.name} stopped working: ${err.message}`);
    body.innerHTML = `<div class="crash">
        <div class="crash-ic">${ICON('warn', 36)}</div>
        <div class="crash-t">${esc(app.name)} stopped working</div>
        <div class="muted">The error was logged in the Event Viewer.</div>
        <div class="dbtns"><button data-c="restart" class="pri">Restart app</button><button data-c="close">Close</button></div></div>`;
    body.onclick = e => {
      const c = e.target.dataset.c;
      if (c === 'restart') { body.onclick = null; renderIntoWindow(w); }
      if (c === 'close') closeWin(w);
    };
  }
}

function focusWin(w) {
  if (w.min) { w.min = false; w.el.style.display = 'flex'; }
  w.el.style.zIndex = ++z;
  activeWin = w;
  renderTaskbarState();
}
function minimize(w) {
  w.min = true;
  w.el.style.display = 'none';
  K.proc.suspend(w.pid, true);
  if (activeWin === w) activeWin = null;
  renderTaskbarState();
}
function toggleMax(w) {
  if (w.max) {
    Object.assign(w.el.style, w.saved);
    w.max = false;
  } else {
    w.saved = { left: w.el.style.left, top: w.el.style.top, width: w.el.style.width, height: w.el.style.height };
    Object.assign(w.el.style, { left: '0px', top: '0px', width: '100%', height: '100%' });
    w.max = true;
  }
  focusWin(w);
}
function taskbarClick(w) {
  if (w.min) { K.proc.suspend(w.pid, false); focusWin(w); }
  else if (w === activeWin) minimize(w);
  else focusWin(w);
}
function closeWin(w) {
  w.cleanups.forEach(fn => { try { fn(); } catch {} });
  w.el.remove();
  w.btn.remove();
  wins.delete(w.id);
  K.proc.kill(w.pid);
  if (activeWin === w) activeWin = null;
  renderTaskbarState();
}
function renderTaskbarState() {
  for (const w of wins.values()) {
    w.btn.classList.toggle('active', w === activeWin);
    w.btn.classList.toggle('minimized', w.min);
  }
}
function refreshAllViews() {
  renderDesktop();
  for (const w of wins.values()) if (w.refresh) { try { w.refresh(); } catch (e) { K.log('error', 'ui', e.message); } }
}

// ---------- desktop ----------
function renderDesktop() {
  const desk = $('#desktop');
  desk.innerHTML = '';
  // Desktop shows the apps pinned to the desktop, in the order they were pinned
  K.s.settings.desktopPins.forEach(id => {
    const app = APPS[id];
    if (app) addIcon(desk, app.icon, app.name, () => openApp(id), id);
  });
  const d = K.fs.get(['Desktop']);
  if (d) {
    for (const [n, node] of Object.entries(d.children)) {
      addIcon(desk, fileIconName(n, node), n, () =>
        node.type === 'dir' ? openApp('explorer', { path: ['Desktop', n] }) : openFile(['Desktop', n]));
    }
  }
}
function addIcon(parent, icon, name, onOpen, appId) {
  const el = document.createElement('div');
  el.className = 'icon';
  el.innerHTML = `<span class="ic">${ICON(icon, 36)}</span><span class="lb">${esc(name)}</span>`;
  el.onclick = e => { e.stopPropagation(); $$('.icon.sel').forEach(x => x.classList.remove('sel')); el.classList.add('sel'); };
  el.ondblclick = onOpen;
  if (appId) el.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); showAppMenu(e.clientX, e.clientY, appId); };
  parent.appendChild(el);
}
// Pinning: any app can be pinned to the taskbar and/or the desktop
function togglePin(list, id) {
  const arr = K.s.settings[list];
  const i = arr.indexOf(id);
  if (i === -1) arr.push(id); else arr.splice(i, 1);
  K.save();
  renderTaskbarPinned();
  renderDesktop();
  toast(`${i === -1 ? 'Pinned' : 'Unpinned'} ${APPS[id].name}`);
}
function showAppMenu(x, y, id) {
  const s = K.s.settings;
  const tb = s.taskbarPins.includes(id), dk = s.desktopPins.includes(id);
  showCtx(x, y, [
    { label: 'Open', fn: () => openApp(id) },
    '-',
    { label: tb ? 'Unpin from taskbar' : 'Pin to taskbar', fn: () => togglePin('taskbarPins', id) },
    { label: dk ? 'Unpin from desktop' : 'Pin to desktop', fn: () => togglePin('desktopPins', id) }
  ]);
}

function desktopMenu(e) {
  e.preventDefault();
  showCtx(e.clientX, e.clientY, [
    { label: 'New folder', fn: () => {
      const d = K.fs.get(['Desktop']);
      askText('Folder name', K.fs.unique(d, 'New folder'), v => { if (v) { const r = K.fs.mkdir(['Desktop', v]); if (!r.ok) toast(r.error); } });
    } },
    { label: 'New text file', fn: () => {
      const d = K.fs.get(['Desktop']);
      askText('File name', K.fs.unique(d, 'New Text Document.txt'), v => { if (v) { const r = K.fs.write(['Desktop', v], ''); if (!r.ok) toast(r.error); } });
    } },
    '-',
    { label: 'Refresh', fn: refreshAllViews },
    { label: 'New sticky note', fn: () => openApp('notes') },
    { label: 'Open Game Library', fn: () => openApp('library') },
    { label: 'Personalize', fn: () => openApp('settings') },
    { label: 'Lock', fn: lockScreen }
  ]);
}

// ---------- start menu and taskbar ----------
function toggleStart(force) {
  const s = $('#start');
  const open = force ?? !s.classList.contains('open');
  s.classList.toggle('open', open);
  if (open) {
    $('#startSearch').value = '';
    renderStart('');
    setTimeout(() => $('#startSearch').focus(), 0);
  } else {
    $('#powerMenu').classList.add('hidden');
  }
}
function renderStart(filter) {
  const f = filter.trim().toLowerCase();
  const list = Object.keys(APPS).filter(id => !APPS[id].hidden && (!f || APPS[id].name.toLowerCase().includes(f)));
  $('#pinned').innerHTML = list.map(id =>
    `<button class="tile" data-app="${id}"><span class="tic">${ICON(APPS[id].icon, 28)}</span><span>${esc(APPS[id].name)}</span></button>`
  ).join('') || '<div class="none">No apps match your search.</div>';
  const name = K.sec.user() || 'User';
  $('#startUser').textContent = name;
  $('#userAv').textContent = name[0].toUpperCase();
}
function renderTaskbarPinned() {
  const pins = K.s.settings.taskbarPins.filter(id => APPS[id]);
  $('#tbPinned').innerHTML = pins.map(id =>
    `<button class="tbtn" data-app="${id}" title="${APPS[id].name}">${ICON(APPS[id].icon, 20)}</button>`).join('');
}
function tickClock() {
  const d = new Date();
  const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  $('#tClock').textContent = t;
  $('#tDate').textContent = d.toLocaleDateString();
  $('#lClock').textContent = t;
  $('#lDate').textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

// ---------- setup (first run), lock screen, sign-in ----------
function showSetup() {
  $('#setup').classList.remove('hidden');
  $('#lock').classList.add('hidden');
  $('#suUser').focus();
}
function setupError(msg) { $('#suErr').textContent = msg; }
async function submitSetup() {
  const username = $('#suUser').value.trim();
  const password = $('#suPass').value;
  const confirm = $('#suPass2').value;
  const email = $('#suEmail').value.trim();
  const dob = $('#suDob').value;
  if (!username) return setupError('Enter a user name.');
  if (password.length < 4) return setupError('Password must be at least 4 characters.');
  if (password !== confirm) return setupError('The passwords do not match.');
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setupError('That email address does not look right (or leave it empty).');
  if (!dob) return setupError('Enter your date of birth.');
  if (new Date(dob) > new Date()) return setupError('Date of birth cannot be in the future.');
  await K.auth.create({ username, email, dob, password });
  K.log('info', 'setup', 'First-run setup completed');
  $('#setup').classList.add('hidden');
  startSession(true);
}
function lockScreen() {
  if (!K.auth.exists()) return;
  sessionActive = false;
  hideSaver();
  toggleStart(false);
  hideCtx();
  $('#lName').textContent = K.sec.user();
  $('#lAv').textContent = (K.sec.user()[0] || 'U').toUpperCase();
  $('#lPass').value = '';
  $('#lErr').textContent = '';
  $('#lock').classList.remove('hidden');
  setTimeout(() => $('#lPass').focus(), 0);
}
async function unlock() {
  const pw = $('#lPass').value;
  if (!pw) return;
  if (await K.auth.check(pw)) {
    $('#lock').classList.add('hidden');
    K.log('info', 'auth', 'Sign-in successful');
    if (!sessionStarted) startSession(false); else sessionActive = true;
  } else {
    $('#lErr').textContent = 'The password is incorrect. Try again.';
    $('#lPass').value = '';
    K.log('warn', 'auth', 'Failed sign-in attempt');
    $('#lPass').focus();
  }
}
let sessionStarted = false;
function startSession(firstTime) {
  sessionStarted = true;
  sessionActive = true;
  $('#boot').classList.add('hidden');
  $('#lock').classList.add('hidden');
  renderStart('');
  if (firstTime) toast(`Welcome, ${K.sec.user()}`);
  K.s.settings.startup.forEach(id => { if (APPS[id]) openApp(id); });
}
function signOut() {
  [...wins.values()].forEach(closeWin);
  sessionStarted = false;
  lockScreen();
}
function bootSequence() {
  $('#boot').classList.remove('hidden');
  setTimeout(() => {
    $('#boot').classList.add('hidden');
    if (K.auth.exists()) lockScreen(); else showSetup();
  }, 2400);
}

// ---------- screensaver (idle timer) ----------
function markActive() {
  lastActivity = Date.now();
  if (saverOn) { hideSaver(); lockScreen(); }
}
function showSaver() {
  saverOn = true;
  $('#saver').classList.remove('hidden');
}
function hideSaver() {
  saverOn = false;
  $('#saver').classList.add('hidden');
}
function moveSaverClock() {
  const d = new Date();
  $('#saverTime').textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  $('#saverDate').textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const el = $('#saverBox');
  el.style.left = (10 + Math.random() * 70) + '%';
  el.style.top = (10 + Math.random() * 70) + '%';
}
function checkIdle() {
  if (!sessionActive || saverOn || !K.auth.exists()) return;
  const mins = K.s.settings.screensaver;
  if (!mins) return;
  if (Date.now() - lastActivity >= mins * 60000) {
    showSaver();
    moveSaverClock();
  }
}

// ---------- fullscreen ----------
async function setFullscreen(on) {
  K.s.settings.fullscreen = !!on;
  K.save();
  if (window.winos && window.winos.setFullscreen) await window.winos.setFullscreen(!!on);
  else toast('Full screen is available in the WinOS desktop app. Use F11 in the browser.');
  $('#fsChk') && ($('#fsChk').checked = !!on);
}

// ---------- downloads from the browser ----------
function listenForDownloads() {
  if (!window.winos) return;
  window.winos.onDownload(async d => {
    if (window.downloadGate && !(await window.downloadGate(d))) return;
    const saved = await K.fs.saveDownload(d.name, d.dataUrl, d.mime);
    toast(`Downloaded ${saved} to WinOS Downloads`);
    refreshAllViews();
  });
  window.winos.onDownloadFailed(d => toast(`Download of ${d.name} failed (${d.state}).`));
  window.winos.onFullscreenChange(on => { K.s.settings.fullscreen = on; K.save(); });
}

// ---------- wallpaper ----------
// Presets are w1-w3 (gradients). "custom" shows a picture from Pictures or Downloads.
async function applyWallpaper() {
  const el = $('#wallpaper'), s = K.s.settings;
  if (s.wallpaper === 'custom' && s.wallpaperPath) {
    const node = K.fs.get(s.wallpaperPath);
    if (node && node.type === 'file') {
      const url = await K.fs.read(node);
      if (url && /^data:image/.test(url)) {
        el.className = 'custom';
        el.style.backgroundImage = `url("${url}")`;
        return;
      }
    }
    toast('That wallpaper picture was deleted. Using the default.');
    s.wallpaper = 'w1'; s.wallpaperPath = null; K.save();
  }
  el.style.backgroundImage = '';
  el.className = s.wallpaper === 'w1' ? '' : s.wallpaper;
}
function openWallpaperPicker() {
  const files = [];
  for (const f of ['Pictures', 'Downloads']) {
    const d = K.fs.get([f]);
    if (!d) continue;
    for (const n of Object.keys(d.children)) {
      if (d.children[n].type === 'file' && MEDIA_IMG.test(n)) files.push([f, n]);
    }
  }
  const grid = files.length
    ? files.map(([f, n], i) => `<button class="wp-item" data-pick="${i}" title="${esc(f + ' / ' + n)}">
        <div class="wp-th" data-th="${i}"></div><span>${esc(n)}</span></button>`).join('')
    : '<div class="muted">No pictures yet. Take a screenshot with F5, or download an image, and it will appear here.</div>';
  const close = modalOpen(`<div class="dlg" style="width:600px"><div class="dt">Choose a wallpaper</div>
      <div class="wp-grid">${grid}</div>
      <div class="dbtns"><button data-r="cancel">Cancel</button></div></div>`,
    (e, close) => {
      if (e.target.id === 'modal' || e.target.dataset.r === 'cancel') return close();
      const b = e.target.closest('[data-pick]');
      if (!b) return;
      const [f, n] = files[+b.dataset.pick];
      K.s.settings.wallpaper = 'custom';
      K.s.settings.wallpaperPath = [f, n];
      K.save();
      close();
      applyWallpaper();
      toast('Wallpaper changed');
    },
    () => {});
  // Thumbnails load after the dialog is open
  files.forEach(([f, n], i) => {
    K.fs.read(K.fs.get([f, n])).then(u => {
      const th = document.querySelector(`[data-th="${i}"]`);
      if (th && u && /^data:image/.test(u)) th.style.backgroundImage = `url("${u}")`;
    });
  });
  return close;
}

// ---------- boot ----------
K.load();
K.start();
document.body.classList.toggle('light', K.s.settings.theme === 'light');
applyWallpaper();
$$('[data-icon]').forEach(e => { e.innerHTML = ICON(e.dataset.icon, +e.dataset.size || 18); });
renderDesktop();
renderTaskbarPinned();
renderStart('');
tickClock();
setInterval(tickClock, 1000);
K.subscribe(refreshAllViews);
listenForDownloads();
if (window.winos && K.s.settings.fullscreen) setFullscreen(true);

$('#startBtn').onclick = e => { e.stopPropagation(); toggleStart(); };
$('#startSearch').oninput = e => renderStart(e.target.value);
$('#tbSearch').onfocus = () => { toggleStart(true); };
$('#tbSearch').oninput = e => { toggleStart(true); $('#startSearch').value = e.target.value; renderStart(e.target.value); };
$('#pinned').onclick = e => {
  const b = e.target.closest('[data-app]');
  if (b) { openApp(b.dataset.app); toggleStart(false); }
};
$('#tbPinned').oncontextmenu = e => {
  const b = e.target.closest('[data-app]');
  if (!b) return;
  e.preventDefault();
  showAppMenu(e.clientX, e.clientY, b.dataset.app);
};
$('#pinned').oncontextmenu = e => {
  const b = e.target.closest('[data-app]');
  if (!b) return;
  e.preventDefault();
  showAppMenu(e.clientX, e.clientY, b.dataset.app);
};
$('#tbPinned').onclick = e => {
  const b = e.target.closest('[data-app]');
  if (b) openApp(b.dataset.app);
};
$('#powerBtn').onclick = e => { e.stopPropagation(); $('#powerMenu').classList.toggle('hidden'); };
$('#powerMenu').onclick = e => {
  const p = e.target.closest('[data-p]')?.dataset.p;
  $('#powerMenu').classList.add('hidden');
  if (p === 'lock') { toggleStart(false); lockScreen(); }
  if (p === 'signout') { toggleStart(false); signOut(); }
  if (p === 'restart') location.reload();
  if (p === 'shutdown') { toggleStart(false); $('#off').classList.remove('hidden'); }
};
$('#off').onclick = () => location.reload();
$('#showDesk').onclick = () => [...wins.values()].forEach(w => { if (!w.min) minimize(w); });
$('#desktop').addEventListener('contextmenu', desktopMenu);
$('#wallpaper').addEventListener('contextmenu', desktopMenu);
$('#desktop').addEventListener('click', e => { if (!e.target.closest('.icon')) $$('.icon.sel').forEach(x => x.classList.remove('sel')); });

$('#lPass').onkeydown = e => { if (e.key === 'Enter') unlock(); };
$('#lBtn').onclick = unlock;
$('#lockOff').onclick = () => $('#off').classList.remove('hidden');
$('#suBtn').onclick = submitSetup;
$('#suDob').max = new Date().toISOString().slice(0, 10);
$('#setup').onkeydown = e => { if (e.key === 'Enter') submitSetup(); };

$('#saver').addEventListener('pointermove', markActive);
$('#saver').addEventListener('pointerdown', markActive);
addEventListener('pointerdown', () => { if (saverOn) markActive(); else lastActivity = Date.now(); });
addEventListener('pointermove', () => { if (!saverOn) lastActivity = Date.now(); });
addEventListener('wheel', () => { if (!saverOn) lastActivity = Date.now(); }, { passive: true });
addEventListener('keydown', e => {
  if (saverOn) { e.preventDefault(); markActive(); return; }
  lastActivity = Date.now();
});
setInterval(checkIdle, 5000);
setInterval(() => { if (saverOn) moveSaverClock(); }, 30000);

document.addEventListener('mousedown', e => {
  if (!e.target.closest('#ctx')) hideCtx();
  if (!e.target.closest('#start, #startBtn, #tbSearch, #powerMenu, #powerBtn')) toggleStart(false);
});
addEventListener('keydown', e => {
  if (e.key === 'Escape') { toggleStart(false); hideCtx(); }
  if (e.ctrlKey && e.key === 'Escape') { e.preventDefault(); toggleStart(); }
  if (e.altKey && e.key === 'F4' && activeWin) { e.preventDefault(); closeWin(activeWin); }
  if (e.key === 'F11') { e.preventDefault(); setFullscreen(!K.s.settings.fullscreen); }
  // F5 = screenshot, F6 = start or stop screen recording. Both stop the browser from reloading.
  // In the desktop app, F5 and F6 arrive through hotkey() below, even when a Google page has focus.
  // This fallback only runs in a plain browser.
  if (!window.winos && (e.key === 'F5' || e.key === 'F6')) { e.preventDefault(); hotkey(e.key); }
  if (e.key === 'l' && (e.metaKey || e.ctrlKey) && sessionActive) { e.preventDefault(); lockScreen(); }
});
addEventListener('keyup', e => { if (e.key === 'Meta' && sessionActive) toggleStart(); });

function hotkey(key) {
  if (!sessionActive) return;
  if (key === 'F5') { toast('Taking screenshot...'); takeScreenshot(); }
  if (key === 'F6') toggleRecording();
}
if (window.winos && window.winos.onHotkey) window.winos.onHotkey(hotkey);
setInterval(updateNightLight, 30000);
updateNightLight();
bootSequence();
