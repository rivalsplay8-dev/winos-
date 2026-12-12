// ============================================================
// WinOS update 2: 20 visible and 20 background improvements.
// Loaded last. It extends the shell through its global functions
// and lists every update in the Update Center app.
// ============================================================
(() => {
  const esc2 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $q = s => document.querySelector(s);
  const st = () => K.s.settings;

  // ---------- styles ----------
  const style = document.createElement('style');
  style.textContent = `
    #wfRow{padding-bottom:6px}
    #wfRow h4{margin:8px 0 6px}
    .wf-tiles{display:flex;flex-wrap:wrap;gap:6px}
    .wf-file{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:6px;cursor:pointer;font-size:13px}
    .wf-file:hover{background:rgba(255,255,255,.08)}
    .wf-file small{opacity:.6;margin-left:auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:45%}
    #deskClock{position:fixed;top:18px;right:24px;z-index:2;text-align:right;pointer-events:none;color:#fff;text-shadow:0 1px 8px rgba(0,0,0,.55)}
    #deskClock .t{font-size:46px;font-weight:300;line-height:1.1}
    #deskClock .d{font-size:14px}
    body.light #deskClock{color:#111;text-shadow:none}
    #undoBar{position:fixed;left:50%;bottom:64px;transform:translate(-50%,20px);opacity:0;pointer-events:none;background:var(--panel,#202330);color:inherit;border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:10px 14px;display:flex;gap:14px;align-items:center;z-index:9000;transition:opacity .2s,transform .2s;box-shadow:0 8px 24px rgba(0,0,0,.35)}
    #undoBar.show{opacity:1;transform:translate(-50%,0);pointer-events:auto}
    #undoBar button{border:0;border-radius:6px;padding:6px 12px;background:var(--accent,#2f7de1);color:#fff;cursor:pointer}
    #clipPanel{position:fixed;right:12px;bottom:60px;width:320px;max-height:380px;overflow:auto;background:var(--panel,#202330);color:inherit;border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:8px;z-index:9000;box-shadow:0 8px 24px rgba(0,0,0,.35)}
    #clipPanel .ci{padding:8px;border-radius:6px;cursor:pointer;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #clipPanel .ci:hover{background:rgba(255,255,255,.08)}
    #clipPanel .muted{opacity:.6;cursor:default}
    #lockInfo{margin-top:18px;opacity:.85;font-size:14px;text-align:center}
    body.batsaver *,body.batsaver *::before,body.batsaver *::after{animation:none!important;transition:none!important}
    .dmsg{white-space:pre-line}
    .upd-wrap{padding:6px 4px;overflow:auto;height:100%}
    .upd-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px}
    .upd-head h3{margin:0 0 4px}
    .upd{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 4px;border-bottom:1px solid rgba(255,255,255,.08)}
    .upd .ud{display:flex;flex-direction:column;gap:2px}
    .upd .muted{font-size:12px;opacity:.7}
    .upd-badge{font-size:11px;padding:2px 8px;border-radius:10px;background:rgba(47,125,225,.25);white-space:nowrap}
    .upd input[type=checkbox]{width:18px;height:18px;accent-color:var(--accent,#2f7de1)}
    .upd select,.upd-btn{background:rgba(255,255,255,.1);color:inherit;border:1px solid rgba(255,255,255,.2);border-radius:6px;padding:5px 9px;cursor:pointer}
  `;
  document.head.appendChild(style);

  // ---------- flags and small helpers ----------
  const DEFAULTS = { lockinfo: true };
  const flags = () => { st().features = st().features || {}; return st().features; };
  const on = id => { const v = flags()[id]; return v === undefined ? !!DEFAULTS[id] : !!v; };
  const setOn = (id, v) => { flags()[id] = !!v; K.save(); };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const beep = (freq = 660, ms = 60) => {
    if (!on('sounds')) return;
    try {
      beep.ctx = beep.ctx || new (window.AudioContext || window.webkitAudioContext)();
      const o = beep.ctx.createOscillator(), g = beep.ctx.createGain();
      o.frequency.value = freq; g.gain.value = 0.04;
      o.connect(g); g.connect(beep.ctx.destination);
      o.start(); o.stop(beep.ctx.currentTime + ms / 1000);
    } catch {}
  };

  // ============================================================
  // VISIBLE 1: Start search also finds files. VISIBLE 2: Enter opens the top result.
  // VISIBLE 3: Recent files row. VISIBLE 4: Most used row.
  // BACKGROUND 3: file search index. BACKGROUND 15: recent file list. BACKGROUND 16: usage counter.
  // ============================================================
  let index = [];
  let hits = [];
  const buildIndex = () => {
    index = [];
    const walk = (node, path) => {
      for (const [k, v] of Object.entries(node.children || {})) {
        if (index.length >= 5000) return;
        const p = [...path, k];
        if (p[0] === 'Windows') continue;
        index.push({ name: k, path: p, file: v.type !== 'dir' });
        if (v.type === 'dir') walk(v, p);
      }
    };
    walk(K.s.fs, []);
  };
  let idxTimer;
  K.subscribe(() => { clearTimeout(idxTimer); idxTimer = setTimeout(buildIndex, 300); });

  const addRecent = p => {
    const k = JSON.stringify(p);
    const list = lsGet('winos-recent', []).filter(x => JSON.stringify(x) !== k);
    list.unshift(p);
    lsSet('winos-recent', list.slice(0, 12));
  };
  const fileRow = (p, i) => {
    const name = p[p.length - 1];
    return `<div class="wf-file" data-go="${i}">${ICON(fileIconName(name, K.fs.get(p)), 18)}<span>${esc2(name)}</span><small>${esc2(p.slice(0, -1).join('\\'))}</small></div>`;
  };
  const startExtras = filter => {
    const f = (filter || '').trim().toLowerCase();
    let host = $q('#wfRow');
    if (!host) { host = document.createElement('div'); host.id = 'wfRow'; $q('#pinned').before(host); }
    let html = '';
    if (!f) {
      const usage = st().usage || {};
      const top = Object.keys(usage).filter(id => APPS[id] && !APPS[id].hidden)
        .sort((a, b) => usage[b] - usage[a]).slice(0, 5);
      if (top.length) html += `<h4>Most used</h4><div class="wf-tiles">${top.map(id =>
        `<button class="tile" data-app="${id}"><span class="tic">${ICON(APPS[id].icon, 24)}</span><span>${esc2(APPS[id].name)}</span></button>`).join('')}</div>`;
      hits = lsGet('winos-recent', []).filter(p => { const n = K.fs.get(p); return n && n.type === 'file'; }).slice(0, 5);
      if (hits.length) html += `<h4>Recent files</h4>` + hits.map(fileRow).join('');
    } else {
      const found = index.filter(e => e.file && e.name.toLowerCase().includes(f)).slice(0, 8);
      hits = found.map(e => e.path);
      if (found.length) html += `<h4>Files</h4>` + found.map((e, i) => fileRow(e.path, i)).join('');
    }
    host.innerHTML = html;
  };
  const _renderStart = renderStart;
  window.renderStart = function (filter) { _renderStart(filter); startExtras(filter); };
  $q('#startSearch').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const first = $q('#pinned [data-app]') || $q('#wfRow [data-go]');
    if (first) first.click();
  });

  // ============================================================
  // VISIBLE 5: desktop clock. VISIBLE 11: automatic dark mode.
  // VISIBLE 12: clock with seconds. VISIBLE 14: wallpaper slideshow.
  // ============================================================
  const deskClock = () => {
    let el = $q('#deskClock');
    if (!on('deskclock')) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'deskClock'; document.body.appendChild(el); }
    const d = new Date();
    el.innerHTML = `<div class="t">${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>` +
      `<div class="d">${d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</div>`;
  };
  setInterval(deskClock, 1000);

  let lastDarkHour = -1;
  const autoDark = () => {
    if (!on('autodark')) return;
    const h = new Date().getHours();
    if (h === lastDarkHour) return;
    lastDarkHour = h;
    const want = (h >= 19 || h < 7) ? 'dark' : 'light';
    if (st().theme !== want) {
      st().theme = want;
      document.body.classList.toggle('light', want === 'light');
      K.save();
    }
  };
  setInterval(autoDark, 60000);

  const fmtSeconds = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  const clockEl = $q('#tClock');
  if (clockEl) {
    // The shell writes HH:MM; when seconds are on, this replaces it with HH:MM:SS
    new MutationObserver(() => {
      if (on('seconds') && clockEl.textContent.split(':').length === 2) clockEl.textContent = fmtSeconds();
    }).observe(clockEl, { childList: true, characterData: true, subtree: true });
    setInterval(() => { if (on('seconds') && sessionActive) clockEl.textContent = fmtSeconds(); }, 1000);
  }

  let slideIdx = -1;
  const slideshow = () => {
    if (!on('slideshow')) return;
    const pics = K.fs.get(['Pictures']);
    const names = Object.keys((pics && pics.children) || {})
      .filter(n => pics.children[n].type === 'file' && /\.(png|jpe?g|gif|webp|bmp)$/i.test(n));
    if (!names.length) return;
    slideIdx = (slideIdx + 1) % names.length;
    st().wallpaper = 'custom';
    st().wallpaperPath = ['Pictures', names[slideIdx]];
    K.save();
    applyWallpaper();
  };
  setInterval(slideshow, 30 * 60 * 1000);

  // ============================================================
  // VISIBLE 10: display scale. Applied through CSS zoom on the page root.
  // ============================================================
  const applyScale = () => {
    const s = st().uiScale || 100;
    document.documentElement.style.zoom = s === 100 ? '' : String(s / 100);
  };

  // ============================================================
  // VISIBLE 6: clipboard history (Win+V). BACKGROUND 10: cleared on lock.
  // ============================================================
  let clip = lsGet('winos-clip', []);
  document.addEventListener('copy', () => {
    const ae = document.activeElement;
    let t = '';
    if (ae && (ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT')) t = ae.value.substring(ae.selectionStart || 0, ae.selectionEnd || 0);
    else t = String(getSelection() || '');
    t = t.trim();
    if (!t) return;
    clip = [t, ...clip.filter(x => x !== t)].slice(0, 15);
    lsSet('winos-clip', clip);
  });
  const toggleClip = force => {
    let p = $q('#clipPanel');
    const show = force === undefined ? !p : force;
    if (!show) { if (p) p.remove(); return; }
    if (!p) { p = document.createElement('div'); p.id = 'clipPanel'; document.body.appendChild(p); }
    p.innerHTML = clip.length
      ? clip.map((t, i) => `<div class="ci" data-clip="${i}">${esc2(t.slice(0, 160))}</div>`).join('')
      : '<div class="ci muted">Nothing copied yet. Copy some text and it appears here.</div>';
    p.onclick = e => {
      const c = e.target.closest('[data-clip]');
      if (!c) return;
      const t = clip[+c.dataset.clip];
      if (navigator.clipboard) navigator.clipboard.writeText(t).catch(() => {});
      toast('Copied to clipboard');
      p.remove();
    };
  };

  // ============================================================
  // VISIBLE 7 and 8: undo prompt and Ctrl+Z. BACKGROUND 1: undo history.
  // Every delete, move and rename is recorded, with the inverse operation.
  // ============================================================
  const undoStack = [];
  let quiet = false;
  const showUndo = entry => {
    let el = $q('#undoBar');
    if (!el) { el = document.createElement('div'); el.id = 'undoBar'; document.body.appendChild(el); }
    el.innerHTML = `<span>${esc2(entry.desc)}</span><button>Undo</button>`;
    el.querySelector('button').onclick = () => runUndo(entry);
    el.classList.add('show');
    clearTimeout(showUndo.t);
    showUndo.t = setTimeout(() => el.classList.remove('show'), 6000);
  };
  const record = (desc, fn) => {
    if (quiet) return;
    const entry = { desc, fn, used: false };
    undoStack.push(entry);
    if (undoStack.length > 30) undoStack.shift();
    showUndo(entry);
  };
  const runUndo = entry => {
    if (!entry || entry.used) return false;
    entry.used = true;
    quiet = true;
    try { entry.fn(); } catch (e) { K.log('error', 'undo', String(e)); }
    finally { quiet = false; }
    const bar = $q('#undoBar');
    if (bar) bar.classList.remove('show');
    return true;
  };
  const undoLast = () => {
    while (undoStack.length) {
      const e = undoStack.pop();
      if (!e.used) { runUndo(e); toast(`Undone: ${e.desc}`); return; }
    }
    toast('Nothing to undo');
  };
  {
    const fsOrig = { remove: K.fs.remove, move: K.fs.move, rename: K.fs.rename };
    K.fs.remove = function (p) {
      const r = fsOrig.remove.call(K.fs, p);
      if (r && r.ok) {
        const item = K.s.recycle[K.s.recycle.length - 1];
        record(`Deleted "${p[p.length - 1]}"`, () => {
          const i = K.s.recycle.indexOf(item);
          if (i >= 0) K.fs.restore(i);
        });
      }
      return r;
    };
    K.fs.move = function (src, dest) {
      const r = fsOrig.move.call(K.fs, src, dest);
      if (r && r.ok) {
        const origDir = src.slice(0, -1);
        const nm = r.name || src[src.length - 1];
        record(`Moved "${src[src.length - 1]}"`, () => K.fs.move([...dest, nm], origDir));
      }
      return r;
    };
    K.fs.rename = function (p, newName) {
      const r = fsOrig.rename.call(K.fs, p, newName);
      if (r && r.ok) {
        const old = p[p.length - 1];
        record(`Renamed "${old}"`, () => K.fs.rename([...p.slice(0, -1), newName], old));
      }
      return r;
    };
  }

  // ============================================================
  // VISIBLE 9: Ctrl+F in Notepad. BACKGROUND 2: Notepad draft autosave.
  // ============================================================
  let lastFind = '';
  const findInNotepad = ta => {
    askText('Find', lastFind, v => {
      if (!v) return;
      lastFind = v;
      const hay = ta.value.toLowerCase(), needle = v.toLowerCase();
      let i = hay.indexOf(needle, ta.selectionEnd);
      if (i < 0) i = hay.indexOf(needle);
      if (i < 0) return toast(`Cannot find "${v}"`);
      ta.focus();
      ta.setSelectionRange(i, i + v.length);
    });
  };
  let draftTimer;
  document.addEventListener('input', e => {
    const t = e.target;
    if (!t || !t.classList || !t.classList.contains('ta')) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => lsSet('winos-draft', { text: t.value, at: Date.now() }), 800);
  });

  // ============================================================
  // VISIBLE 13: interface sounds. VISIBLE 18: focus mode.
  // BACKGROUND 17: duplicate alert filter.
  // ============================================================
  const _toast = toast;
  let lastMsg = '', lastAt = 0;
  const IMPORTANT = /undo|error|fail|could not|cannot|denied|storage|many errors|warn/i;
  window.toast = function (msg) {
    const now = Date.now();
    if (msg === lastMsg && now - lastAt < 1500) return;
    lastMsg = msg; lastAt = now;
    if (on('focus') && !IMPORTANT.test(msg)) return;
    beep(520, 50);
    return _toast(msg);
  };

  // ============================================================
  // VISIBLE 19: Win+1 to Win+9 open taskbar apps. VISIBLE 16: shortcut sheet (F1, Win+/).
  // VISIBLE 20: type a letter in Explorer to jump to a name.
  // BACKGROUND 16: usage counter (also feeds Most used).
  // ============================================================
  const _openApp = openApp;
  window.openApp = function (id, data) {
    if (APPS[id]) {
      const u = st().usage = st().usage || {};
      u[id] = (u[id] || 0) + 1;
      K.save();
      beep(880, 40);
    }
    return _openApp(id, data);
  };
  const showShortcuts = () => showMessage('Keyboard shortcuts',
    'Win+V        Clipboard history\n' +
    'Ctrl+Z       Undo the last delete, move or rename\n' +
    'Ctrl+F       Find in Notepad\n' +
    'Win+1 to 9   Open a taskbar app by position\n' +
    'F5 or F+5    Screenshot of WinOS (saved to Pictures)\n' +
    'F6 or F+6    Start or stop recording WinOS (saved to Videos)\n' +
    'Win+E        File Explorer    Win+D  Show desktop\n' +
    'Alt+Tab      Switch windows   Ctrl+Shift+Esc  Task Manager\n' +
    'F1 or Win+/  This list');
  const typeSelect = ch => {
    const sel = $q('.row.sel') || $q('.row');
    if (!sel || !sel.parentElement) return;
    const rows = [...sel.parentElement.children].filter(r => r.classList.contains('row'));
    const names = rows.map(r => (r.querySelector('.nm')?.textContent || '').toLowerCase());
    const cur = rows.indexOf(sel);
    let i = names.findIndex((n, j) => j > cur && n.startsWith(ch));
    if (i < 0) i = names.findIndex(n => n.startsWith(ch));
    if (i < 0) return;
    rows.forEach(r => r.classList.remove('sel'));
    rows[i].classList.add('sel');
    rows[i].scrollIntoView({ block: 'nearest' });
  };
  document.addEventListener('keydown', e => {
    const ae = document.activeElement;
    const typing = !!ae && (/INPUT|TEXTAREA|SELECT/.test(ae.tagName) || ae.isContentEditable);
    const key = (e.key || '').toLowerCase();
    if (e.metaKey && key === 'v') { e.preventDefault(); toggleClip(); return; }
    if (e.metaKey && /^[1-9]$/.test(e.key)) {
      const id = st().taskbarPins[+e.key - 1];
      if (id && APPS[id] && sessionActive) { e.preventDefault(); openApp(id); }
      return;
    }
    if (e.metaKey && e.key === '/' || e.key === 'F1') { e.preventDefault(); showShortcuts(); return; }
    if (e.key === 'Escape') toggleClip(false);
    if (e.ctrlKey && !e.shiftKey && key === 'z' && !typing) { e.preventDefault(); undoLast(); return; }
    if (e.ctrlKey && key === 'f' && ae && ae.classList && ae.classList.contains('ta')) { e.preventDefault(); findInNotepad(ae); return; }
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && /^[a-z0-9]$/.test(key) && sessionActive) typeSelect(key);
  });

  // ============================================================
  // VISIBLE 15: lock screen shows date and battery. BACKGROUND 18: battery saver.
  // BACKGROUND 10: lock clears clipboard and undo history.
  // ============================================================
  let batt = null;
  if (navigator.getBattery) {
    navigator.getBattery().then(b => {
      batt = b;
      const chk = () => document.body.classList.toggle('batsaver', b.level < 0.2 && !b.charging);
      b.addEventListener('levelchange', chk);
      b.addEventListener('chargingchange', chk);
      chk();
    }).catch(() => {});
  }
  const lockInfo = document.createElement('div');
  lockInfo.id = 'lockInfo';
  setInterval(() => {
    const lk = $q('#lock');
    if (!lk) return;
    if (!lockInfo.isConnected) lk.appendChild(lockInfo);
    if (lk.classList.contains('hidden')) return;
    if (!on('lockinfo')) { lockInfo.textContent = ''; return; }
    const d = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    const b = batt ? ` · Battery ${Math.round(batt.level * 100)}%${batt.charging ? ' (charging)' : ''}` : '';
    lockInfo.textContent = d + b;
  }, 1000);

  const _lock = lockScreen;
  window.lockScreen = function () {
    clip = [];
    lsSet('winos-clip', []);
    undoStack.length = 0;
    return _lock.apply(this, arguments);
  };

  // ============================================================
  // VISIBLE 17: Update Center app. Lists all 40 updates with their controls.
  // ============================================================
  const UPDATES = [
    ['Visible', 'Start search finds files', 'Type in Start to find apps and files in one list.', null],
    ['Visible', 'Enter opens the top result', 'Press Enter in Start to open the first match.', null],
    ['Visible', 'Recent files in Start', 'Your last opened files appear in Start.', null],
    ['Visible', 'Most used apps', 'Start shows the five apps you open most.', null],
    ['Visible', 'Desktop clock', 'A large clock and date on the desktop.', 'deskclock'],
    ['Visible', 'Clipboard history', 'Press Win+V to see and reuse what you copied.', null],
    ['Visible', 'Undo prompt', 'Delete, move and rename show an Undo button.', null],
    ['Visible', 'Ctrl+Z undo', 'Press Ctrl+Z to undo the last file change.', null],
    ['Visible', 'Find in Notepad', 'Press Ctrl+F in Notepad to find text.', null],
    ['Visible', 'Display scale', 'Choose 90%, 100%, 110% or 125% size.', 'scale'],
    ['Visible', 'Automatic dark mode', 'Dark theme from 7 PM to 7 AM, light the rest of the day.', 'autodark'],
    ['Visible', 'Clock with seconds', 'The taskbar clock shows seconds.', 'seconds'],
    ['Visible', 'Interface sounds', 'Short tones when apps open and messages appear.', 'sounds'],
    ['Visible', 'Wallpaper slideshow', 'Changes the wallpaper to a picture from Pictures every 30 minutes.', 'slideshow'],
    ['Visible', 'Lock screen details', 'The lock screen shows the date and battery level.', 'lockinfo'],
    ['Visible', 'Keyboard shortcuts', 'Press F1 or Win+/ to see every shortcut.', null],
    ['Visible', 'Update Center', 'This app: every update in one place.', null],
    ['Visible', 'Focus mode', 'Hides everything except errors and undo messages.', 'focus'],
    ['Visible', 'Quick launch Win+1 to Win+9', 'Opens taskbar apps by their position.', null],
    ['Visible', 'Type to select in Explorer', 'Type a letter to jump to a file or folder.', null],
    ['Background', 'Undo history', 'The last 30 deletes, moves and renames can be undone.', null],
    ['Background', 'Notepad draft saving', 'Notepad text is saved as you type.', null],
    ['Background', 'File search index', 'Rebuilt automatically when files change.', null],
    ['Background', 'Disk check on startup', 'Repairs damaged folder records when WinOS starts.', null],
    ['Background', 'Persistent event log', 'Recent events are kept for Event Viewer.', null],
    ['Background', 'Offline app shell', 'WinOS loads from its cache when the network is off.', null],
    ['Background', 'Weather cache', 'Forecasts are reused for 10 minutes.', null],
    ['Background', 'Permission audit log', 'Every site permission request is written to permissions.log.', null],
    ['Background', 'Settings backup', 'Settings are backed up every 10 minutes.', null],
    ['Background', 'Lock clears private data', 'Clipboard and undo history are cleared on lock.', null],
    ['Background', 'Screensaver waits for media', 'The screensaver does not start while video or audio plays.', null],
    ['Background', 'Boot environment log', 'Records locale, time zone and screen size at startup.', null],
    ['Background', 'Save on tab hide', 'Changes are written to disk when the window is hidden.', null],
    ['Background', 'Storage monitor', 'Warns when browser storage is more than 85% full.', null],
    ['Background', 'Recent files tracking', 'Keeps the last 12 opened files.', null],
    ['Background', 'Usage counter', 'Counts app launches for the Most used row.', null],
    ['Background', 'Duplicate alert filter', 'The same message is shown once within 1.5 seconds.', null],
    ['Background', 'Battery saver', 'Turns off animations below 20% battery when not charging.', null],
    ['Background', 'Clock drift check', 'Compares the clock with system time every hour.', null],
    ['Background', 'Error burst guard', 'Warns when 20 or more errors happen within one minute.', null]
  ];

  const renderUpdates = body => {
    const row = ([vis, name, desc, flag]) => {
      let right;
      if (flag === 'scale') {
        const cur = st().uiScale || 100;
        right = `<select data-scale>${[90, 100, 110, 125].map(v => `<option value="${v}" ${v === cur ? 'selected' : ''}>${v}%</option>`).join('')}</select>`;
      } else if (flag) {
        right = `<input type="checkbox" data-flag="${flag}" ${on(flag) ? 'checked' : ''} aria-label="${esc2(name)}">`;
      } else {
        right = '<span class="upd-badge">Installed</span>';
      }
      return `<div class="upd"><div class="ud"><b>${esc2(name)}</b><span class="muted">${esc2(desc)}</span></div>${right}</div>`;
    };
    const vis = UPDATES.filter(u => u[0] === 'Visible').map(row).join('');
    const bg = UPDATES.filter(u => u[0] === 'Background').map(row).join('');
    body.innerHTML = `<div class="upd-wrap">
      <div class="upd-head"><div><h3>WinOS ${esc2(K.version)}</h3>
        <div class="muted">20 visible and 20 background updates are installed.</div></div>
        <div style="display:flex;gap:8px"><button class="upd-btn" data-check>Check for updates</button>
        <button class="upd-btn" data-folder>Install update from folder</button></div></div>
      <h4>Visible updates</h4>${vis}
      <h4>Background updates</h4>${bg}
    </div>`;
    body.onchange = e => {
      const t = e.target;
      if (t.dataset && t.dataset.flag) { setOn(t.dataset.flag, t.checked); applyAll(); }
      if (t.dataset && t.dataset.scale) { st().uiScale = +t.value; K.save(); applyScale(); }
    };
    body.onclick = async e => {
      if (e.target.closest('[data-folder]')) {
        if (!window.winos || !window.winos.updateFromFolder) return toast('Updates work in the WinOS desktop app');
        const r = await window.winos.updateFromFolder();
        return toast(r.updated ? `Update ${r.version} installed. Restart WinOS to finish.`
          : r.upToDate ? 'WinOS is already on this version' : (r.reason || 'Could not install the update'));
      }
      if (!e.target.closest('[data-check]')) return;
      if (!window.winos || !window.winos.checkUpdates) return toast('Update checks work in the WinOS desktop app');
      toast('Checking for updates...');
      const r = await window.winos.checkUpdates();
      toast(r.updated ? `Update ${r.version} downloaded. It applies the next time WinOS starts.`
        : r.upToDate ? 'WinOS is up to date' : (r.reason || 'Could not check for updates'));
    };
  };
  APPS.updates = { name: 'Update Center', icon: 'settings', render: renderUpdates, size: [660, 620], mem: 40 };

  // Reapply the visible settings after a change in the Update Center
  const applyAll = () => { deskClock(); autoDark(); applyScale(); slideshow(); };

  // ============================================================
  // BACKGROUND 4: disk check on startup
  // BACKGROUND 5: persisted event log
  // BACKGROUND 6: offline shell (sw.js)
  // BACKGROUND 7: weather cache
  // BACKGROUND 8: permission audit log (main.js)
  // BACKGROUND 9: settings backup
  // BACKGROUND 11: screensaver waits for media
  // BACKGROUND 12: boot environment log
  // BACKGROUND 13: save on tab hide
  // BACKGROUND 14: storage monitor
  // BACKGROUND 19: clock drift check
  // BACKGROUND 20: error burst guard
  // ============================================================
  const diskCheck = () => {
    let fixed = 0;
    const walk = node => {
      if (!node || node.type !== 'dir') return;
      if (!node.children || typeof node.children !== 'object') { node.children = {}; fixed++; }
      for (const k of Object.keys(node.children)) {
        const c = node.children[k];
        if (!c || typeof c !== 'object' || (c.type !== 'dir' && c.type !== 'file')) { delete node.children[k]; fixed++; continue; }
        walk(c);
      }
    };
    walk(K.s.fs);
    if (!Array.isArray(K.s.recycle)) { K.s.recycle = []; fixed++; }
    if (fixed) { K.save(); K.log('warn', 'disk', `Disk check repaired ${fixed} damaged record(s)`); }
    else K.log('info', 'disk', 'Disk check passed');
  };

  setInterval(() => {
    lsSet('winos-events', K.events().slice(0, 100).map(e => ({
      t: e.t instanceof Date ? e.t.toISOString() : String(e.t), level: e.level, src: e.src, msg: e.msg })));
  }, 5000);

  const _fetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : ((input && input.url) || '');
    const isGet = !init || !init.method || init.method.toUpperCase() === 'GET';
    if (!/open-meteo\.com/.test(url) || !isGet) return _fetch(input, init);
    const cache = lsGet('winos-wx', {});
    const hit = cache[url];
    if (hit && Date.now() - hit.t < 10 * 60 * 1000) {
      return Promise.resolve(new Response(hit.body, { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    return _fetch(input, init).then(async r => {
      if (r.ok) {
        const body = await r.clone().text();
        const c = lsGet('winos-wx', {});
        c[url] = { t: Date.now(), body };
        const keys = Object.keys(c);
        if (keys.length > 20) delete c[keys[0]];
        lsSet('winos-wx', c);
      }
      return r;
    });
  };

  setInterval(() => lsSet('winos-settings-backup', { at: new Date().toISOString(), settings: st() }), 10 * 60 * 1000);
  lsSet('winos-settings-backup', { at: new Date().toISOString(), settings: st() });

  setInterval(() => {
    const playing = [...document.querySelectorAll('video, audio')].some(el => !el.paused && !el.ended);
    if (playing) lastActivity = Date.now();
  }, 5000);

  document.addEventListener('visibilitychange', () => { if (document.hidden) K.flush(); });

  let storageWarned = false;
  const storageCheck = async () => {
    try {
      const e = await navigator.storage.estimate();
      if (e.quota && e.usage / e.quota > 0.85 && !storageWarned) {
        storageWarned = true;
        K.log('warn', 'storage', 'Browser storage is more than 85% full');
        toast('Storage is almost full. Delete files you no longer need.');
      }
    } catch {}
  };
  setInterval(storageCheck, 60000);

  setInterval(() => {
    const ms = Math.round(Date.now() - (performance.timeOrigin + performance.now()));
    K.log('info', 'clock', `Clock drift ${ms} ms`);
  }, 60 * 60 * 1000);

  let burstWarnAt = 0;
  setInterval(() => {
    const now = Date.now();
    const n = K.events().filter(e => e.level === 'error' && now - e.t.getTime() < 60000).length;
    if (n >= 20 && now - burstWarnAt > 5 * 60 * 1000) {
      burstWarnAt = now;
      K.log('warn', 'guard', `${n} errors in the last minute`);
      toast(`Many errors in the last minute (${n}). Check Event Viewer.`);
    }
  }, 15000);

  // BACKGROUND 15: recent files tracking, wrapped around openFile
  const _openFile = openFile;
  window.openFile = function (p) {
    try { addRecent(p); } catch {}
    return _openFile(p);
  };

  // ---------- start-up ----------
  buildIndex();
  diskCheck();
  applyScale();
  applyAll();
  lastDarkHour = -1;
  K.log('info', 'boot', `Locale ${navigator.language}, time zone ${Intl.DateTimeFormat().resolvedOptions().timeZone}, screen ${screen.width}x${screen.height}, started in ${Math.round(performance.now())} ms`);
  storageCheck();
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  K.log('info', 'updates', 'WinOS update 2 installed: 20 visible, 20 background');
})();
