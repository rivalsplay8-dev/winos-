// ============================================================
// WinOS system layer: 15 visible and 15 background improvements.
// Loaded after shell.js. It extends the shell through its global functions.
// ============================================================
(() => {
  // ---------- styles (injected here so index.html stays small) ----------
  const style = document.createElement('style');
  style.textContent = `
    .win.anim-in{animation:winIn .18s ease-out}
    @keyframes winIn{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}
    body.nomotion *,body.nomotion *::before,body.nomotion *::after{animation:none!important;transition:none!important}
    @media (prefers-reduced-motion: reduce){.win.anim-in{animation:none}}
    body.calm{--panel:#202330}
    body.calm.light{--panel:#f5f6f9}
    body.calm #taskbar,body.calm #start,body.calm #powerMenu,body.calm #ctx,body.calm .sysfly{backdrop-filter:none}
    #taskbar{transition:transform .2s ease}
    body.autohide #taskbar{transform:translateY(calc(100% - 3px))}
    body.autohide #taskbar:hover,body.autohide #taskbar:focus-within{transform:none}
    .row.sel{background:rgba(47,125,225,.28)!important}
    .sysbtn{width:auto;height:36px;border:0;background:transparent;padding:0 6px;border-radius:6px;display:inline-flex;align-items:center;gap:4px;justify-content:center;color:inherit;cursor:pointer}
    .sysbtn:hover{background:var(--hover)}
    .sysfly{position:fixed;background:var(--panel);backdrop-filter:blur(24px);border:1px solid var(--border);border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.45);z-index:9700;padding:14px;width:320px;max-height:70vh;overflow:auto}
    .sysfly h5{margin:0 0 10px;font-size:13px}
    .qs-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .qs-tile{border:1px solid var(--border);background:var(--hover);border-radius:10px;padding:10px;text-align:left}
    .qs-tile.on{background:var(--accent);color:#fff;border-color:var(--accent)}
    .notif{padding:8px 4px;border-bottom:1px solid var(--border);font-size:12px}
    .notif .t{color:var(--muted);font-size:11px;margin-top:2px}
    .cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;font-size:12px}
    .cal .d{padding:5px 0;border-radius:6px}
    .cal .d.today{background:var(--accent);color:#fff}
    .cal .h{color:var(--muted);font-size:11px}
    .cal .o{opacity:.35}
    #switcher{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);background:var(--panel);backdrop-filter:blur(24px);border:1px solid var(--border);border-radius:14px;padding:14px;display:flex;gap:12px;z-index:11500;box-shadow:0 20px 50px rgba(0,0,0,.5);max-width:92vw;overflow:auto}
    .sw-item{width:150px;padding:14px 8px;border-radius:10px;border:2px solid transparent;background:var(--hover);display:flex;flex-direction:column;gap:8px;align-items:center;font-size:12px;text-align:center}
    .sw-item.on{border-color:var(--accent)}
    .sw-item svg{color:var(--accent)}
    .rp-row{display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)}
    #recentRow{display:none;flex-wrap:wrap;gap:6px;margin:4px 0 8px;align-items:center}
    .rec-h{width:100%;font-size:12px;color:var(--muted)}
    .rbtn{display:flex;align-items:center;gap:6px;padding:6px 10px;border:0;background:var(--hover);border-radius:8px}
    .rbtn svg{color:var(--accent)}
    .bgvid{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
    #lockBg{position:absolute;inset:0;z-index:-1;background-size:cover;background-position:center;pointer-events:none;overflow:hidden}
    #lockBg::after{content:'';position:absolute;inset:0;background:rgba(0,0,0,.35)}
    .dragghost{position:fixed;pointer-events:none;background:var(--panel);border:1px solid var(--border);border-radius:6px;padding:4px 8px;font-size:12px;z-index:12000}
    .row.dropz{outline:2px solid var(--accent);background:rgba(47,125,225,.2)!important}
    .mv-list{max-height:360px;overflow:auto;display:flex;flex-direction:column;gap:4px;margin:6px 0}
    .mv-item{justify-content:flex-start;text-align:left}
  `;
  document.head.appendChild(style);

  const ACCENTS = ['#2f7de1', '#e0457b', '#16a34a', '#f59e0b', '#8b5cf6', '#14b8a6'];
  const notes = [];
  const perf = { fps: 60, stalls: 0 };
  let storageWarned = false, restoredOnce = false;

  // ---------- 1. Colours, effects and taskbar settings ----------
  function applySystemSettings() {
    const s = K.s.settings;
    if (s.accent) document.documentElement.style.setProperty('--accent', s.accent);
    document.body.classList.toggle('calm', !!s.calm);
    document.body.classList.toggle('autohide', !!s.autohide);
    // Follow the operating system's reduce-motion preference the first time
    if (s.nomotion === undefined && matchMedia('(prefers-reduced-motion: reduce)').matches) s.nomotion = true;
    document.body.classList.toggle('nomotion', !!s.nomotion);
  }
  function sysSetting(key, val) {
    const s = K.s.settings;
    if (key === 'accent') { s.accent = val; document.documentElement.style.setProperty('--accent', val); }
    else if (key === 'calm') { s.calm = !!val; document.body.classList.toggle('calm', s.calm); }
    else if (key === 'nomotion') { s.nomotion = !!val; document.body.classList.toggle('nomotion', s.nomotion); }
    else if (key === 'autohide') { s.autohide = !!val; document.body.classList.toggle('autohide', s.autohide); }
    else if (key === 'recent') { s.recent = !!val; renderRecent(''); }
    K.save();
  }
  function systemSettingsHTML() {
    const s = K.s.settings, acc = s.accent || ACCENTS[0];
    return `<h3>${ICON('wallpaper', 16)} Colours and effects</h3>
      <div class="opt"><label>Accent colour</label>${ACCENTS.map(c =>
        `<span class="swatch" data-accent="${c}" title="${c}" style="background:${c};${acc === c ? 'border-color:#fff' : ''}"></span>`).join('')}</div>
      <div class="opt"><label>Reduce transparency</label><input type="checkbox" data-sys="calm" ${s.calm ? 'checked' : ''}><span class="muted">Solid panels instead of frosted glass</span></div>
      <div class="opt"><label>Reduce motion</label><input type="checkbox" data-sys="nomotion" ${s.nomotion ? 'checked' : ''}><span class="muted">Turns off animations</span></div>
      <h3>${ICON('shield', 16)} Taskbar and Start</h3>
      <div class="opt"><label>Hide taskbar until hovered</label><input type="checkbox" data-sys="autohide" ${s.autohide ? 'checked' : ''}></div>
      <div class="opt"><label>Show recent apps in Start</label><input type="checkbox" data-sys="recent" ${s.recent !== false ? 'checked' : ''}></div>
      <h3>${ICON('lock', 16)} Lock screen</h3>
      <div class="opt"><label>Lock screen picture or video</label><button data-sysa="picklock">Choose…</button><span class="muted">${s.lockPath ? esc(s.lockPath.join(' / ')) : 'Default'}</span></div>
      <h3>${ICON('info', 16)} Maintenance</h3>
      <div class="opt"><button data-a="diag">Export diagnostics</button><span class="muted">Saved to Downloads. Account details are never included.</span></div>
      <div class="opt"><button data-a="snaps">Restore points</button><span class="muted">A snapshot is saved every 30 minutes.</span></div>`;
  }
  window.systemSettingsHTML = systemSettingsHTML;
  window.sysSetting = sysSetting;

  // ---------- 2. Notification centre ----------
  const _toast = toast;
  toast = function (msg) {
    _toast(msg);
    notes.unshift({ msg: String(msg), t: new Date() });
    if (notes.length > 50) notes.length = 50;
    updateBell();
  };
  function updateBell() { const c = document.getElementById('bellCount'); if (c) c.textContent = notes.length ? String(notes.length) : ''; }

  // ---------- flyouts (tray panels) ----------
  let fly = null;
  function closeFly() { if (fly) { fly.remove(); fly = null; } }
  function openFly(html, bottom = 58, right = 8, kind = '') {
    closeFly();
    fly = document.createElement('div');
    fly.className = 'sysfly';
    fly.dataset.kind = kind;
    fly.innerHTML = html;
    fly.style.right = right + 'px';
    fly.style.bottom = bottom + 'px';
    fly.addEventListener('mousedown', e => e.stopPropagation());
    document.body.appendChild(fly);
    return fly;
  }
  document.addEventListener('mousedown', e => {
    if (fly && !fly.contains(e.target) && !e.target.closest('.sysbtn, #tray .tm2')) closeFly();
  });
  function toggleFly(kind, open) { if (fly && fly.dataset.kind === kind) closeFly(); else open(); }

  function openBell() {
    const list = notes.length
      ? notes.map(n => `<div class="notif">${esc(n.msg)}<div class="t">${n.t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div></div>`).join('')
      : '<div class="muted">No notifications</div>';
    const f = openFly(`<h5>Notifications</h5>${list}
      <div style="margin-top:10px;display:flex;justify-content:flex-end"><button data-clear>Clear all</button></div>`, 58, 60, 'bell');
    f.onclick = e => { if (e.target.closest('[data-clear]')) { notes.length = 0; updateBell(); closeFly(); } };
  }

  // ---------- 3. Quick settings ----------
  function openQS() {
    const s = K.s.settings, on = v => (v ? ' on' : '');
    const tiles = [
      ['nl', 'Night light', s.nightlight.on], ['dark', 'Dark mode', s.theme === 'dark'],
      ['calm', 'Reduce transparency', !!s.calm], ['autohide', 'Auto-hide taskbar', !!s.autohide],
      ['fs', 'Full screen', !!s.fullscreen], ['lock', 'Lock', false]
    ];
    const f = openFly(`<h5>Quick settings</h5>
      <div class="muted" style="margin-bottom:10px">${navigator.onLine ? 'Connected to the network' : 'Offline'}</div>
      <div class="qs-grid">${tiles.map(([k, l, v]) => `<button class="qs-tile${on(v)}" data-qs="${k}">${l}</button>`).join('')}</div>`, 58, 60, 'qs');
    f.onclick = e => {
      const k = e.target.closest('[data-qs]')?.dataset.qs;
      if (!k) return;
      if (k === 'lock') { closeFly(); lockScreen(); return; }
      if (k === 'fs') { closeFly(); setFullscreen(!s.fullscreen); return; }
      if (k === 'nl') { s.nightlight.on = !s.nightlight.on; K.save(); updateNightLight(); }
      if (k === 'dark') { s.theme = s.theme === 'dark' ? 'light' : 'dark'; document.body.classList.toggle('light', s.theme === 'light'); K.save(); }
      if (k === 'calm') sysSetting('calm', !s.calm);
      if (k === 'autohide') sysSetting('autohide', !s.autohide);
      openQS();
    };
  }

  // ---------- 4. Calendar flyout on the clock ----------
  function openCal() {
    const now = new Date(), y = now.getFullYear(), m = now.getMonth();
    const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(), prev = new Date(y, m, 0).getDate();
    let cells = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => `<div class="h">${d}</div>`).join('');
    for (let i = first - 1; i >= 0; i--) cells += `<div class="d o">${prev - i}</div>`;
    for (let d = 1; d <= days; d++) cells += `<div class="d${d === now.getDate() ? ' today' : ''}">${d}</div>`;
    const rest = (7 - ((first + days) % 7)) % 7;
    for (let d = 1; d <= rest; d++) cells += `<div class="d o">${d}</div>`;
    openFly(`<h5>${now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h5>
      <div class="cal">${cells}</div>
      <div style="margin-top:12px;font-size:20px">${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
      <div class="muted">${now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>`, 48, 8, 'cal');
  }

  function buildTray() {
    const tm = document.querySelector('#tray .tm2');
    tm.insertAdjacentHTML('beforebegin', `
      <button class="sysbtn" id="qsBtn" title="Quick settings">${ICON('settings', 16)}</button>
      <button class="sysbtn" id="bellBtn" title="Notifications">${ICON('info', 16)}<span id="bellCount" class="muted" style="font-size:11px"></span></button>`);
    tm.style.cursor = 'pointer';
    tm.title = 'Calendar';
    document.addEventListener('click', e => {
      if (e.target.closest('#qsBtn')) return toggleFly('qs', openQS);
      if (e.target.closest('#bellBtn')) return toggleFly('bell', openBell);
      if (e.target.closest('#tray .tm2')) return toggleFly('cal', openCal);
    });
  }

  // ---------- 5. Battery percentage (tray) and low-battery warning ----------
  function watchPower() {
    const batt = document.querySelector('[title="Battery"]');
    if (!navigator.getBattery) { if (batt) batt.style.display = 'none'; return; }
    batt.insertAdjacentHTML('afterend', '<span id="battPct" class="muted" style="font-size:11px;margin-left:3px"></span>');
    navigator.getBattery().then(b => {
      let warned = false;
      const upd = () => {
        const p = Math.round(b.level * 100);
        document.getElementById('battPct').textContent = p + '%' + (b.charging ? ' charging' : '');
        if (!b.charging && p <= 15 && !warned) {
          warned = true;
          K.log('warn', 'power', `Battery low: ${p}%`);
          toast(`Battery low: ${p}%. Plug in your charger.`);
        }
        if (b.charging || p > 20) warned = false;
      };
      b.addEventListener('levelchange', upd);
      b.addEventListener('chargingchange', upd);
      upd();
    }).catch(() => { if (batt) batt.style.display = 'none'; });
  }

  // ---------- 6. Alt+Tab window switcher ----------
  let sw = null;
  function openSwitcher() {
    const list = [...wins.values()].sort((a, b) => (+b.el.style.zIndex || 0) - (+a.el.style.zIndex || 0));
    if (!list.length) return;
    const el = document.createElement('div');
    el.id = 'switcher';
    document.body.appendChild(el);
    sw = { list, idx: list.length > 1 ? 1 : 0, el };
    drawSwitcher();
  }
  function drawSwitcher() {
    sw.el.innerHTML = sw.list.map((w, i) =>
      `<div class="sw-item${i === sw.idx ? ' on' : ''}">${ICON(APPS[w.app].icon, 34)}<span>${esc(APPS[w.app].name)}</span></div>`).join('');
  }
  function commitSwitcher() {
    if (!sw) return;
    const w = sw.list[sw.idx];
    sw.el.remove();
    sw = null;
    if (w && wins.has(w.id)) { if (w.min) K.proc.suspend(w.pid, false); focusWin(w); }
  }

  // ---------- 7. Window snapping ----------
  function snapWin(w, side) {
    if (!w || !wins.has(w.id)) return;
    if (!w.saved) w.saved = { left: w.el.style.left, top: w.el.style.top, width: w.el.style.width, height: w.el.style.height };
    const geo = side === 'left' ? { left: '0px', width: '50%' }
      : side === 'right' ? { left: '50%', width: '50%' }
      : { left: '0px', width: '100%' };
    Object.assign(w.el.style, { top: '0px', height: '100%' }, geo);
    w.max = side === 'max';
    focusWin(w);
  }
  // Called by shell.js when a window title bar is dropped
  window.snapOnDrop = (w, ev) => {
    if (!w || w.max) return;
    if (ev.clientX <= 4) snapWin(w, 'left');
    else if (ev.clientX >= innerWidth - 4) snapWin(w, 'right');
    else if (ev.clientY <= 4) snapWin(w, 'max');
  };

  // ---------- 8. Keyboard shortcuts ----------
  // Win+E Explorer, Win+D show desktop, Win+Arrows snap, Ctrl+Shift+Esc Task Manager, Alt+Tab switcher
  addEventListener('keydown', e => {
    if (!sessionActive) return;
    if (e.key === 'Tab' && e.altKey) {
      e.preventDefault();
      if (!sw) openSwitcher(); else cycleSwitcher(e.shiftKey ? -1 : 1);
      return;
    }
    if (e.ctrlKey && e.shiftKey && e.key === 'Escape') { e.preventDefault(); openApp('taskmgr'); return; }
    if (e.metaKey && !e.ctrlKey && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'e') { e.preventDefault(); openApp('explorer'); }
      else if (k === 'd') { e.preventDefault(); [...wins.values()].forEach(w => { if (!w.min) minimize(w); }); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (activeWin) snapWin(activeWin, e.key === 'ArrowLeft' ? 'left' : e.key === 'ArrowRight' ? 'right' : 'max');
      }
    }
  }, true);
  function cycleSwitcher(d) { sw.idx = (sw.idx + d + sw.list.length) % sw.list.length; drawSwitcher(); }
  addEventListener('keyup', e => { if (e.key === 'Alt') commitSwitcher(); });

  // ---------- 9. Window open animation ----------
  new MutationObserver(list => {
    for (const m of list) for (const n of m.addedNodes) {
      if (n.classList && n.classList.contains('win')) {
        n.classList.add('anim-in');
        n.addEventListener('animationend', () => n.classList.remove('anim-in'), { once: true });
      }
    }
  }).observe(document.getElementById('windows'), { childList: true });

  // ---------- 10. Recent apps in Start ----------
  const _openApp = openApp;
  openApp = function (id, data) {
    const r = _openApp(id, data);
    const app = APPS[id];
    if (app && !app.launch && id !== 'webapp') {
      const s = K.s.settings;
      s.recentApps = [id, ...(s.recentApps || []).filter(x => x !== id)].slice(0, 6);
      K.save();
    }
    return r;
  };
  function renderRecent(filter) {
    let row = document.getElementById('recentRow');
    if (!row) {
      row = document.createElement('div');
      row.id = 'recentRow';
      document.getElementById('pinned').before(row);
      row.onclick = e => {
        const b = e.target.closest('[data-app]');
        if (b) { openApp(b.dataset.app); toggleStart(false); }
      };
    }
    const s = K.s.settings;
    const ids = (s.recentApps || []).filter(id => APPS[id] && !APPS[id].hidden);
    const show = s.recent !== false && !filter && ids.length > 0;
    row.style.display = show ? 'flex' : 'none';
    if (show) {
      row.innerHTML = `<div class="rec-h">Recent</div>` + ids.map(id =>
        `<button class="rbtn" data-app="${id}">${ICON(APPS[id].icon, 16)}<span>${esc(APPS[id].name)}</span></button>`).join('');
    }
  }
  const _renderStart = renderStart;
  renderStart = function (f) { _renderStart(f); renderRecent(f || ''); };

  // ---------- 11. Explorer: select, F2 rename, Delete ----------
  document.addEventListener('click', e => {
    const row = e.target.closest('.row');
    if (!row) return;
    const win = row.closest('.win');
    if (!win || !win.querySelector('.addr')) return;
    win.querySelectorAll('.row.sel').forEach(r => r.classList.remove('sel'));
    row.classList.add('sel');
  });
  addEventListener('keydown', e => {
    if (!sessionActive || !activeWin || !['explorer', 'downloads'].includes(activeWin.app)) return;
    if (e.target.closest && e.target.closest('input, textarea')) return;
    const body = activeWin.el.querySelector('.body');
    const sel = activeWin.el.querySelector('.row.sel');
    if (!sel || !body || !body.dataset.path) return;
    const dirPath = JSON.parse(body.dataset.path);
    const name = sel.querySelector('.nm').textContent;
    if (e.key === 'F2') {
      e.preventDefault();
      askText('Rename', name, v => {
        if (!v || v === name) return;
        const r = K.fs.rename([...dirPath, name], v);
        if (!r.ok) toast(r.error);
      });
    }
    if (e.key === 'Delete') {
      e.preventDefault();
      const r = K.fs.remove([...dirPath, name]);
      toast(r.ok ? `Moved "${name}" to the Recycle Bin` : r.error);
    }
  });

  // ---------- 12. Frame-stall monitor ----------
  let last = performance.now(), frames = 0, acc = 0;
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  function frame(t) {
    const dt = t - last;
    last = t;
    if (!document.hidden) {
      frames++;
      acc += dt;
      if (dt > 500) { perf.stalls++; K.log('warn', 'performance', `UI paused for ${Math.round(dt)} ms`); }
      if (acc >= 1000) { perf.fps = Math.round(frames * 1000 / acc); frames = 0; acc = 0; }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---------- 13. Session restore: reopen apps after a reload (per tab) ----------
  const SESSION_KEY = 'winos-open-apps';
  setInterval(() => {
    if (!sessionStarted) return;   // never overwrite the list while the lock screen is showing
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify([...wins.values()].map(w => w.app))); } catch {}
  }, 2000);
  function restoreSession() {
    let ids = [];
    try { ids = JSON.parse(sessionStorage.getItem(SESSION_KEY) || '[]'); } catch {}
    const done = new Set();
    for (const id of ids) {
      if (!APPS[id] || id === 'webapp' || done.has(id)) continue;
      done.add(id);
      if ([...wins.values()].some(w => w.app === id)) continue;
      openApp(id);
    }
    if (done.size) K.log('info', 'session', `Restored ${done.size} app(s) after reload`);
  }
  const _startSession = startSession;
  startSession = function (first) {
    _startSession(first);
    if (!restoredOnce) { restoredOnce = true; restoreSession(); }
  };

  // ---------- 14. Restore points: manager ----------
  async function openRestorePoints() {
    const list = await K.snapshots.list();
    const rows = list.length
      ? list.map(p => `<div class="rp-row"><span>${p.time.toLocaleString()}</span><button data-rp="${esc(p.key)}">Restore</button></div>`).join('')
      : '<div class="muted">No restore points yet. One is made every 30 minutes.</div>';
    modalOpen(`<div class="dlg" style="width:420px"><div class="dt">Restore points</div>
        <div>${rows}</div>
        <div class="muted" style="margin-top:8px">Restoring replaces your current files and settings, then restarts WinOS.</div>
        <div class="dbtns"><button data-r="cancel">Close</button></div></div>`,
      (e, close) => {
        if (e.target.id === 'modal' || e.target.dataset.r === 'cancel') return close();
        const k = e.target.dataset.rp;
        if (k) { close(); K.snapshots.restore(k); }
      },
      () => {});
  }
  window.openRestorePoints = openRestorePoints;
  setInterval(() => {
    K.snapshots.take().catch(e => K.log('error', 'restore', e.message || 'Restore point failed'));
  }, 30 * 60 * 1000);

  // ---------- 15. Storage monitor ----------
  async function checkStorage() {
    if (!navigator.storage || !navigator.storage.estimate) return null;
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    if (quota && usage / quota > 0.8 && !storageWarned) {
      storageWarned = true;
      K.log('warn', 'storage', `Storage ${Math.round(usage / quota * 100)}% full`);
      toast('Storage is almost full. Delete old files or empty the Recycle Bin.');
    }
    return { usage, quota };
  }
  setInterval(() => { checkStorage().catch(() => {}); }, 60000);

  // ---------- 16. Diagnostics export (no account details) ----------
  const stamp2 = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  async function exportDiagnostics() {
    const s = K.s.settings;
    const storage = await checkStorage().catch(() => null);
    const report = {
      generated: new Date().toISOString(),
      version: K.version,
      platform: navigator.platform,
      userAgent: navigator.userAgent,
      screen: `${innerWidth}x${innerHeight}`,
      online: navigator.onLine,
      memory: `${K.mem.used()} MB of ${K.mem.total} MB`,
      storage: storage ? { usedMB: Math.round(storage.usage / 1048576), quotaMB: Math.round(storage.quota / 1048576) } : null,
      performance: { fps: perf.fps, stalls: perf.stalls },
      processes: K.proc.list().map(p => ({ name: p.name, state: p.state, memMB: p.mem })),
      devices: K.dev.list(),
      settings: { theme: s.theme, wallpaper: s.wallpaper, screensaver: s.screensaver, fullscreen: !!s.fullscreen,
        startup: s.startup, taskbarPins: s.taskbarPins, desktopPins: s.desktopPins },
      events: K.events().slice(0, 200).map(e => ({ time: e.t.toISOString(), level: e.level, source: e.src, message: e.msg }))
    };
    const name = `WinOS-diagnostics ${stamp2()}.json`;
    const r = K.fs.write(['Downloads', name], JSON.stringify(report, null, 2));
    toast(r.ok ? `Diagnostics saved to Downloads (${name})` : r.error);
  }
  window.exportDiagnostics = exportDiagnostics;

  // ---------- 17. Network status ----------
  addEventListener('offline', () => {
    K.log('warn', 'network', 'Connection lost');
    toast('You are offline. Google, Zoom, Weather and Win AI need a connection.');
  });
  addEventListener('online', () => {
    K.log('info', 'network', 'Connection restored');
    toast('Back online');
  });

  // ---------- 18. Picture and video wallpapers and lock screen, from any folder ----------
  let wpUrl = null, lockUrl = null;
  function findMedia() {
    const out = [];
    const walk = (node, path) => {
      for (const [n, c] of Object.entries(node.children)) {
        const p = [...path, n];
        if (c.type === 'dir') walk(c, p);
        else if (MEDIA_IMG.test(n) || MEDIA_VID.test(n)) out.push(p);
      }
    };
    for (const top of Object.keys(K.s.fs.children)) {
      if (top === 'Windows') continue;
      const d = K.fs.get([top]);
      if (d && d.type === 'dir') walk(d, [top]);
    }
    return out;
  }
  // Returns { kind: 'image' | 'video', url } for a file, or null
  async function mediaSource(path) {
    const node = K.fs.get(path);
    if (!node || node.type !== 'file') return null;
    const data = await K.fs.read(node);
    if (!data) return null;
    if (/^data:image\//.test(data)) return { kind: 'image', url: data };
    if (/^data:video\//.test(data)) return { kind: 'video', url: await dataUrlToObjectUrl(data) };
    return null;
  }
  // Replaces shell.js's picture-only version: pictures and videos both work
  applyWallpaper = async function () {
    const el = document.getElementById('wallpaper'), s = K.s.settings;
    if (wpUrl) { URL.revokeObjectURL(wpUrl); wpUrl = null; }
    el.innerHTML = '';
    el.style.backgroundImage = '';
    el.className = ['w2', 'w3'].includes(s.wallpaper) ? s.wallpaper : '';
    if (s.wallpaper !== 'custom' || !s.wallpaperPath) return;
    const src = await mediaSource(s.wallpaperPath).catch(() => null);
    if (src && src.kind === 'image') {
      el.className = 'custom';
      el.style.backgroundImage = `url("${src.url}")`;
    } else if (src && src.kind === 'video') {
      wpUrl = src.url;
      el.className = 'custom';
      el.innerHTML = `<video class="bgvid" src="${src.url}" autoplay muted loop playsinline></video>`;
    } else {
      toast('That wallpaper file was deleted. Using the default.');
      s.wallpaper = 'w1';
      s.wallpaperPath = null;
      K.save();
      el.className = '';
    }
  };
  async function applyLockWallpaper() {
    const el = document.getElementById('lockBg'), s = K.s.settings;
    if (lockUrl) { URL.revokeObjectURL(lockUrl); lockUrl = null; }
    el.innerHTML = '';
    el.style.backgroundImage = '';
    if (!s.lockPath) return;
    const src = await mediaSource(s.lockPath).catch(() => null);
    if (!src) { s.lockPath = null; K.save(); return; }
    if (src.kind === 'image') el.style.backgroundImage = `url("${src.url}")`;
    else { lockUrl = src.url; el.innerHTML = `<video class="bgvid" src="${src.url}" autoplay muted loop playsinline></video>`; }
  }
  function openMediaPicker(target) {
    const files = findMedia();
    const title = target === 'lock' ? 'Choose a lock screen picture or video' : 'Choose a wallpaper picture or video';
    const grid = files.length
      ? files.map((p, i) => `<button class="wp-item" data-pick="${i}" title="${esc(p.join(' / '))}">
          <div class="wp-th" data-th="${i}">${MEDIA_VID.test(p[p.length - 1]) ? ICON('media', 34) : ''}</div>
          <span>${esc(p[p.length - 1])}</span><span class="muted" style="font-size:11px">${esc(p[0])}</span></button>`).join('')
      : '<div class="muted">No pictures or videos yet. Take a photo, record a video, or download one. You can also right-click any picture or video in File Explorer.</div>';
    const close = modalOpen(`<div class="dlg" style="width:640px"><div class="dt">${title}</div>
        <div class="wp-grid">${grid}</div>
        <div class="dbtns">${target === 'lock' ? '<button data-r="none">Default lock screen</button>' : ''}<button data-r="cancel">Cancel</button></div></div>`,
      (e, close) => {
        if (e.target.id === 'modal' || e.target.dataset.r === 'cancel') return close();
        if (e.target.dataset.r === 'none') { K.s.settings.lockPath = null; K.save(); close(); applyLockWallpaper(); toast('Lock screen reset'); return; }
        const b = e.target.closest('[data-pick]');
        if (!b) return;
        const path = files[+b.dataset.pick];
        close();
        if (target === 'lock') { K.s.settings.lockPath = path; K.save(); applyLockWallpaper(); toast('Lock screen changed'); }
        else { K.s.settings.wallpaper = 'custom'; K.s.settings.wallpaperPath = path; K.save(); applyWallpaper(); toast('Wallpaper changed'); }
      },
      () => {});
    files.forEach((p, i) => {
      if (!MEDIA_IMG.test(p[p.length - 1])) return;
      mediaSource(p).then(src => {
        const th = document.querySelector(`[data-th="${i}"]`);
        if (th && src) th.style.backgroundImage = `url("${src.url}")`;
      }).catch(() => {});
    });
  }
  openWallpaperPicker = () => openMediaPicker('desktop');
  document.addEventListener('click', e => {
    if (e.target.closest('[data-sysa="picklock"]')) openMediaPicker('lock');
  });

  // ---------- 19. Explorer: move by dragging, right-click menu, Move to… ----------
  const isExplorer = win => !!(win && win.querySelector('.addr'));
  function openMoveDialog(src) {
    const s0 = src.join('/');
    const dests = K.fs.folders().filter(f => { const j = f.join('/'); return j !== s0 && !j.startsWith(s0 + '/'); });
    const grid = dests.length
      ? dests.map((f, i) => `<button class="mv-item" data-mv="${i}">${ICON('folder', 16)}<span>${esc(K.fs.str(f))}</span></button>`).join('')
      : '<div class="muted">No folders to move to. Create one first.</div>';
    modalOpen(`<div class="dlg" style="width:460px"><div class="dt">Move "${esc(src[src.length - 1])}" to…</div>
        <div class="mv-list">${grid}</div>
        <div class="dbtns"><button data-r="cancel">Cancel</button></div></div>`,
      (e, close) => {
        if (e.target.id === 'modal' || e.target.dataset.r === 'cancel') return close();
        const b = e.target.closest('[data-mv]');
        if (!b) return;
        const dest = dests[+b.dataset.mv];
        const r = K.fs.move(src, dest);
        close();
        toast(r.ok ? `Moved to ${K.fs.str(dest)}` : r.error);
      },
      () => {});
  }
  // Which folder row (or folder window) is under the pointer?
  function dropTarget(x, y, srcRow) {
    const el = document.elementFromPoint(x, y);
    const win = el && el.closest('.win');
    if (!isExplorer(win)) return null;
    const dir = JSON.parse(win.querySelector('.body').dataset.path);
    const row = el.closest('.row');
    if (row) {
      if (row === srcRow || row.querySelector('.ty').textContent !== 'File folder') return null;
      return { row, dest: [...dir, row.querySelector('.nm').textContent] };
    }
    if (el.closest('.list')) return { row: null, dest: dir };
    return null;
  }
  let drag = null;
  document.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button, input, select')) return;
    const row = e.target.closest('.row');
    const win = row && row.closest('.win');
    if (!isExplorer(win)) return;
    drag = { row, win, x: e.clientX, y: e.clientY, active: false, ghost: null };
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.active = true;
      drag.ghost = document.createElement('div');
      drag.ghost.className = 'dragghost';
      drag.ghost.textContent = drag.row.querySelector('.nm').textContent;
      document.body.appendChild(drag.ghost);
    }
    drag.ghost.style.left = e.clientX + 12 + 'px';
    drag.ghost.style.top = e.clientY + 12 + 'px';
    document.querySelectorAll('.row.dropz').forEach(r => r.classList.remove('dropz'));
    const t = dropTarget(e.clientX, e.clientY, drag.row);
    if (t && t.row) t.row.classList.add('dropz');
  });
  document.addEventListener('pointerup', e => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.ghost) d.ghost.remove();
    document.querySelectorAll('.row.dropz').forEach(r => r.classList.remove('dropz'));
    if (!d.active) return;
    const t = dropTarget(e.clientX, e.clientY, d.row);
    const srcDir = JSON.parse(d.win.querySelector('.body').dataset.path);
    const name = d.row.querySelector('.nm').textContent;
    if (!t) {
      if (window.dropOutsideExplorer) window.dropOutsideExplorer([...srcDir, name], e.clientX, e.clientY);
      else toast('Drop it on a folder, or inside a folder window, to move it.');
      return;
    }
    const r = K.fs.move([...srcDir, name], t.dest);
    toast(r.ok ? `Moved "${name}" to ${K.fs.str(t.dest)}` : r.error);
  });
  document.addEventListener('contextmenu', e => {
    const row = e.target.closest('.row');
    const win = row && row.closest('.win');
    if (!isExplorer(win)) return;
    e.preventDefault();
    e.stopPropagation();
    win.querySelectorAll('.row.sel').forEach(r => r.classList.remove('sel'));
    row.classList.add('sel');
    const dir = JSON.parse(win.querySelector('.body').dataset.path);
    const name = row.querySelector('.nm').textContent;
    const p = [...dir, name];
    const node = K.fs.get(p);
    const media = node && node.type === 'file' && (MEDIA_IMG.test(name) || MEDIA_VID.test(name));
    const items = [
      { label: 'Open', fn: () => row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) },
      { label: 'Rename (F2)', fn: () => askText('Rename', name, v => { if (v && v !== name) { const r = K.fs.rename(p, v); if (!r.ok) toast(r.error); } }) },
      { label: 'Move to…', fn: () => openMoveDialog(p) }
    ];
    if (media) items.push('-',
      { label: 'Set as desktop wallpaper', fn: () => { K.s.settings.wallpaper = 'custom'; K.s.settings.wallpaperPath = p; K.save(); applyWallpaper(); toast('Wallpaper changed'); } },
      { label: 'Set as lock screen', fn: () => { K.s.settings.lockPath = p; K.save(); applyLockWallpaper(); toast('Lock screen changed'); } });
    items.push('-', { label: 'Delete', fn: () => { const r = K.fs.remove(p); toast(r.ok ? `Moved "${name}" to the Recycle Bin` : r.error); } });
    showCtx(e.clientX, e.clientY, items);
  });

  // ---------- start ----------
  applySystemSettings();
  buildTray();
  updateBell();
  watchPower();
  applyWallpaper();
  applyLockWallpaper();
  renderRecent('');
  K.log('info', 'boot', `WinOS ${K.version} started: ${navigator.platform}, ${innerWidth}x${innerHeight}, ${navigator.hardwareConcurrency || '?'} CPU threads`);
})();
