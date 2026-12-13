// ============================================================
// WinOS extras, batch 2 (features 1-12, 15, 16, 19):
//  1 Taskbar at top or bottom          9  Wallpapers: pick one or a slideshow
//  2 Window opacity (title-bar menu)  10  Focus timer (Pomodoro)
//  3 Always on top (title-bar menu)   11  Screen time (per app, per day)
//  4 Snap presets (title-bar menu)    12  Undo: delete, move, rename, copy/paste (Ctrl+Z)
//  5 Workspaces (save and reopen)     15  Converter: length, weight, temperature, currency
//  6 Desktop clock widget             16  Clipboard history (pin items, kept after restart)
//  7 Hot corners                      19  Window peek (hover a taskbar button)
//  8 Quick actions panel (tray button)
// Loaded after explorer-plus.js. Everything is per computer, not per profile.
// ============================================================
(() => {
  const KEY = 'winos-plus';
  const ST_KEY = 'winos-screentime';
  const DEF = { tbTop: false, night: false, dim: 100, clock: false, corners: true,
    wall: { mode: 'default', idx: 0 }, workspaces: {}, clips: [], timer: { mins: 25 }, rates: null };
  let P = Object.assign({}, DEF);
  try { P = Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const saveP = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} };
  const dayKey = d => d.toISOString().slice(0, 10);
  const $q = s => document.querySelector(s);

  // ---------- styles ----------
  const css = document.createElement('style');
  css.textContent = `
    .wp-clock{position:fixed;top:24px;right:24px;z-index:50;padding:12px 18px;border-radius:14px;background:rgba(20,20,20,.5);
      backdrop-filter:blur(12px);color:#fff;text-align:right;font-family:"Segoe UI",sans-serif;pointer-events:none}
    .wp-clock .t{font-size:44px;font-weight:300;line-height:1}
    .wp-clock .d{font-size:13px;opacity:.85;margin-top:4px}
    .wp-pop{position:fixed;z-index:9500;background:#262626;color:#fff;border-radius:14px;padding:12px;box-shadow:0 10px 30px rgba(0,0,0,.45);
      font:13px "Segoe UI",sans-serif;width:320px;max-height:70vh;overflow:auto}
    .wp-pop .wp-h{font-weight:600;font-size:14px;margin-bottom:8px}
    .wp-pop button{display:block;width:100%;text-align:left;background:none;border:0;color:inherit;padding:7px 8px;border-radius:6px;cursor:pointer;font:inherit}
    .wp-pop button:hover{background:rgba(255,255,255,.1)}
    .wp-pop .wp-row{display:flex;align-items:center;justify-content:space-between;padding:6px 8px;gap:10px}
    .wp-pop .wp-sep{border-top:1px solid rgba(255,255,255,.12);margin:8px 0}
    .wp-tg{width:44px!important;height:24px;border-radius:12px;background:#555!important;position:relative;padding:0!important;display:inline-block!important;width:auto!important}
    .wp-tg.on{background:#0078d4!important}
    .wp-tg::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:left .15s}
    .wp-tg.on::after{left:23px}
    .wp-timer{position:fixed;right:24px;bottom:70px;z-index:9400;padding:14px;border-radius:14px;background:#1f1f1f;color:#fff;
      box-shadow:0 8px 24px rgba(0,0,0,.4);font-family:"Segoe UI",sans-serif;min-width:230px}
    .wp-timer .t{font-size:34px;font-variant-numeric:tabular-nums;margin-bottom:8px}
    .wp-timer button{background:#333;color:#fff;border:0;border-radius:6px;padding:6px 10px;margin:2px;cursor:pointer;font:inherit}
    .wp-timer button:hover{background:#444}
    .wp-peek{position:fixed;z-index:9600;width:240px;padding:8px;border-radius:10px;background:rgba(30,30,30,.94);color:#fff;
      box-shadow:0 8px 24px rgba(0,0,0,.4);font:12px "Segoe UI",sans-serif;pointer-events:none}
    .wp-peek .pv{width:224px;height:126px;overflow:hidden;border-radius:6px;position:relative;background:#000;margin-top:6px}
    .wp-bar{height:8px;border-radius:4px;background:#0078d4;margin-top:4px}
    #wpNight{position:fixed;inset:0;z-index:99989;pointer-events:none;background:rgb(255,160,60);mix-blend-mode:multiply;opacity:.25;display:none}
    #wpDim{position:fixed;inset:0;z-index:99990;pointer-events:none;background:#000;opacity:0}
    body.wp-tbtop #taskbar{top:0!important;bottom:auto!important}
    body.wp-tbtop #start{top:52px!important;bottom:auto!important}`;
  document.head.appendChild(css);

  // ---------- overlays: night light, brightness, clock ----------
  const night = document.createElement('div'); night.id = 'wpNight'; document.body.appendChild(night);
  const dim = document.createElement('div'); dim.id = 'wpDim'; document.body.appendChild(dim);
  const clockEl = document.createElement('div');
  clockEl.className = 'wp-clock';
  clockEl.innerHTML = '<div class="t"></div><div class="d"></div>';
  document.body.appendChild(clockEl);

  function tickClock() {
    const n = new Date();
    clockEl.querySelector('.t').textContent = n.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    clockEl.querySelector('.d').textContent = n.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  }
  setInterval(tickClock, 1000); tickClock();

  // Applies every saved setting to the screen
  function applyAll() {
    document.body.classList.toggle('wp-tbtop', !!P.tbTop);
    night.style.display = P.night ? 'block' : 'none';
    dim.style.opacity = String(1 - P.dim / 100);
    clockEl.style.display = P.clock ? 'block' : 'none';
    saveP();
  }

  // ---------- 1 taskbar position is handled by applyAll; 8 quick actions panel ----------
  let qa = null;
  function closePops() { if (qa) { qa.remove(); qa = null; } }
  function toggleQA() {
    if (qa) return closePops();
    closePops();
    qa = document.createElement('div');
    qa.className = 'wp-pop';
    qa.style.right = '12px'; qa.style.bottom = (document.querySelector('#taskbar') ? document.querySelector('#taskbar').offsetHeight + 10 : 60) + 'px';
    qa.innerHTML = qaHtml();
    document.body.appendChild(qa);
    qa.onclick = onQA;
    qa.oninput = e => { if (e.target.dataset.k === 'dim') { P.dim = +e.target.value; applyAll(); } };
  }
  const tog = (k, label, on) => `<div class="wp-row"><span>${label}</span><button class="wp-tg ${on ? 'on' : ''}" data-tg="${k}"></button></div>`;
  function qaHtml() {
    return `<div class="wp-h">Quick actions</div>
      ${tog('tbTop', 'Taskbar at top', P.tbTop)}
      ${tog('night', 'Night light', P.night)}
      <div class="wp-row"><span>Brightness</span><input type="range" min="40" max="100" value="${P.dim}" data-k="dim"></div>
      ${tog('clock', 'Desktop clock', P.clock)}
      ${tog('corners', 'Hot corners', P.corners)}
      <div class="wp-sep"></div>
      <button data-a="timer">Focus timer</button>
      <button data-a="screen">Screen time</button>
      <button data-a="clips">Clipboard history</button>
      <button data-a="walls">Wallpapers and slideshow</button>
      <button data-a="converter">Converter</button>
      <div class="wp-sep"></div>
      <button data-a="ws-save">Save workspace (all open windows)</button>
      ${Object.keys(P.workspaces).map(n => `<button data-ws="${esc(n)}">Open workspace: ${esc(n)}</button>`).join('')}`;
  }
  function onQA(e) {
    const tg = e.target.closest('[data-tg]');
    if (tg) {
      const k = tg.dataset.tg;
      P[k] = !P[k];
      applyAll();
      qa.innerHTML = qaHtml();
      return;
    }
    const ws = e.target.closest('[data-ws]');
    if (ws) { closePops(); return openWorkspace(ws.dataset.ws); }
    const a = e.target.closest('[data-a]');
    if (!a) return;
    const act = a.dataset.a;
    closePops();
    if (act === 'timer') toggleTimer(true);
    if (act === 'screen') openApp('screentime');
    if (act === 'clips') openClips();
    if (act === 'walls') openWalls();
    if (act === 'converter') openApp('converter');
    if (act === 'ws-save') askText('Workspace name', 'Work', n => saveWorkspace(n));
  }
  // Click outside a pop-up closes it
  document.addEventListener('mousedown', e => {
    if (qa && !qa.contains(e.target) && !e.target.closest('#wpQaBtn')) closePops();
    if (clipPop && !clipPop.contains(e.target)) { clipPop.remove(); clipPop = null; }
    if (wallPop && !wallPop.contains(e.target)) { wallPop.remove(); wallPop = null; }
  }, true);

  // Quick actions button in the tray, before the "Show desktop" button
  const qaBtn = document.createElement('button');
  qaBtn.id = 'wpQaBtn';
  qaBtn.title = 'Quick actions';
  qaBtn.style.cssText = 'background:none;border:0;color:inherit;cursor:pointer;font-size:12px;padding:0 6px';
  qaBtn.textContent = '⚡';
  qaBtn.onclick = toggleQA;
  const showDesk = document.querySelector('#showDesk');
  if (showDesk) showDesk.parentElement.insertBefore(qaBtn, showDesk);

  // ---------- 6 clock, 1 taskbar, brightness and night light are applied on start ----------
  applyAll();

  // ---------- 7 hot corners ----------
  let cornerHit = null, cornerTimer = null;
  document.addEventListener('mousemove', e => {
    if (!P.corners || !sessionActive) return;
    const x = e.clientX, y = e.clientY, W = innerWidth, H = innerHeight, m = 2;
    const c = y <= m && x <= m ? 'tl' : y <= m && x >= W - m ? 'tr'
      : y >= H - m && x <= m ? 'bl' : y >= H - m && x >= W - m ? 'br' : null;
    if (c === cornerHit) return;
    clearTimeout(cornerTimer);
    cornerHit = c;
    if (c) cornerTimer = setTimeout(() => runCorner(c), 350);
  });
  function runCorner(c) {
    if (c === 'tl') { const b = $q('#showDesk'); if (b) b.click(); }
    if (c === 'tr') toggleQA();
    if (c === 'bl') { const b = $q('#startBtn'); if (b) b.click(); }
    if (c === 'br') toggleTimer(true);
  }

  // ---------- 2, 3, 4 title-bar menu: opacity, always on top, snap ----------
  const taskbarH = () => (document.querySelector('#taskbar') ? document.querySelector('#taskbar').offsetHeight : 48);
  function applyPin(w) { if (w.el.dataset.pin === '1') w.el.style.zIndex = '9000'; }
  function setOp(w, v) { w.el.style.opacity = String(v); w.el.dataset.op = String(v); }
  function snap(w, where) {
    const th = taskbarH(), top = P.tbTop ? th : 0;
    const W = innerWidth, H = innerHeight - th;
    const boxes = {
      left: [0, 0, W / 2, H], right: [W / 2, 0, W / 2, H], full: [0, 0, W, H],
      tl: [0, 0, W / 2, H / 2], tr: [W / 2, 0, W / 2, H / 2],
      bl: [0, H / 2, W / 2, H / 2], br: [W / 2, H / 2, W / 2, H / 2]
    };
    const [x, y, w2, h2] = boxes[where];
    w.el.style.left = x + 'px';
    w.el.style.top = (y + top) + 'px';
    w.el.style.width = w2 + 'px';
    w.el.style.height = h2 + 'px';
  }
  const origFocusWin = focusWin;
  focusWin = function (w) { const r = origFocusWin(w); if (w && w.el) applyPin(w); return r; };

  document.addEventListener('contextmenu', e => {
    const tb = e.target.closest && e.target.closest('.win > .tb');
    if (!tb || e.target.closest('.ctl')) return;
    const w = [...wins.values()].find(x => x.el.contains(tb));
    if (!w) return;
    e.preventDefault();
    e.stopPropagation();
    const pinned = w.el.dataset.pin === '1';
    showCtx(e.clientX, e.clientY, [
      { label: (pinned ? '✓ ' : '') + 'Always on top', fn: () => { w.el.dataset.pin = pinned ? '0' : '1'; applyPin(w); } },
      '-',
      { label: 'Opacity 100%', fn: () => setOp(w, 1) },
      { label: 'Opacity 90%', fn: () => setOp(w, 0.9) },
      { label: 'Opacity 75%', fn: () => setOp(w, 0.75) },
      { label: 'Opacity 50%', fn: () => setOp(w, 0.5) },
      '-',
      { label: 'Snap to left half', fn: () => snap(w, 'left') },
      { label: 'Snap to right half', fn: () => snap(w, 'right') },
      { label: 'Maximise', fn: () => snap(w, 'full') },
      { label: 'Top left', fn: () => snap(w, 'tl') },
      { label: 'Top right', fn: () => snap(w, 'tr') },
      { label: 'Bottom left', fn: () => snap(w, 'bl') },
      { label: 'Bottom right', fn: () => snap(w, 'br') },
      '-',
      { label: 'Close', fn: () => closeWin(w) }
    ]);
  }, true);

  // ---------- 5 workspaces ----------
  function saveWorkspace(name) {
    if (!name) return;
    const list = [...wins.values()].filter(w => !w.min).map(w => ({
      app: w.app, l: parseInt(w.el.style.left) || 0, t: parseInt(w.el.style.top) || 0,
      w: parseInt(w.el.style.width) || 400, h: parseInt(w.el.style.height) || 300
    }));
    if (!list.length) return toast('Open some windows first.');
    P.workspaces[name] = list;
    saveP();
    toast(`Saved workspace "${name}" with ${list.length} window(s)`);
  }
  function openWorkspace(name) {
    const list = P.workspaces[name];
    if (!list) return toast('That workspace no longer exists.');
    for (const it of list) {
      const w = openApp(it.app);
      if (w && w.el) {
        w.el.style.left = it.l + 'px'; w.el.style.top = it.t + 'px';
        w.el.style.width = it.w + 'px'; w.el.style.height = it.h + 'px';
      }
    }
    toast(`Opened workspace "${name}"`);
  }

  // ---------- 10 focus timer ----------
  let timerEl = null, tLeft = P.timer.mins * 60, tRunning = false, tIv = null;
  const fmt = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  function updateTimer() { if (timerEl) timerEl.querySelector('.t').textContent = fmt(tLeft); }
  function toggleTimer(open) {
    if (timerEl && !open) { timerEl.remove(); timerEl = null; return; }
    if (timerEl) return;
    timerEl = document.createElement('div');
    timerEl.className = 'wp-timer';
    timerEl.innerHTML = `<div class="wp-h" style="font-weight:600;margin-bottom:6px">Focus timer</div><div class="t"></div>
      <div><button data-c="go">${tRunning ? 'Pause' : 'Start'}</button><button data-c="reset">Reset</button>
      <button data-c="25">25 min</button><button data-c="50">50 min</button><button data-c="close">Close</button></div>`;
    timerEl.onclick = e => {
      const c = e.target.dataset.c;
      if (!c) return;
      if (c === 'go') tStart(!tRunning);
      if (c === 'reset') { tRunning = false; clearInterval(tIv); tLeft = P.timer.mins * 60; }
      if (c === '25' || c === '50') { P.timer.mins = +c; saveP(); tRunning = false; clearInterval(tIv); tLeft = +c * 60; }
      if (c === 'close') return toggleTimer(false);
      timerEl.querySelector('[data-c="go"]').textContent = tRunning ? 'Pause' : 'Start';
      updateTimer();
    };
    document.body.appendChild(timerEl);
    updateTimer();
  }
  function tStart(on) {
    tRunning = on;
    clearInterval(tIv);
    if (on) {
      tIv = setInterval(() => {
        tLeft--;
        if (tLeft <= 0) {
          tLeft = 0; tRunning = false; clearInterval(tIv);
          toast('Focus session finished. Time for a break.');
        }
        updateTimer();
      }, 1000);
    }
    if (timerEl) timerEl.querySelector('[data-c="go"]').textContent = on ? 'Pause' : 'Start';
    updateTimer();
  }

  // ---------- 11 screen time ----------
  function stLoad() { try { return JSON.parse(localStorage.getItem(ST_KEY) || '{}'); } catch (e) { return {}; } }
  setInterval(() => {
    if (!sessionActive || !activeWin || document.hidden) return;
    const d = stLoad();
    const day = dayKey(new Date());
    d[day] = d[day] || {};
    d[day][activeWin.app] = (d[day][activeWin.app] || 0) + 5;
    const keep = new Set([...Array(14)].map((_, i) => dayKey(new Date(Date.now() - i * 864e5))));
    for (const k of Object.keys(d)) if (!keep.has(k)) delete d[k];
    try { localStorage.setItem(ST_KEY, JSON.stringify(d)); } catch (e) {}
  }, 5000);

  APPS.screentime = {
    name: 'Screen time', icon: 'clock', size: [460, 480], mem: 40,
    render(body) {
      const d = stLoad();
      const day = dayKey(new Date());
      const label = id => (APPS[id] ? APPS[id].name : id);
      const mins = s => (s >= 3600 ? Math.floor(s / 3600) + 'h ' : '') + Math.floor((s % 3600) / 60) + 'm';
      const today = Object.entries(d[day] || {}).sort((a, b) => b[1] - a[1]);
      const weekTotals = {};
      for (let i = 0; i < 7; i++) {
        const k = dayKey(new Date(Date.now() - i * 864e5));
        for (const [app, s] of Object.entries(d[k] || {})) weekTotals[app] = (weekTotals[app] || 0) + s;
      }
      const max = Math.max(1, ...today.map(x => x[1]));
      const rows = today.length ? today.map(([app, s]) => `
        <div style="margin:8px 0"><div style="display:flex;justify-content:space-between"><span>${esc(label(app))}</span><span>${mins(s)}</span></div>
        <div class="wp-bar" style="width:${Math.round(100 * s / max)}%"></div></div>`).join('')
        : '<div class="muted">Nothing yet today. Open an app and use it.</div>';
      const week = Object.entries(weekTotals).sort((a, b) => b[1] - a[1]).slice(0, 6)
        .map(([app, s]) => `<div style="display:flex;justify-content:space-between;margin:3px 0"><span>${esc(label(app))}</span><span>${mins(s)}</span></div>`).join('');
      body.innerHTML = `<div style="padding:14px;font:13px 'Segoe UI',sans-serif">
        <div style="font-size:16px;font-weight:600">Today</div>${rows}
        <div style="font-size:16px;font-weight:600;margin-top:14px">Last 7 days</div>${week || '<div class="muted">No data yet.</div>'}
        <div class="muted" style="margin-top:12px;font-size:11px">Time counts while a window is open and in front.</div></div>`;
    }
  };

  // ---------- 12 undo ----------
  const undoStack = [];
  let batch = null;
  const pushUndo = (label, fn) => { undoStack.push({ label, fn }); if (undoStack.length > 40) undoStack.shift(); };

  const oRemove = K.fs.remove, oMove = K.fs.move, oRename = K.fs.rename;
  const oWrite = K.fs.write, oMkdir = K.fs.mkdir, oWriteBig = K.fs.writeBig;

  K.fs.remove = function (p) {
    const name = p[p.length - 1], from = p.slice(0, -1), node = K.fs.get(p);
    const r = oRemove.call(K.fs, p);
    if (r && r.ok) pushUndo(`Delete "${name}"`, () => {
      const i = K.s.recycle.findIndex(it => it.name === name && it.node === node);
      return i < 0 ? { ok: false, error: 'It is no longer in the Recycle Bin.' } : K.fs.restore(i);
    });
    return r;
  };
  K.fs.move = function (src, destDir) {
    const name = src[src.length - 1], from = src.slice(0, -1);
    const r = oMove.call(K.fs, src, destDir);
    if (r && r.ok) pushUndo(`Move "${name}"`, () => {
      const back = oMove.call(K.fs, [...destDir, r.name], from);
      if (!back || !back.ok) return back;
      if (back.name !== name) return oRename.call(K.fs, [...from, back.name], name);
      return back;
    });
    return r;
  };
  K.fs.rename = function (p, newName) {
    const old = p[p.length - 1], dir = p.slice(0, -1);
    const r = oRename.call(K.fs, p, newName);
    if (r && r.ok) pushUndo(`Rename to "${newName}"`, () => oRename.call(K.fs, [...dir, newName], old));
    return r;
  };
  // Records new files and folders made while a paste is running, so the whole paste can be undone
  const recordNew = p => { if (batch) batch.push(p); };
  K.fs.write = function (p, c) { const existed = !!K.fs.get(p); const r = oWrite.call(K.fs, p, c); if (r && r.ok && !existed) recordNew(p); return r; };
  K.fs.mkdir = function (p) { const existed = !!K.fs.get(p); const r = oMkdir.call(K.fs, p); if (r && r.ok && !existed) recordNew(p); return r; };
  K.fs.writeBig = async function (p, url, mime) { const existed = !!K.fs.get(p); const r = await oWriteBig.call(K.fs, p, url, mime); if (r && r.ok && !existed) recordNew(p); return r; };

  window.wpBatchStart = () => { batch = []; return batch; };
  window.wpBatchEnd = (b, label) => {
    batch = null;
    if (!b || !b.length) return;
    pushUndo(label, () => {
      let n = 0;
      for (const p of b.slice().reverse()) { const r = K.fs.remove(p); if (r && r.ok) n++; }
      return { ok: n > 0, error: 'Nothing left to undo.' };
    });
  };

  document.addEventListener('keydown', e => {
    if (!sessionActive) return;
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
    if (e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
    const item = undoStack.pop();
    if (!item) return;
    e.preventDefault();
    let r;
    try { r = item.fn(); } catch (err) { r = { ok: false, error: err.message }; }
    toast(r && r.ok === false ? `Could not undo: ${r.error || 'unknown error'}` : `Undid: ${item.label}`);
    [...wins.values()].forEach(w => { if (w.refresh) w.refresh(); });
  }, true);

  // ---------- 15 converter ----------
  const UNITS = {
    length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254 },
    weight: { kg: 1, g: 0.001, lb: 0.45359237, oz: 0.0283495 }
  };
  const DEF_RATES = { USD: 1, EUR: 0.92, GBP: 0.79, SAR: 3.75, AED: 3.67, EGP: 48.5, JPY: 150 };
  const rates = () => P.rates || DEF_RATES;
  APPS.converter = {
    name: 'Converter', icon: 'calc', size: [380, 440], mem: 40,
    render(body) {
      body.innerHTML = `<div style="padding:14px;font:13px 'Segoe UI',sans-serif">
        <select data-k="cat" style="width:100%;margin-bottom:10px">
          <option value="length">Length</option><option value="weight">Weight</option>
          <option value="temp">Temperature</option><option value="currency">Currency (your rates)</option></select>
        <input data-k="val" type="number" value="1" style="width:100%;margin-bottom:10px">
        <div style="display:flex;gap:8px;align-items:center"><select data-k="from" style="flex:1"></select><span>to</span><select data-k="to" style="flex:1"></select></div>
        <div data-k="out" style="font-size:22px;margin:16px 0"></div>
        <details data-k="rates-box"><summary>Edit currency rates (per 1 USD)</summary><div data-k="rates" style="margin-top:8px"></div></details>
        <div class="muted" style="font-size:11px">Currency rates are the ones you enter here. They are not live.</div></div>`;
      const $c = s => body.querySelector(`[data-k="${s}"]`);
      const opts = keys => keys.map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join('');
      const unitsFor = cat => cat === 'temp' ? ['C', 'F', 'K'] : cat === 'currency' ? Object.keys(rates()) : Object.keys(UNITS[cat]);
      function fillUnits() {
        const cat = $c('cat').value, u = unitsFor(cat);
        $c('from').innerHTML = opts(u);
        $c('to').innerHTML = opts(u);
        if (u.length > 1) $c('to').value = u[1];
        $c('rates-box').style.display = cat === 'currency' ? 'block' : 'none';
        $c('rates').innerHTML = Object.keys(rates()).map(k => `<div style="display:flex;justify-content:space-between;margin:4px 0"><span>${k}</span>
          <input data-rate="${k}" type="number" step="0.0001" value="${rates()[k]}" style="width:120px"></div>`).join('');
        calc();
      }
      function toC(v, u) { return u === 'C' ? v : u === 'F' ? (v - 32) * 5 / 9 : v - 273.15; }
      function fromC(v, u) { return u === 'C' ? v : u === 'F' ? v * 9 / 5 + 32 : v + 273.15; }
      function calc() {
        const cat = $c('cat').value, v = parseFloat($c('val').value), f = $c('from').value, t = $c('to').value;
        if (isNaN(v)) { $c('out').textContent = ''; return; }
        let res;
        if (cat === 'temp') res = fromC(toC(v, f), t);
        else if (cat === 'currency') res = v / rates()[f] * rates()[t];
        else res = v * UNITS[cat][f] / UNITS[cat][t];
        const digits = Math.abs(res) >= 1000 ? 0 : Math.abs(res) >= 1 ? 2 : 6;
        $c('out').textContent = `${Number(res.toFixed(digits)).toLocaleString()} ${t}`;
      }
      body.addEventListener('input', e => {
        if (e.target.dataset.rate) {
          const r = Object.assign({}, rates()); r[e.target.dataset.rate] = parseFloat(e.target.value) || 1;
          P.rates = r; saveP();
        }
        calc();
      });
      $c('cat').onchange = fillUnits;
      $c('from').onchange = calc;
      $c('to').onchange = calc;
      $c('val').oninput = calc;
      fillUnits();
    }
  };

  // ---------- 16 clipboard history ----------
  function addClip(t) {
    t = String(t || '').trim();
    if (!t) return;
    const pinned = P.clips.filter(c => c.pin && c.text !== t);
    const rest = P.clips.filter(c => !c.pin && c.text !== t);
    P.clips = [{ text: t, pin: false }, ...rest.slice(0, 24)].concat(pinned);
    saveP();
  }
  document.addEventListener('copy', () => {
    const el = document.activeElement;
    let t = '';
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && el.selectionStart != null) {
      t = el.value.substring(el.selectionStart, el.selectionEnd);
    } else {
      t = String(window.getSelection ? window.getSelection() : '');
    }
    addClip(t);
  }, true);

  let clipPop = null;
  function openClips() {
    if (clipPop) { clipPop.remove(); clipPop = null; return; }
    clipPop = document.createElement('div');
    clipPop.className = 'wp-pop';
    clipPop.style.right = '12px'; clipPop.style.bottom = '60px';
    const draw = () => {
      clipPop.innerHTML = `<div class="wp-h">Clipboard history</div>` + (P.clips.length ? P.clips.map((c, i) => `
        <div class="wp-row" style="align-items:flex-start"><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer" data-copy="${i}" title="Copy again">${c.pin ? '📌 ' : ''}${esc(c.text.slice(0, 70))}</span>
        <button data-pin="${i}" style="width:auto;padding:2px 6px">${c.pin ? 'Unpin' : 'Pin'}</button>
        <button data-del="${i}" style="width:auto;padding:2px 6px">✕</button></div>`).join('')
        : '<div class="muted">Copy some text and it will show up here.</div>');
    };
    draw();
    clipPop.onclick = e => {
      const i = +(e.target.dataset.copy || e.target.dataset.pin || e.target.dataset.del);
      if (e.target.dataset.copy != null) {
        const t = P.clips[i].text;
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => toast('Copied'), () => toast('Could not copy'));
        return;
      }
      if (e.target.dataset.pin != null) P.clips[i].pin = !P.clips[i].pin;
      if (e.target.dataset.del != null) P.clips.splice(i, 1);
      saveP();
      draw();
    };
    document.body.appendChild(clipPop);
  }

  // ---------- 9 wallpapers and slideshow ----------
  const GRADS = [
    'linear-gradient(135deg,#0f2027,#2c5364)',
    'linear-gradient(135deg,#1a2a6c,#b21f1f,#fdbb2d)',
    'linear-gradient(135deg,#134e5e,#71b280)',
    'linear-gradient(135deg,#360033,#0b8793)',
    'linear-gradient(135deg,#232526,#414345)',
    'linear-gradient(135deg,#ff9a9e,#fad0c4)'
  ];
  let wallPop = null;
  function applyWall() {
    const el = document.querySelector('#wallpaper');
    if (!el) return;
    el.style.background = P.wall.mode === 'default' ? '' : GRADS[P.wall.idx % GRADS.length];
  }
  setInterval(() => {
    if (P.wall.mode !== 'slideshow') return;
    P.wall.idx = (P.wall.idx + 1) % GRADS.length;
    applyWall(); saveP();
  }, 10 * 60 * 1000);
  function openWalls() {
    if (wallPop) { wallPop.remove(); wallPop = null; return; }
    wallPop = document.createElement('div');
    wallPop.className = 'wp-pop';
    wallPop.style.right = '12px'; wallPop.style.bottom = '60px';
    const draw = () => {
      wallPop.innerHTML = `<div class="wp-h">Wallpapers</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
        ${GRADS.map((g, i) => `<button data-i="${i}" title="Use this" style="width:70px;height:44px;border-radius:8px;padding:0;background:${g}"></button>`).join('')}</div>
        <button data-d="default">Use the normal wallpaper</button>
        <div class="wp-row"><span>Slideshow (changes every 10 minutes)</span><button class="wp-tg ${P.wall.mode === 'slideshow' ? 'on' : ''}" data-s="1"></button></div>`;
    };
    draw();
    wallPop.onclick = e => {
      if (e.target.dataset.i != null) { P.wall.mode = 'preset'; P.wall.idx = +e.target.dataset.i; }
      if (e.target.dataset.d) { P.wall.mode = 'default'; }
      if (e.target.dataset.s) { P.wall.mode = P.wall.mode === 'slideshow' ? 'preset' : 'slideshow'; }
      applyWall(); saveP(); draw();
    };
    document.body.appendChild(wallPop);
  }
  applyWall();

  // ---------- 19 window peek ----------
  let peekEl = null, peekTimer = null;
  function hidePeek() { clearTimeout(peekTimer); if (peekEl) { peekEl.remove(); peekEl = null; } }
  function showPeek(btn, w) {
    hidePeek();
    peekEl = document.createElement('div');
    peekEl.className = 'wp-peek';
    const title = w.el.querySelector('.t') ? w.el.querySelector('.t').textContent : (APPS[w.app] ? APPS[w.app].name : w.app);
    peekEl.innerHTML = `<div style="font-weight:600">${esc(title)}</div><div class="pv"></div>`;
    const pv = peekEl.querySelector('.pv');
    const srcW = w.el.offsetWidth || 800, srcH = w.el.offsetHeight || 600;
    const s = Math.min(224 / srcW, 126 / srcH);
    const copy = w.el.cloneNode(true);
    copy.querySelectorAll('iframe, webview, video, audio').forEach(x => x.remove());   // no reloading media in previews
    copy.style.cssText = `position:absolute;left:0;top:0;display:block;width:${srcW}px;height:${srcH}px;` +
      `transform:scale(${s});transform-origin:0 0;pointer-events:none;opacity:1;z-index:1`;
    pv.appendChild(copy);
    document.body.appendChild(peekEl);
    const r = btn.getBoundingClientRect(), ph = peekEl.offsetHeight;
    const below = r.top < innerHeight / 2;
    peekEl.style.left = Math.max(8, Math.min(r.left + r.width / 2 - 120, innerWidth - 248)) + 'px';
    peekEl.style.top = (below ? r.bottom + 8 : r.top - ph - 8) + 'px';
  }
  document.addEventListener('mouseover', e => {
    const btn = e.target.closest && e.target.closest('#taskItems .tbtn, #tbPinned .tbtn');
    if (!btn) return;
    const w = [...wins.values()].find(x => x.btn === btn);
    clearTimeout(peekTimer);
    if (!w || w.min) return hidePeek();
    peekTimer = setTimeout(() => showPeek(btn, w), 350);
  });
  document.addEventListener('mouseout', e => {
    if (e.target.closest && e.target.closest('#taskItems .tbtn, #tbPinned .tbtn')) hidePeek();
  });
  document.addEventListener('mousedown', hidePeek, true);
})();
