// ============================================================
// WinOS batch 3: game library, productivity apps, personalisation, Ubuntu (WSL2) tools.
// Loaded after features.js. Adds apps to the APPS registry.
// ============================================================
(() => {
  const esc3 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const winEnv = () => window.winos || {};
  const shq = s => "'" + String(s).replace(/'/g, "'\\''") + "'";
  const tildeq = p => p.startsWith('~/') ? '~/' + shq(p.slice(2)) : shq(p);
  const fmtTime = s => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h} h ${m} min` : `${m} min`; };
  const onlyDesktop = () => toast('This works in the WinOS desktop app on Windows (npm start).');

  // ---------- styles ----------
  const style = document.createElement('style');
  style.textContent = `
    .app-pad{padding:12px;overflow:auto;height:100%;box-sizing:border-box}
    .app-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}
    .app-btn{background:var(--accent,#2f7de1);color:#fff;border:0;border-radius:6px;padding:7px 12px;cursor:pointer;font-size:13px}
    .app-btn.ghost{background:rgba(255,255,255,.1);color:inherit;border:1px solid rgba(255,255,255,.2)}
    .app-in{background:rgba(255,255,255,.08);color:inherit;border:1px solid rgba(255,255,255,.2);border-radius:6px;padding:6px 8px;font-size:13px}
    .gcard{display:flex;align-items:center;gap:12px;padding:12px;border-radius:10px;background:rgba(255,255,255,.06);margin-bottom:8px}
    .gcard .gi{width:44px;height:44px;border-radius:10px;background:var(--accent,#2f7de1);display:grid;place-items:center;color:#fff;flex:none}
    .gcard .gn{flex:1;min-width:0}
    .gcard .gn small{display:block;opacity:.65;font-size:12px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .muted2{opacity:.65;font-size:12px}
    .cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
    .cal-grid .dh{text-align:center;font-size:12px;opacity:.6}
    .cal-grid .dc{min-height:56px;border-radius:6px;background:rgba(255,255,255,.05);padding:4px;font-size:12px;cursor:pointer;overflow:hidden}
    .cal-grid .dc.today{outline:2px solid var(--accent,#2f7de1)}
    .cal-grid .dc.blank{background:transparent;cursor:default}
    .cal-grid .ev{display:block;background:var(--accent,#2f7de1);color:#fff;border-radius:3px;padding:1px 3px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .todo-row{display:flex;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.08)}
    .todo-row.done span{text-decoration:line-through;opacity:.55}
    .todo-row span{flex:1}
    .note{background:#fff3a8;color:#222;border-radius:8px;padding:10px;margin-bottom:8px;position:relative}
    .note textarea{width:100%;min-height:70px;background:transparent;border:0;resize:vertical;color:#222;font:14px system-ui}
    .note button{position:absolute;top:4px;right:8px;border:0;background:none;cursor:pointer;color:#555;font-size:16px}
    .swatch{width:34px;height:34px;border-radius:50%;border:2px solid transparent;cursor:pointer}
    .swatch.on{border-color:#fff;box-shadow:0 0 0 2px var(--accent,#2f7de1)}
    .pre{white-space:pre-wrap;font:12px ui-monospace,Consolas,monospace;background:rgba(0,0,0,.25);padding:8px;border-radius:6px;max-height:300px;overflow:auto}
  `;
  document.head.appendChild(style);

  // ============================================================
  // 1-7: Game library. Programs run from their real .exe on this PC.
  // ============================================================
  const LIB_KEY = 'winos-library';
  const getLib = () => lsGet(LIB_KEY, []);
  const saveLib = l => lsSet(LIB_KEY, l);
  let libRefresh = null;
  if (winEnv().onLibExit) winEnv().onLibExit(d => {
    const l = getLib();
    const g = l.find(x => x.exe === d.exePath);
    if (g) { g.seconds = (g.seconds || 0) + d.seconds; saveLib(l); toast(`${g.name} closed. Played ${fmtTime(d.seconds)}`); }
    if (libRefresh) libRefresh();
  });

  function renderLibrary(body, api) {
    api.setTitle('Game Library');
    body.innerHTML = `<div class="app-pad">
      <div class="app-bar">
        <button class="app-btn" data-a="install">Install from installer…</button>
        <button class="app-btn ghost" data-a="add">Add an installed program…</button>
        <button class="app-btn ghost" data-a="uninstall">Uninstall programs…</button>
      </div>
      <div class="muted2" style="margin-bottom:8px">Installers and programs are picked from this PC's real disk. Programs run on Windows.</div>
      <div data-list></div></div>`;
    const list = body.querySelector('[data-list]');
    const draw = () => {
      const l = getLib();
      list.innerHTML = l.length ? l.map((g, i) => `<div class="gcard">
          <div class="gi">${ICON('game', 22)}</div>
          <div class="gn"><b>${esc3(g.name)}</b><small>${g.seconds ? 'Played ' + fmtTime(g.seconds) : 'Not played yet'} · ${esc3(g.exe)}</small></div>
          <button class="app-btn" data-play="${i}">Play</button>
          <button class="app-btn ghost" data-rm="${i}">Remove</button></div>`).join('')
        : '<div class="muted2">Your library is empty. Install a program, or add one you already have.</div>';
    };
    libRefresh = draw;

    const addExisting = async () => {
      if (!winEnv().libPick) return onlyDesktop();
      const p = await winEnv().libPick('program');
      if (!p) return;
      const l = getLib();
      if (l.some(g => g.exe === p.path)) return toast('That program is already in your library');
      l.push({ name: p.name, exe: p.path, seconds: 0, added: Date.now() });
      saveLib(l); toast(`Added ${p.name}`); draw();
    };
    const installFromFile = async () => {
      if (!winEnv().libPick) return onlyDesktop();
      const inst = await winEnv().libPick('installer');
      if (!inst) return;
      toast(`Running the installer for ${inst.name}...`);
      const r = await window.busy(winEnv().libInstall(inst.path));
      if (!r.ok) return r.error === 'Cancelled' ? null : showMessage('Install did not finish', r.error || 'The installer did not complete.');
      toast('Installed. Now choose the program to add to your library.');
      addExisting();
    };
    const play = async i => {
      const g = getLib()[i];
      if (!g) return;
      if (!winEnv().libLaunch) return onlyDesktop();
      const r = await window.busy(winEnv().libLaunch(g.exe));
      if (r.ok) toast(`Started ${g.name}`);
      else showMessage(`Cannot start ${g.name}`, r.error);
    };

    body.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.play !== undefined) return play(+b.dataset.play);
      if (b.dataset.rm !== undefined) {
        const l = getLib();
        const [g] = l.splice(+b.dataset.rm, 1);
        saveLib(l); toast(`Removed ${g.name} from the library`); return draw();
      }
      if (b.dataset.a === 'install') return installFromFile();
      if (b.dataset.a === 'add') return addExisting();
      if (b.dataset.a === 'uninstall') return winEnv().libUninstall ? winEnv().libUninstall() : onlyDesktop();
    };
    draw();
  }

  // ============================================================
  // 8: Calendar
  // ============================================================
  function renderCalendar(body, api) {
    api.setTitle('Calendar');
    let view = new Date(); view.setDate(1);
    const events = () => lsGet('winos-cal', {});
    const draw = () => {
      const y = view.getFullYear(), m = view.getMonth();
      const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
      const today = new Date(), ev = events();
      let cells = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="dh">${d}</div>`).join('');
      for (let i = 0; i < first; i++) cells += '<div class="dc blank"></div>';
      for (let d = 1; d <= days; d++) {
        const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const isToday = today.getFullYear() === y && today.getMonth() === m && today.getDate() === d;
        cells += `<div class="dc${isToday ? ' today' : ''}" data-day="${key}"><b>${d}</b>${(ev[key] || []).map(t => `<span class="ev">${esc3(t)}</span>`).join('')}</div>`;
      }
      body.innerHTML = `<div class="app-pad">
        <div class="app-bar"><button class="app-btn ghost" data-m="-1">‹</button>
          <b style="min-width:190px;text-align:center">${view.toLocaleDateString([], { month: 'long', year: 'numeric' })}</b>
          <button class="app-btn ghost" data-m="1">›</button><button class="app-btn ghost" data-m="0">Today</button></div>
        <div class="cal-grid">${cells}</div>
        <div class="muted2" style="margin-top:8px">Click a day to add an event. Click an event to delete it.</div></div>`;
    };
    body.onclick = e => {
      const nav = e.target.closest('[data-m]');
      if (nav) {
        const v = +nav.dataset.m;
        if (v === 0) { const t = new Date(); view = new Date(t.getFullYear(), t.getMonth(), 1); }
        else view = new Date(view.getFullYear(), view.getMonth() + v, 1);
        return draw();
      }
      const dayEl = e.target.closest('[data-day]');
      if (!dayEl) return;
      const key = dayEl.dataset.day, ev = events();
      const evEl = e.target.closest('.ev');
      if (evEl) {
        const idx = [...dayEl.querySelectorAll('.ev')].indexOf(evEl);
        ev[key].splice(idx, 1);
        if (!ev[key].length) delete ev[key];
        lsSet('winos-cal', ev); return draw();
      }
      askText(`Event on ${key}`, '', v => {
        if (!v || !v.trim()) return;
        const e2 = events();
        e2[key] = [...(e2[key] || []), v.trim()];
        lsSet('winos-cal', e2); draw();
      });
    };
    draw();
  }

  // ============================================================
  // 9: To-do list with due dates
  // ============================================================
  function renderTodo(body, api) {
    api.setTitle('To-do');
    const items = () => lsGet('winos-todo', []);
    const draw = () => {
      const t = items();
      body.innerHTML = `<div class="app-pad">
        <div class="app-bar"><input class="app-in" data-t placeholder="New task" style="flex:1;min-width:160px">
          <input class="app-in" type="date" data-d><button class="app-btn" data-add>Add</button></div>
        ${t.length ? t.map((x, i) => `<div class="todo-row${x.done ? ' done' : ''}">
            <input type="checkbox" data-i="${i}" ${x.done ? 'checked' : ''}>
            <span>${esc3(x.text)}</span>${x.due ? `<small class="muted2">Due ${esc3(x.due)}</small>` : ''}
            <button class="app-btn ghost" data-del="${i}">Delete</button></div>`).join('')
          : '<div class="muted2">No tasks yet. Add one above.</div>'}</div>`;
    };
    body.onclick = e => {
      if (e.target.closest('[data-add]')) {
        const txt = body.querySelector('[data-t]').value.trim();
        if (!txt) return;
        const t = items();
        t.push({ text: txt, due: body.querySelector('[data-d]').value || '', done: false });
        lsSet('winos-todo', t); return draw();
      }
      const d = e.target.closest('[data-del]');
      if (d) { const t = items(); t.splice(+d.dataset.del, 1); lsSet('winos-todo', t); draw(); }
    };
    body.onchange = e => {
      if (e.target.dataset && e.target.dataset.i !== undefined) {
        const t = items();
        t[+e.target.dataset.i].done = e.target.checked;
        lsSet('winos-todo', t); draw();
      }
    };
    draw();
  }

  // ============================================================
  // 10: Sticky notes
  // ============================================================
  function renderNotes(body, api) {
    api.setTitle('Sticky Notes');
    const notes = () => lsGet('winos-notes', []);
    const draw = () => {
      const n = notes();
      body.innerHTML = `<div class="app-pad"><div class="app-bar"><button class="app-btn" data-new>New note</button></div>
        ${n.length ? n.map((x, i) => `<div class="note"><textarea data-i="${i}">${esc3(x)}</textarea><button data-del="${i}" title="Delete">×</button></div>`).join('')
          : '<div class="muted2">No notes yet.</div>'}</div>`;
    };
    body.onclick = e => {
      if (e.target.closest('[data-new]')) {
        const n = notes(); n.unshift(''); lsSet('winos-notes', n); draw();
        const ta = body.querySelector('textarea'); if (ta) ta.focus();
        return;
      }
      const d = e.target.closest('[data-del]');
      if (d) { const n = notes(); n.splice(+d.dataset.del, 1); lsSet('winos-notes', n); draw(); }
    };
    body.oninput = e => {
      if (e.target.tagName === 'TEXTAREA') {
        const n = notes(); n[+e.target.dataset.i] = e.target.value; lsSet('winos-notes', n);
      }
    };
    draw();
  }

  // ============================================================
  // 11: Unit converter
  // ============================================================
  const UNITS = {
    length: { m: 1, km: 1000, cm: 0.01, ft: 0.3048, in: 0.0254, mi: 1609.344 },
    weight: { kg: 1, g: 0.001, lb: 0.45359237, oz: 0.028349523125 }
  };
  function renderConverter(body, api) {
    api.setTitle('Unit Converter');
    body.innerHTML = `<div class="app-pad"><div class="app-bar">
        <select class="app-in" data-cat><option value="length">Length</option><option value="weight">Weight</option><option value="temp">Temperature</option></select>
        <input class="app-in" data-v type="number" value="1" style="width:110px">
        <select class="app-in" data-from></select><span>→</span><select class="app-in" data-to></select></div>
      <div style="font-size:26px;margin-top:12px" data-out></div></div>`;
    const cat = body.querySelector('[data-cat]'), v = body.querySelector('[data-v]');
    const from = body.querySelector('[data-from]'), to = body.querySelector('[data-to]'), out = body.querySelector('[data-out]');
    const toC = (x, u) => u === 'C' ? x : u === 'F' ? (x - 32) * 5 / 9 : x - 273.15;
    const fromC = (c, u) => u === 'C' ? c : u === 'F' ? c * 9 / 5 + 32 : c + 273.15;
    const calc = () => {
      const x = parseFloat(v.value);
      if (isNaN(x)) { out.textContent = ''; return; }
      let r;
      if (cat.value === 'temp') r = fromC(toC(x, from.value), to.value);
      else { const t = UNITS[cat.value]; r = x * t[from.value] / t[to.value]; }
      out.textContent = `${x} ${from.value} = ${+r.toPrecision(8)} ${to.value}`;
    };
    const fill = () => {
      const units = cat.value === 'temp' ? ['C', 'F', 'K'] : Object.keys(UNITS[cat.value]);
      const opts = units.map(u => `<option>${u}</option>`).join('');
      from.innerHTML = opts; to.innerHTML = opts;
      to.selectedIndex = Math.min(1, units.length - 1);
      calc();
    };
    cat.onchange = fill;
    [v, from, to].forEach(el => { el.oninput = calc; el.onchange = calc; });
    fill();
  }

  // ============================================================
  // 12-14: Personalise (accent colour, theme presets, animations)
  // ============================================================
  const SWATCHES = ['#2f7de1', '#14b8a6', '#7c3aed', '#f97316', '#e11d48', '#65a30d'];
  const PRESETS = [
    { name: 'Blue dark', theme: 'dark', accent: '#2f7de1' },
    { name: 'Teal dark', theme: 'dark', accent: '#14b8a6' },
    { name: 'Purple light', theme: 'light', accent: '#7c3aed' },
    { name: 'Orange light', theme: 'light', accent: '#f97316' }
  ];
  function applyLook(theme, accent) {
    const st = K.s.settings;
    if (theme) { st.theme = theme; document.body.classList.toggle('light', theme === 'light'); }
    if (accent) { st.accent = accent; document.documentElement.style.setProperty('--accent', accent); }
    K.save();
  }
  function renderPersonal(body, api) {
    api.setTitle('Personalise');
    const draw = () => {
      const st = K.s.settings;
      body.innerHTML = `<div class="app-pad">
        <h4>Accent colour</h4>
        <div class="app-bar">${SWATCHES.map(c => `<button class="swatch${st.accent === c ? ' on' : ''}" style="background:${c}" data-c="${c}" title="${c}"></button>`).join('')}</div>
        <h4>Theme presets</h4>
        <div class="app-bar">${PRESETS.map((p, i) => `<button class="app-btn ghost" data-p="${i}">${p.name}</button>`).join('')}</div>
        <h4>Motion</h4>
        <label class="app-bar"><input type="checkbox" data-motion ${st.nomotion ? '' : 'checked'}> Window animations</label></div>`;
    };
    body.onclick = e => {
      const c = e.target.closest('[data-c]');
      if (c) { applyLook(null, c.dataset.c); return draw(); }
      const p = e.target.closest('[data-p]');
      if (p) { const pr = PRESETS[+p.dataset.p]; applyLook(pr.theme, pr.accent); return draw(); }
    };
    body.onchange = e => {
      if (e.target.dataset && e.target.dataset.motion !== undefined) {
        K.s.settings.nomotion = !e.target.checked;
        document.body.classList.toggle('nomotion', !!K.s.settings.nomotion);
        K.save();
      }
    };
    draw();
  }

  // ============================================================
  // 15-19: Ubuntu (WSL2) tools. Commands run in the real Linux kernel.
  // ============================================================
  function renderLinux(body, api) {
    api.setTitle('Ubuntu (WSL2)');
    const run = cmd => winEnv().wslRun
      ? window.busy(winEnv().wslRun(cmd))
      : Promise.resolve({ ok: false, error: 'Ubuntu tools only run in the WinOS desktop app on Windows.' });
    const TABS = { files: 'Files', packages: 'Packages', processes: 'Processes', script: 'Run', copy: 'Copy to Documents' };
    let tab = 'files', cwd = '~', pkgs = [];
    body.innerHTML = `<div class="app-pad">
      <div class="muted2" data-kernel style="margin-bottom:8px">Reading the kernel version...</div>
      <div class="app-bar">${Object.keys(TABS).map(t => `<button class="app-btn${t === tab ? '' : ' ghost'}" data-tab="${t}">${TABS[t]}</button>`).join('')}</div>
      <div data-view></div></div>`;
    const view = () => body.querySelector('[data-view]');
    run('uname -r').then(r => {
      const k = body.querySelector('[data-kernel]');
      if (k) k.textContent = r.ok ? 'Kernel ' + r.stdout.trim() : (r.error || r.stderr || 'Could not reach Ubuntu.');
    });

    const viewFiles = async v => {
      v.innerHTML = '<div class="muted2">Loading...</div>';
      const r = await run(`cd ${cwd === '~' ? '~' : shq(cwd)} && pwd && ls -1Ap`);
      if (!r.ok) { v.innerHTML = `<div class="pre">${esc3(r.error || r.stderr || 'Could not open that folder.')}</div>`; return; }
      const lines = r.stdout.split('\n').filter(x => x !== '');
      cwd = lines[0];
      const names = lines.slice(1);
      v.innerHTML = `<div class="app-bar"><button class="app-btn ghost" data-up>Up</button><span class="muted2">${esc3(cwd)}</span></div>` +
        (names.length ? names.map(n => `<div class="todo-row" data-name="${esc3(n)}"><span>${esc3(n)}</span></div>`).join('')
          : '<div class="muted2">Empty folder.</div>');
    };

    const viewPackages = async v => {
      v.innerHTML = '<div class="muted2">Reading installed packages...</div>';
      const r = await run('apt list --installed 2>/dev/null');
      if (!r.ok && !r.stdout) { v.innerHTML = `<div class="pre">${esc3(r.error || r.stderr || 'Could not read packages.')}</div>`; return; }
      pkgs = r.stdout.split('\n').filter(l => l.includes('/'));
      v.innerHTML = `<div class="app-bar"><input class="app-in" data-filter placeholder="Filter packages" style="flex:1"><span class="muted2">${pkgs.length} installed</span></div><div class="pre" data-list></div>`;
      drawPkgs('');
    };
    const drawPkgs = f => {
      const l = body.querySelector('[data-list]');
      if (!l) return;
      const q = f.toLowerCase();
      const m = pkgs.filter(p => p.toLowerCase().includes(q)).slice(0, 400);
      l.textContent = m.join('\n') || 'No packages match.';
    };

    const viewProcs = async v => {
      v.innerHTML = `<div class="app-bar"><button class="app-btn" data-refresh>Refresh</button><span class="muted2">Top 25 by CPU, read from the Linux kernel</span></div><div class="pre" data-list>Loading...</div>`;
      const r = await run('ps -eo pid,pcpu,pmem,comm --sort=-pcpu | head -26');
      const l = v.querySelector('[data-list]');
      if (l) l.textContent = r.ok ? r.stdout : (r.error || r.stderr || 'Could not read processes.');
    };

    const viewScript = v => {
      v.innerHTML = `<div class="app-bar"><input class="app-in" data-script placeholder="Script path, e.g. ~/hello.sh" style="flex:1"><button class="app-btn" data-run>Run script</button></div>
        <div class="app-bar"><input class="app-in" data-cmd placeholder="Or a command, e.g. uname -a" style="flex:1"><button class="app-btn ghost" data-runcmd>Run command</button></div>
        <div class="pre" data-out></div>`;
    };
    const runCmd = async cmd => {
      const out = body.querySelector('[data-out]');
      out.textContent = 'Running...';
      const r = await run(cmd);
      const text = [r.stdout, r.stderr, (!r.stdout && !r.stderr) ? (r.error || '') : ''].filter(Boolean).join('\n');
      out.textContent = text || `(no output, exit code ${r.code ?? '?'})`;
    };

    const viewCopy = v => {
      v.innerHTML = `<div class="muted2" style="margin-bottom:8px">Copies a text file from Ubuntu into WinOS Documents (up to 200 KB). Copying WinOS files into Ubuntu is not supported yet.</div>
        <div class="app-bar"><input class="app-in" data-src placeholder="Ubuntu path, e.g. ~/notes.txt" style="flex:1"><button class="app-btn" data-copy>Copy to Documents</button></div>
        <div class="muted2" data-msg></div>`;
    };
    const copyFile = async () => {
      const src = body.querySelector('[data-src]').value.trim();
      const msg = body.querySelector('[data-msg]');
      if (!src) return;
      msg.textContent = 'Copying...';
      const r = await run(`cat -- ${tildeq(src)}`);
      if (!r.ok) { msg.textContent = r.error || r.stderr || 'Could not copy that file.'; return; }
      if (r.stdout.length > 200000) { msg.textContent = 'That file is too large (over 200 KB).'; return; }
      const docs = K.fs.get(['Documents']);
      const name = K.fs.unique(docs, src.split('/').pop() || 'file.txt');
      const res = K.fs.write(['Documents', name], r.stdout);
      msg.textContent = res.ok ? `Saved to Documents as ${name}` : res.error;
    };

    const show = () => {
      body.querySelectorAll('[data-tab]').forEach(b => { b.className = 'app-btn' + (b.dataset.tab === tab ? '' : ' ghost'); });
      const v = view();
      if (tab === 'files') return viewFiles(v);
      if (tab === 'packages') return viewPackages(v);
      if (tab === 'processes') return viewProcs(v);
      if (tab === 'script') return viewScript(v);
      if (tab === 'copy') return viewCopy(v);
    };

    body.onclick = e => {
      const t = e.target.closest('[data-tab]');
      if (t) { tab = t.dataset.tab; return show(); }
      if (e.target.closest('[data-up]')) { cwd = cwd.replace(/\/[^/]*\/?$/, '') || '/'; return viewFiles(view()); }
      const row = e.target.closest('[data-name]');
      if (row && tab === 'files' && row.dataset.name.endsWith('/')) {
        cwd = (cwd === '/' ? '' : cwd) + '/' + row.dataset.name.slice(0, -1);
        return viewFiles(view());
      }
      if (e.target.closest('[data-refresh]')) return viewProcs(view());
      if (e.target.closest('[data-run]')) {
        const p = body.querySelector('[data-script]').value.trim();
        if (p) runCmd(`bash ${tildeq(p)}`);
        return;
      }
      if (e.target.closest('[data-runcmd]')) {
        const c = body.querySelector('[data-cmd]').value.trim();
        if (c) runCmd(c);
        return;
      }
      if (e.target.closest('[data-copy]')) copyFile();
    };
    body.oninput = e => {
      if (e.target.matches && e.target.matches('[data-filter]')) drawPkgs(e.target.value);
    };
    show();
  }

  // Update announcements from the updater (main process)
  if (winEnv().onUpdate) winEnv().onUpdate(d => toast(`Update ${d.version} downloaded. It applies the next time WinOS starts.`));

  // ============================================================
  // Register the apps
  // ============================================================
  Object.assign(APPS, {
    library:    { name: 'Game Library',    icon: 'game',     render: renderLibrary,   size: [760, 560], single: true, mem: 120 },
    calendar:   { name: 'Calendar',        icon: 'clock',    render: renderCalendar,  size: [720, 560], single: true, mem: 50 },
    todo:       { name: 'To-do',           icon: 'check',    render: renderTodo,      size: [520, 560], mem: 40 },
    notes:      { name: 'Sticky Notes',    icon: 'file',     render: renderNotes,     size: [560, 480], mem: 40 },
    converter:  { name: 'Unit Converter',  icon: 'calc',     render: renderConverter, size: [480, 260], single: true, mem: 30 },
    personalise:{ name: 'Personalise',     icon: 'wallpaper',render: renderPersonal,  size: [560, 480], single: true, mem: 40 },
    linux:      { name: 'Ubuntu (WSL2)',   icon: 'terminal', render: renderLinux,     size: [820, 560], single: true, mem: 80 }
  });
  K.log('info', 'updates', 'WinOS batch 3 installed: game library, productivity apps, personalisation, Ubuntu tools');
})();
