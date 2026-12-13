// ============================================================
// WinOS polish layer: consistent app UI, feedback, Start and Settings,
// taskbar hover cards, and transitions for boot, lock and shutdown.
// Loaded last. It extends the shell through its global functions and DOM.
// ============================================================
(() => {
  const $p = s => document.querySelector(s);
  const escP = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const st = () => K.s.settings;

  // ---------- 1 and 2: consistent app styling and feedback ----------
  const style = document.createElement('style');
  style.textContent = `
    button{transition:background-color .15s,transform .08s,box-shadow .15s}
    button:active:not(:disabled){transform:scale(.97)}
    button:focus-visible,select:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid var(--accent,#2f7de1);outline-offset:1px}
    input:focus,select:focus,textarea:focus{border-color:var(--accent,#2f7de1)}
    .row{transition:background-color .12s}
    .row:hover{background:rgba(127,127,127,.12)}
    .tile{transition:background-color .15s,transform .15s}
    .tile:hover{background:rgba(127,127,127,.14)}
    .tile.kbd{background:rgba(47,125,225,.35);outline:1px solid var(--accent,#2f7de1)}
    ::-webkit-scrollbar{width:10px;height:10px}
    ::-webkit-scrollbar-thumb{background:rgba(127,127,127,.35);border-radius:8px;border:3px solid transparent;background-clip:content-box}
    ::-webkit-scrollbar-thumb:hover{background:rgba(127,127,127,.55);background-clip:content-box}
    .win .ttl .t{font-weight:500}
    #toast.err{border-left:3px solid #e5484d}
    #toast.ok{border-left:3px solid #3fb950}
    #progressBar{position:fixed;top:0;left:0;right:0;height:3px;z-index:13500;overflow:hidden;opacity:0;transition:opacity .2s;pointer-events:none}
    #progressBar.on{opacity:1}
    #progressBar::after{content:'';position:absolute;top:0;bottom:0;width:30%;background:var(--accent,#2f7de1);animation:pbSlide 1.1s linear infinite}
    @keyframes pbSlide{from{left:-30%}to{left:100%}}
    #tbCard{position:fixed;display:none;min-width:200px;max-width:280px;background:var(--panel);border:1px solid var(--border);border-radius:10px;padding:10px 12px;box-shadow:0 12px 30px rgba(0,0,0,.4);z-index:9800;backdrop-filter:blur(20px)}
    #tbCard .tt{font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #tbCard .ta{font-size:12px;opacity:.65;margin:2px 0 8px}
    #tbCard button{background:rgba(127,127,127,.18);color:inherit;border:0;border-radius:6px;padding:5px 10px;margin-right:6px;cursor:pointer;font-size:12px}
    #tbCard button.x:hover{background:#e5484d;color:#fff}
    #allAppsBtn{margin:6px 0 2px;background:rgba(127,127,127,.16);color:inherit;border:0;border-radius:6px;padding:6px 10px;cursor:pointer;font-size:12px}
    .set-nav{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}
    .set-nav button{background:rgba(127,127,127,.16);color:inherit;border:0;border-radius:14px;padding:5px 11px;cursor:pointer;font-size:12px}
    #lock.hidden,#boot.hidden,#off.hidden{display:flex!important;opacity:0;pointer-events:none;transition:opacity .45s ease}
    #boot .logo{animation:bootIn .9s ease-out}
    @keyframes bootIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
    .bootbar{position:relative;width:180px;height:3px;background:rgba(255,255,255,.2);overflow:hidden;border-radius:2px}
    .bootbar i{position:absolute;top:0;bottom:0;width:40%;background:#fff;animation:bootSlide 1.2s ease-in-out infinite}
    @keyframes bootSlide{from{left:-40%}to{left:100%}}
  `;
  document.head.appendChild(style);

  const bar = document.createElement('div');
  bar.id = 'progressBar';
  document.body.appendChild(bar);
  let busyCount = 0;
  // Shows the top progress bar while a Windows-side operation runs
  window.busy = promise => {
    busyCount++;
    bar.classList.add('on');
    return Promise.resolve(promise).finally(() => {
      busyCount = Math.max(0, busyCount - 1);
      if (!busyCount) bar.classList.remove('on');
    });
  };

  const _toast = toast;
  const ERR = /error|fail|could not|cannot|denied|too large|not found|did not/i;
  window.toast = function (msg) {
    _toast(msg);
    const el = $p('#toast');
    if (el) { el.classList.toggle('err', ERR.test(msg)); el.classList.toggle('ok', !ERR.test(msg) && /saved|added|started|installed|copied|removed|connected|restored/i.test(msg)); }
  };

  // ---------- 2: taskbar hover card (title, minimize, close) ----------
  const card = document.createElement('div');
  card.id = 'tbCard';
  document.body.appendChild(card);
  let cardWin = null, hideT = null;
  const findWinByBtn = btn => [...wins.values()].find(w => w.btn === btn);
  const showCard = (btn) => {
    clearTimeout(hideT);
    const w = findWinByBtn(btn);
    if (!w) { card.style.display = 'none'; return; }
    cardWin = w;
    const title = (w.el.querySelector('.t') || {}).textContent || w.app;
    card.innerHTML = `<div class="tt">${escP(title)}</div><div class="ta">${escP(APPS[w.app] ? APPS[w.app].name : w.app)}</div>
      <button data-min>Minimize</button><button class="x" data-close>Close</button>`;
    card.style.display = 'block';
    const r = btn.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.innerWidth - 290, r.left + r.width / 2 - 120));
    card.style.left = left + 'px';
    card.style.top = 'auto';
    card.style.bottom = (window.innerHeight - r.top + 8) + 'px';
  };
  const hideCard = () => { hideT = setTimeout(() => { card.style.display = 'none'; cardWin = null; }, 180); };
  $p('#taskItems').addEventListener('mouseover', e => { const b = e.target.closest('.tbtn'); if (b) showCard(b); });
  $p('#taskItems').addEventListener('mouseleave', hideCard);
  card.addEventListener('mouseenter', () => clearTimeout(hideT));
  card.addEventListener('mouseleave', hideCard);
  card.addEventListener('click', e => {
    if (!cardWin) return;
    if (e.target.closest('[data-min]')) minimize(cardWin);
    if (e.target.closest('[data-close]')) closeWin(cardWin);
    card.style.display = 'none';
  });

  // ---------- 3: Start: categories, All apps, ranked search, keyboard navigation ----------
  const GROUPS = [
    ['Productivity', ['calendar', 'todo', 'notes', 'converter', 'calc', 'notepad']],
    ['Games', ['library', 'blacksite']],
    ['Internet', ['browser', 'zoom', 'winai']],
    ['Media', ['camera', 'gallery', 'mediaplayer', 'paint', 'weather']],
    ['Linux', ['linux', 'terminal']],
    ['Fun', ['snake', 'ttt', 'memory', 'dice']],
    ['Tools', ['timer', 'worldclock', 'charmap', 'colours', 'findfiles', 'texttools', 'typing']],
    ['System', ['explorer', 'settings', 'personalise', 'taskmgr', 'events', 'recycle', 'clock', 'updates', 'cast', 'emulator']]
  ];
  let allMode = false;
  let kbdIdx = -1;
  const tileHTML = id => `<button class="tile" data-app="${id}"><span class="tic">${ICON(APPS[id].icon, 28)}</span><span>${escP(APPS[id].name)}</span></button>`;
  const ensureAllBtn = () => {
    let b = $p('#allAppsBtn');
    if (!b) {
      b = document.createElement('button');
      b.id = 'allAppsBtn';
      b.onclick = () => { allMode = !allMode; kbdIdx = -1; renderStart($p('#startSearch').value); };
      $p('#pinned').before(b);
    }
    b.textContent = allMode ? '‹ Pinned' : 'All apps ›';
    return b;
  };
  const renderAll = filter => {
    const f = (filter || '').trim().toLowerCase();
    const ids = Object.keys(APPS).filter(id => !APPS[id].hidden && (!f || APPS[id].name.toLowerCase().includes(f)));
    const used = new Set();
    let html = '';
    for (const [name, list] of [...GROUPS, ['More', ids]]) {
      const items = (name === 'More' ? ids : list).filter(id => ids.includes(id) && !used.has(id));
      items.forEach(id => used.add(id));
      if (items.length) html += `<h4>${name}</h4>` + items.map(tileHTML).join('');
    }
    $p('#pinned').innerHTML = html || '<div class="none">No apps match your search.</div>';
  };
  const rankTiles = filter => {
    const f = (filter || '').trim().toLowerCase();
    if (!f) return;
    const tiles = [...$p('#pinned').querySelectorAll('.tile')];
    const score = t => {
      const n = (APPS[t.dataset.app] ? APPS[t.dataset.app].name : '').toLowerCase();
      if (n === f) return 0;
      if (n.startsWith(f)) return 1;
      if (n.split(/\s+/).some(w => w.startsWith(f))) return 2;
      return 3;
    };
    tiles.sort((a, b) => score(a) - score(b)).forEach(t => $p('#pinned').appendChild(t));
  };
  const _renderStart = renderStart;
  window.renderStart = function (filter) {
    _renderStart(filter);
    ensureAllBtn();
    const wf = $p('#wfRow');
    if (wf) wf.style.display = allMode ? 'none' : '';
    if (allMode) renderAll(filter);
    else rankTiles(filter);
  };
  document.addEventListener('keydown', e => {
    const startOpen = $p('#start') && $p('#start').classList.contains('open');
    if (!startOpen) return;
    const tiles = [...$p('#pinned').querySelectorAll('.tile')];
    if (!tiles.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); kbdIdx = (kbdIdx + 1) % tiles.length; }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); kbdIdx = kbdIdx <= 0 ? tiles.length - 1 : kbdIdx - 1; }
    else if (e.key === 'Enter' && kbdIdx >= 0 && tiles[kbdIdx]) {
      e.preventDefault();
      e.stopImmediatePropagation();
      tiles[kbdIdx].click();
      return;
    } else return;
    tiles.forEach((t, i) => t.classList.toggle('kbd', i === kbdIdx));
    tiles[kbdIdx].scrollIntoView({ block: 'nearest' });
  }, true);

  // ---------- 3: Settings sections (Network, Storage, Date and time, Privacy, About) ----------
  const slug = s => s.toLowerCase().replace(/\W+/g, '-');
  const addSettingsSections = body => {
    const set = body.querySelector('.set');
    if (!set || set.dataset.extended) return;
    set.dataset.extended = '1';
    const sections = [
      ['Network', 'network', `<div class="opt"><label>Status</label><span data-net>${navigator.onLine ? 'Connected' : 'Offline'}</span>
        <span class="muted">Wi-Fi and Bluetooth are managed by Windows.</span></div>`],
      ['Storage', 'folder', `<div class="opt"><label>Browser storage</label><span data-stor>Calculating...</span></div>
        <div class="opt"><label>Recycle Bin</label><button data-empty>Empty Recycle Bin</button><span class="muted">Permanently deletes items in the Recycle Bin</span></div>`],
      ['Date and time', 'clock', `<div class="opt"><label>Time zone</label><span>${escP(Intl.DateTimeFormat().resolvedOptions().timeZone)}</span>
        <span class="muted">Follows this PC's time zone</span></div>`],
      ['Privacy', 'shield', `<div class="opt"><label>Clipboard history</label><button data-clear-clip>Clear</button></div>
        <div class="opt"><label>Recent files</label><button data-clear-recent>Clear</button></div>
        <div class="opt"><label>Permission log</label><span class="muted">Saved as permissions.log in the app data folder</span></div>`],
      ['About', 'info', `<div class="opt"><label>WinOS</label><span>Version ${escP(K.version)}</span></div>
        <div class="opt"><label>Kernel</label><span data-kernel>Checking...</span></div>
        <div class="opt"><label>Updates</label><button data-updates>Open Update Center</button></div>`]
    ];
    const nav = document.createElement('div');
    nav.className = 'set-nav';
    nav.innerHTML = sections.map(([t]) => `<button data-jump="${slug(t)}">${t}</button>`).join('');
    set.appendChild(nav);
    for (const [title, icon, html] of sections) {
      const h = document.createElement('h3');
      h.id = 'sec-' + slug(title);
      h.innerHTML = `${ICON(icon, 16)} ${title}`;
      const d = document.createElement('div');
      d.innerHTML = html;
      set.appendChild(h);
      set.appendChild(d);
    }
    // Storage usage: text bytes on the virtual disk plus the browser's own estimate
    const usedText = JSON.stringify(K.s.fs).length;
    const stor = set.querySelector('[data-stor]');
    const fill = async () => {
      let extra = '';
      try {
        const e = await navigator.storage.estimate();
        extra = ` · browser uses ${(e.usage / 1048576).toFixed(1)} MB of ${(e.quota / 1073741824).toFixed(1)} GB`;
      } catch {}
      if (stor) stor.textContent = `Virtual disk ${(usedText / 1024).toFixed(0)} KB${extra}`;
    };
    fill();
    const net = () => { const el = set.querySelector('[data-net]'); if (el) el.textContent = navigator.onLine ? 'Connected' : 'Offline'; };
    addEventListener('online', net); addEventListener('offline', net);
    const kern = set.querySelector('[data-kernel]');
    if (window.winos && window.winos.wslRun) {
      window.winos.wslRun('uname -r').then(r => { if (kern) kern.textContent = r.ok ? 'Linux ' + r.stdout.trim() + ' (WSL2)' : 'Not connected'; });
    } else if (kern) kern.textContent = 'Linux kernel available in the Windows app';
    set.addEventListener('click', e => {
      const j = e.target.closest('[data-jump]');
      if (j) { const h = document.getElementById('sec-' + j.dataset.jump); if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
      if (e.target.closest('[data-empty]')) {
        const r = K.fs.emptyRecycle();
        toast(r && r.ok === false ? r.error : 'Recycle Bin emptied');
        return fill();
      }
      if (e.target.closest('[data-clear-clip]')) { try { localStorage.setItem('winos-clip', '[]'); } catch {} return toast('Clipboard history cleared'); }
      if (e.target.closest('[data-clear-recent]')) { try { localStorage.removeItem('winos-recent'); } catch {} return toast('Recent files cleared'); }
      if (e.target.closest('[data-updates]')) return openApp('updates');
    });
  };
  const settingsRender = APPS.settings.render;
  APPS.settings.render = (b, a) => { settingsRender(b, a); addSettingsSections(b); };

  // ---------- 5: transitions for boot, lock and shutdown ----------
  const bootEl = $p('#boot');
  if (bootEl && !bootEl.querySelector('.bootbar')) {
    const bb = document.createElement('div');
    bb.className = 'bootbar';
    bb.innerHTML = '<i></i>';
    bootEl.appendChild(bb);
  }
  const powerMenu = $p('#powerMenu');
  const lockEl = $p('#lock');
  if (lockEl) {
    // When the lock screen goes away, the desktop fades in
    new MutationObserver(() => {
      if (lockEl.classList.contains('hidden')) {
        document.body.animate([{ opacity: 0.4, transform: 'scale(1.01)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: 'ease-out' });
      }
    }).observe(lockEl, { attributes: true, attributeFilter: ['class'] });
  }

  // ---------- 4a: drag a desktop file into a window ----------
  const dstyle = document.createElement('style');
  dstyle.textContent = `
    .dragghost{position:fixed;pointer-events:none;background:var(--panel);border:1px solid var(--border);border-radius:6px;padding:4px 8px;font-size:12px;z-index:12000;box-shadow:0 6px 16px rgba(0,0,0,.35)}
    .icon.dragging{opacity:.45}
    .win.dropwin{outline:2px dashed var(--accent,#2f7de1);outline-offset:2px}
    #snapPreview{position:fixed;display:none;pointer-events:none;border:2px solid var(--accent,#2f7de1);background:rgba(47,125,225,.18);border-radius:8px;z-index:9000;transition:left .12s,top .12s,width .12s,height .12s}
  `;
  document.head.appendChild(dstyle);

  const winOfEl = el => el && el.closest ? [...wins.values()].find(w => w.el === el.closest('.win')) || null : null;
  const winAt = (x, y) => winOfEl(document.elementFromPoint(x, y));
  let lastDrop = null;
  const highlightWin = w => {
    if (lastDrop && lastDrop !== w) lastDrop.el.classList.remove('dropwin');
    if (w) w.el.classList.add('dropwin');
    lastDrop = w;
  };
  const tagDesktopFiles = () => {
    const d = K.fs.get(['Desktop']);
    if (!d) return;
    document.querySelectorAll('#desktop .icon').forEach(el => {
      const label = (el.querySelector('.lb') || {}).textContent || '';
      if (d.children[label] && !el.dataset.file) el.dataset.file = label;
    });
  };
  const _renderDesktop = renderDesktop;
  window.renderDesktop = function () { _renderDesktop(); tagDesktopFiles(); };
  tagDesktopFiles();

  // Finds a folder by its name, for dropping onto an Explorer window that shows that folder
  const findFolderByName = name => {
    let found = [];
    const walk = (node, path) => {
      for (const [k, v] of Object.entries(node.children || {})) {
        const p = [...path, k];
        if (p[0] === 'Windows') continue;
        if (v.type === 'dir') { if (k === name) found.push(p); walk(v, p); }
      }
    };
    walk(K.s.fs, []);
    return found.length === 1 ? found[0] : null;
  };
  const attachToWinAI = async (w, path) => {
    const node = K.fs.get(path);
    const frame = w.el.querySelector('iframe');
    if (!frame || !frame.contentWindow) return false;
    let dataUrl;
    if (typeof node.content === 'string' && !/^data:/.test(node.content)) {
      dataUrl = 'data:text/plain;charset=utf-8;base64,' + btoa(unescape(encodeURIComponent(node.content)));
    } else {
      dataUrl = await K.fs.read(node);
    }
    if (!dataUrl) return false;
    frame.contentWindow.postMessage({ type: 'winos-attach', name: path[path.length - 1], mime: node.mime || 'text/plain', dataUrl }, '*');
    return true;
  };
  const dropFileOnWindow = async (w, path) => {
    const node = K.fs.get(path);
    if (!node) return;
    const name = path[path.length - 1];
    const ext = name.split('.').pop().toLowerCase();
    if (w.app === 'explorer') {
      const title = ((w.el.querySelector('.t') || {}).textContent || '');
      const dest = title === 'This PC' ? null : findFolderByName(title);
      if (!dest) return toast('Could not tell which folder this window shows. Drag it into the folder from inside Explorer.');
      const r = K.fs.move(path, dest);
      return toast(r.ok ? `Moved "${name}" to ${title}` : r.error);
    }
    if (w.app === 'winai') {
      if (node.type === 'dir') return toast('Folders cannot be attached to Win AI.');
      const ok = await attachToWinAI(w, path);
      return toast(ok ? `Attached ${name} to Win AI` : 'Win AI is not ready yet. Try again in a moment.');
    }
    if (w.app === 'browser' || w.app === 'zoom') return toast(`${APPS[w.app].name} cannot receive files yet.`);
    if (node.type === 'dir') return toast('Folders can only be dropped onto File Explorer or Win AI.');
    if (w.app === 'notepad') return openApp('notepad', { file: path });
    if (w.app === 'paint' && /^(png|jpe?g|gif|bmp|webp)$/.test(ext)) return openApp('paint', { file: path });
    if (w.app === 'mediaplayer' && /^(mp4|webm|mov|ogv|mkv|mp3|wav|ogg|m4a|flac|aac)$/.test(ext)) return openApp('mediaplayer', { file: path });
    if (w.app === 'webapp' && /^html?$/.test(ext)) return openApp('webapp', { file: path });
    openFile(path);
  };
  const dropOnWindow = (w, name) => dropFileOnWindow(w, ['Desktop', name]);
  // Called by system.js when a file dragged from an Explorer window is dropped outside a folder
  window.dropOutsideExplorer = (path, x, y) => {
    const w = winAt(x, y);
    if (!w || w.app === 'explorer') return toast('Drop it on a folder, or inside a folder window, to move it.');
    dropFileOnWindow(w, path);
  };
  let dragSrc = null, dragGhost = null;
  document.addEventListener('pointerdown', e => {
    const ic = e.target.closest && e.target.closest('#desktop .icon[data-file]');
    if (!ic || e.button !== 0) return;
    dragSrc = { el: ic, x: e.clientX, y: e.clientY, name: ic.dataset.file };
  }, true);
  document.addEventListener('pointermove', e => {
    if (!dragSrc) return;
    if (!dragGhost) {
      if (Math.hypot(e.clientX - dragSrc.x, e.clientY - dragSrc.y) < 6) return;
      dragGhost = document.createElement('div');
      dragGhost.className = 'dragghost';
      dragGhost.textContent = dragSrc.name;
      document.body.appendChild(dragGhost);
      dragSrc.el.classList.add('dragging');
    }
    dragGhost.style.left = (e.clientX + 14) + 'px';
    dragGhost.style.top = (e.clientY + 14) + 'px';
    highlightWin(winAt(e.clientX, e.clientY));
  });
  document.addEventListener('pointerup', e => {
    if (!dragSrc) return;
    const src = dragSrc, ghost = dragGhost;
    dragSrc = null; dragGhost = null;
    src.el.classList.remove('dragging');
    if (!ghost) return;
    ghost.remove();
    const w = winAt(e.clientX, e.clientY);
    highlightWin(null);
    if (w) dropOnWindow(w, src.name);
  });

  // ---------- 4b: snap preview outlines while dragging a window ----------
  const preview = document.createElement('div');
  preview.id = 'snapPreview';
  document.body.appendChild(preview);
  let titleDrag = null;
  document.addEventListener('pointerdown', e => {
    const tb = e.target.closest && e.target.closest('.win .tb');
    if (!tb || e.target.closest('.ctl')) { titleDrag = null; return; }
    titleDrag = winOfEl(tb);
  }, true);
  const showSnap = (side) => {
    const H = window.innerHeight - 48;
    const geo = side === 'left' ? { left: 0, width: window.innerWidth / 2 }
      : side === 'right' ? { left: window.innerWidth / 2, width: window.innerWidth / 2 }
      : { left: 0, width: window.innerWidth };
    Object.assign(preview.style, { display: 'block', top: '0px', height: H + 'px', left: geo.left + 'px', width: geo.width + 'px' });
  };
  document.addEventListener('pointermove', e => {
    if (!titleDrag || !(e.buttons & 1) || titleDrag.max) { preview.style.display = 'none'; return; }
    if (e.clientX <= 4) showSnap('left');
    else if (e.clientX >= window.innerWidth - 4) showSnap('right');
    else if (e.clientY <= 4) showSnap('max');
    else preview.style.display = 'none';
  });
  document.addEventListener('pointerup', () => { titleDrag = null; preview.style.display = 'none'; });

  // ---------- 5b: real shutdown and restart of the WinOS desktop ----------
  // Apps are closed the normal way (so they can clean up), state is saved, then the desktop
  // shuts down or reloads. This restarts WinOS itself, not the computer.
  const gracefulPower = kind => {
    $p('#powerMenu').classList.add('hidden');
    toggleStart(false);
    toast(kind === 'restart' ? 'Restarting WinOS...' : 'Shutting down WinOS...');
    [...wins.values()].forEach(w => { try { closeWin(w); } catch {} });
    K.flush();
    K.log('info', 'power', kind === 'restart' ? 'Restart requested' : 'Shut down requested');
    document.body.animate([{ opacity: 1 }, { opacity: 0.35 }], { duration: 500, easing: 'ease-in', fill: 'forwards' });
    setTimeout(() => {
      if (kind === 'restart') location.reload();
      else $p('#off').classList.remove('hidden');
    }, 600);
  };
  if (powerMenu) {
    powerMenu.addEventListener('click', e => {
      const p = e.target.closest('[data-p]');
      const kind = p && p.dataset.p;
      if (kind !== 'shutdown' && kind !== 'restart') return;
      e.stopImmediatePropagation();
      e.preventDefault();
      gracefulPower(kind);
    }, true);
  }

  // ---------- 6: app icons in colour ----------
  const winEnv = () => window.winos || {};
  const cssBlock = document.createElement('style');
  cssBlock.textContent = `
    .ict{display:inline-grid;place-items:center;vertical-align:middle;flex:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 1px 3px rgba(0,0,0,.28)}
    .ict svg{color:#fff;stroke:#fff}
    #updateNote{position:fixed;top:16px;right:16px;width:330px;background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:14px 16px;box-shadow:0 14px 34px rgba(0,0,0,.4);z-index:9900;backdrop-filter:blur(20px)}
    #updateNote .un-t{font-weight:600;font-size:15px}
    #updateNote .un-m{font-size:13px;opacity:.8;margin:6px 0 12px;line-height:1.4}
    #updateNote .un-b{display:flex;justify-content:flex-end;gap:8px}
    #updateNote button{padding:7px 13px;border-radius:8px;border:0;cursor:pointer;font-size:13px;background:rgba(127,127,127,.18);color:inherit}
    #updateNote .un-ok{background:var(--accent,#2f7de1);color:#fff}
    .pw-ov{position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;z-index:14000}
    .pw-box{width:380px;max-width:92vw;background:var(--panel);border:1px solid var(--border);border-radius:14px;padding:20px;box-shadow:0 18px 40px rgba(0,0,0,.45)}
    .pw-t{font-weight:600;font-size:16px}
    .pw-m{font-size:13px;opacity:.85;margin:6px 0 12px;line-height:1.45}
    .pw-in{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:8px;border:1px solid var(--border);background:rgba(127,127,127,.12);color:inherit;font-size:14px}
    .pw-err{color:#e5484d;font-size:12px;min-height:18px;margin:6px 0}
    .pw-btns{display:flex;justify-content:flex-end;gap:8px}
    .pw-btns button{padding:8px 14px;border-radius:8px;border:0;cursor:pointer;font-size:13px}
    .pw-btns [data-no]{background:rgba(127,127,127,.18);color:inherit}
    .pw-ok{background:var(--accent,#2f7de1);color:#fff}
  `;
  document.head.appendChild(cssBlock);

  const ICON_COLOURS = {
    ai: '#14b8a6', game: '#8b5cf6', folder: '#f5a524', file: '#8fa3bf', notepad: '#3b82f6',
    calc: '#64748b', paint: '#ec4899', terminal: '#1f2937', settings: '#6b7280', clock: '#0ea5e9',
    recycle: '#22c55e', globe: '#2563eb', download: '#0891b2', camera: '#334155', gallery: '#f472b6',
    media: '#f97316', weather: '#38bdf8', zoom: '#2d8cff', taskmgr: '#16a34a', events: '#e11d48',
    update: '#84cc16', wallpaper: '#a855f7', screen: '#0891b2', network: '#0284c7', shield: '#475569',
    info: '#0ea5e9', exe: '#dc2626', chip: '#7c3aed', mail: '#3b82f6', check: '#22c55e', pc: '#0d9488',
    image: '#f43f5e', user: '#0ea5e9', search: '#64748b', lock: '#475569', power: '#ef4444'
  };
  const colourFor = name => {
    if (ICON_COLOURS[name]) return ICON_COLOURS[name];
    let h = 0;
    for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return `hsl(${h} 62% 48%)`;
  };
  const APP_ICON_NAMES = new Set(Object.values(APPS).map(a => a.icon));
  const _ICON = ICON;
  window.ICON = function (name, size = 20) {
    const svg = _ICON(name, size);
    if (size < 16 || !APP_ICON_NAMES.has(name)) return svg;
    return `<span class="ict" style="width:${size}px;height:${size}px;border-radius:${Math.round(size * 0.26)}px;background:${colourFor(name)}">${svg}</span>`;
  };
  // Re-draw the visible icons so they pick up the colour
  if (typeof renderDesktop === 'function') renderDesktop();
  if (typeof renderTaskbarPinned === 'function') renderTaskbarPinned();

  // ---------- 7: password check before running a risky file ----------
  const askPassword = (message, title) => new Promise(resolve => {
    const ov = document.createElement('div');
    ov.className = 'pw-ov';
    ov.innerHTML = `<div class="pw-box"><div class="pw-t">${escP(title || 'Confirm it is you')}</div>
      <div class="pw-m">${escP(message)}</div>
      <input type="password" class="pw-in" placeholder="Your WinOS password" autocomplete="off">
      <div class="pw-err"></div>
      <div class="pw-btns"><button data-no>Cancel</button><button class="pw-ok" data-yes>Continue</button></div></div>`;
    document.body.appendChild(ov);
    const inp = ov.querySelector('.pw-in');
    const err = ov.querySelector('.pw-err');
    const close = v => { ov.remove(); resolve(v); };
    const go = async () => {
      if (!inp.value) { err.textContent = 'Type your password to continue.'; return; }
      const ok = await K.auth.check(inp.value);
      if (ok) return close(true);
      inp.value = '';
      err.textContent = 'That password is wrong.';
      inp.focus();
    };
    ov.querySelector('[data-no]').onclick = () => close(false);
    ov.querySelector('[data-yes]').onclick = go;
    inp.onkeydown = e => { if (e.key === 'Enter') go(); if (e.key === 'Escape') close(false); };
    setTimeout(() => inp.focus(), 0);
  });
  const SAFE_FILE = /\.(png|jpe?g|gif|bmp|webp|txt|mp4|webm|mov|ogv|mkv)$/i;
  const _openFileNow = openFile;
  window.openFile = async function (p) {
    const node = K.fs.get(p);
    const name = p[p.length - 1];
    // Programs stored in WinOS are not real files on this PC, so they cannot be started here
    if (/\.exe$/i.test(name)) {
      if (!window.winos || !window.winos.runExe) return showMessage('Cannot run ' + name, 'Programs only run in the WinOS desktop app (npm start), not in a regular browser.');
      if ([...wins.values()].some(w => w.app === 'embed')) return toast('Close the program running in Run inside WinOS first.');
      const dataUrl = await K.fs.read(node);
      const r = await window.winos.runExe(name, dataUrl);
      if (!r.ok) { if (r.error !== 'Cancelled') showMessage('Cannot run ' + name, r.error); return; }
      return openApp('embed', { exe: r.path });
    }
    if (!node || node.type !== 'file' || SAFE_FILE.test(name)) return _openFileNow(p);
    const ok = await askPassword(`"${name}" is not a picture, video or text file, so it could run code on your PC. Enter your WinOS password to open it anyway.`, 'Open this file?');
    if (ok) return _openFileNow(p);
    toast('Opening cancelled');
  };

  // Other files (embed.js, Run inside WinOS) use the same password box
  window.askPassword = askPassword;

  // ---------- 8: download scanning (ClamAV in Ubuntu when installed, basic name check otherwise) ----------
  const DANGER_EXT = /\.(exe|msi|bat|cmd|com|scr|pif|ps1|vbs|vbe|js|jse|wsf|wsh|hta|lnk|jar|dll|reg|cpl|msp|apk|sh|app|dmg|iso|img)$/i;
  const DOUBLE_EXT = /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|txt|mp4|mp3|zip)\.(exe|scr|bat|cmd|com|js|vbs|ps1|hta|lnk|jar|msi)$/i;
  const KEYWORDS = /(crack|keygen|patch|cheat|activator|loader)/i;
  const heuristicVerdict = name => {
    if (DOUBLE_EXT.test(name)) return { level: 'malicious', reason: 'a program hidden behind a document or picture extension' };
    if (DANGER_EXT.test(name) && KEYWORDS.test(name)) return { level: 'suspicious', reason: 'a program whose name suggests a cracked or modified app' };
    if (DANGER_EXT.test(name)) return { level: 'suspicious', reason: `a .${name.split('.').pop()} file, which can run code on your PC` };
    return { level: 'clean' };
  };
  window.downloadGate = async d => {
    let clam = { engine: 'none' };
    if (winEnv().scanFile) { try { clam = await winEnv().scanFile({ name: d.name, dataUrl: d.dataUrl }); } catch {} }
    let ok;
    if (clam.engine === 'clamav' && clam.infected) {
      ok = await askPassword(`ClamAV found a threat in "${d.name}": ${clam.reason}. Enter your WinOS password to save it anyway.`, 'Possible virus');
    } else {
      const h = heuristicVerdict(d.name);
      if (h.level === 'clean') {
        toast(clam.engine === 'clamav' ? `Scanned ${d.name}: no threats found (ClamAV)` : `Checked ${d.name}: no threats found. Install ClamAV in Ubuntu for full virus scanning.`);
        return true;
      }
      ok = await askPassword(`WinOS checked "${d.name}" and found ${h.reason}. Enter your WinOS password to save it anyway.`, h.level === 'malicious' ? 'Possible threat' : 'Check this download');
    }
    if (!ok) toast(`Blocked the download of ${d.name}`);
    return ok;
  };

  // ---------- 9: update notice (from updater.js, which checks a signed update) ----------
  const showUpdateNote = info => {
    if (document.getElementById('updateNote')) return;
    const n = document.createElement('div');
    n.id = 'updateNote';
    n.innerHTML = `<div class="un-t">Update ready</div>
      <div class="un-m">WinOS ${escP(info.version)} is downloaded and checked. Restart WinOS to finish installing it.</div>
      <div class="un-b"><button data-later>Later</button><button class="un-ok" data-restart>Restart now</button></div>`;
    document.body.appendChild(n);
    n.querySelector('[data-later]').onclick = () => n.remove();
    n.querySelector('[data-restart]').onclick = () => { K.flush(); location.reload(); };
  };
  if (winEnv().onUpdate) winEnv().onUpdate(showUpdateNote);

  K.log('info', 'updates', 'WinOS polish layer installed: app styling, feedback, Start, Settings, transitions');
})();
