// ============================================================
// WinOS applications. Each app has a render(body, api) function.
// api: { data, pid, setTitle(t), close(), onClose(fn), refresh, open(id, data) }
// ============================================================

const $a = (s, r = document) => r.querySelector(s);
const $aa = (s, r = document) => [...r.querySelectorAll(s)];
const escA = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Icon for a file or folder based on its name
function fileIconName(name, node) {
  if (node && node.type === 'dir') return 'folder';
  if (/\.exe$/i.test(name)) return 'exe';
  if (/\.(png|jpe?g|gif|bmp)$/i.test(name)) return 'image';
  if (/\.(html?)$/i.test(name)) return 'globe';
  if (/\.(mp4|webm|mov|ogv|mkv|mp3|wav|ogg|m4a|flac|aac)$/i.test(name)) return 'media';
  return 'file';
}

// What happens when a file is opened (file associations)
function openFile(p) {
  const name = p[p.length - 1];
  const node = K.fs.get(p);
  if (/\.(png|jpe?g|gif|bmp|webp)$/i.test(name)) return openApp('paint', { file: p });
  if (/\.(mp4|webm|mov|ogv|mkv|mp3|wav|ogg|m4a|flac|aac)$/i.test(name)) return openApp('mediaplayer', { file: p });
  if (/\.html?$/i.test(name)) return openApp('webapp', { file: p });
  if (/\.exe$/i.test(name)) {
    if (!window.winos || !window.winos.runExe) {
      return showMessage('Cannot run ' + name, 'Programs only run in the WinOS desktop app (npm start), not in a regular browser.');
    }
    return window.winos.runExe(name, node.content).then(r => {
      if (r.ok) toast(`Started ${name}`);
      else if (r.error !== 'Cancelled') showMessage('Cannot run ' + name, r.error);
    });
  }
  if (node && node.mime && node.mime.startsWith('image/')) return openApp('paint', { file: p });
  return openApp('notepad', { file: p });
}

// ---------- File Explorer ----------
function renderExplorer(body, api) {
  let path = (api.data.path || ['Documents']).slice();
  let sel = null;   // the file or folder the user last clicked
  body.innerHTML = `<div class="toolbar">
      <button class="ib" data-a="up" title="Up">${ICON('up', 16)}</button>
      <input class="addr" readonly>
      <select class="sortsel" title="Sort order"><option value="name" ${K.s.settings.explorerSort !== 'type' ? 'selected' : ''}>Sort: name</option><option value="type" ${K.s.settings.explorerSort === 'type' ? 'selected' : ''}>Sort: type</option></select>
      <button data-a="newdir">${ICON('plus', 14)} Folder</button>
      <button data-a="newfile">${ICON('plus', 14)} Text file</button>
      <button data-a="import">${ICON('plus', 14)} Import files</button>
      <button data-a="extract" hidden>${ICON('plus', 14)} Extract all</button>
      <button data-a="choose" hidden>${ICON('plus', 14)} Choose</button>
      <input type="file" class="imp" multiple hidden>
    </div>
    <div class="list"></div><div class="status"></div>`;
  const addr = $a('.addr', body), list = $a('.list', body), status = $a('.status', body);

  function refresh() {
    api.setTitle(path.length ? path[path.length - 1] : 'This PC');
    addr.value = K.fs.str(path);
    body.dataset.path = JSON.stringify(path);
    const dir = K.fs.get(path);
    list.innerHTML = '';
    if (!dir || dir.type !== 'dir') { list.innerHTML = '<div class="empty">This folder no longer exists.</div>'; status.textContent = ''; return; }
    const mode = K.s.settings.explorerSort || 'name';
    const names = Object.keys(dir.children).sort((a, b) => {
      const da = dir.children[a].type, db = dir.children[b].type;
      if (da !== db) return da === 'dir' ? -1 : 1;
      if (mode === 'type') return (a.split('.').pop().localeCompare(b.split('.').pop())) || a.localeCompare(b);
      return a.localeCompare(b);
    });
    if (!names.length) list.innerHTML = '<div class="empty">This folder is empty.</div>';
    for (const name of names) {
      const node = dir.children[name];
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span class="ric">${ICON(fileIconName(name, node), 18)}</span>
        <span class="nm">${escA(name)}</span>
        <span class="ty">${node.type === 'dir' ? 'File folder' : (node.mime || 'File')}</span>
        <button class="del" title="Delete">${ICON('recycle', 14)}</button>`;
      row.classList.toggle('sel', sel === name);
      row.onclick = e => {
        if (e.target.closest('.del')) return;
        sel = name;
        list.querySelectorAll('.row.sel').forEach(r => r.classList.remove('sel'));
        row.classList.add('sel');
        body.querySelector('[data-a="extract"]').hidden = !/\.zip$/i.test(name) || node.type === 'dir';
      };
      row.ondblclick = async () => {
        if (node.type === 'dir') return go([...path, name]);
        if (api.data && api.data.pick) return pickFile([...path, name]);
        if (/\.zip$/i.test(name)) {
          const r = await zipOps.openZip(path, name);
          if (!r.ok) return toast(r.error);
          toast(r.files !== undefined ? `Extracted ${r.files} file(s) from ${name}` : `Opened ${name}`);
          return go([...path, r.folder]);
        }
        openFile([...path, name]);
      };
      row.querySelector('.del').onclick = e => {
        e.stopPropagation();
        const r = K.fs.remove([...path, name]);
        if (!r.ok) toast(r.error); else toast(`Moved "${name}" to the Recycle Bin`);
      };
      list.appendChild(row);
    }
    if (sel && !dir.children[sel]) sel = null;
    body.querySelector('[data-a="extract"]').hidden = !(sel && /\.zip$/i.test(sel) && dir.children[sel].type === 'file');
    body.querySelector('[data-a="choose"]').hidden = !(api.data && api.data.pick && sel && dir.children[sel] && dir.children[sel].type === 'file');
    const locked = !K.fs.canWrite(path) ? '   Protected system folder (read-only)' : '';
    status.textContent = `${names.length} item(s)${locked}`;
  }
  body.addEventListener('change', e => {
    if (e.target.classList.contains('sortsel')) { K.s.settings.explorerSort = e.target.value; K.save(); refresh(); }
    if (e.target.classList.contains('imp') && e.target.files.length) {
      zipOps.importFiles(path, e.target.files).then(n => {
        e.target.value = '';
        if (n) toast(`Added ${n} file(s)`);
        refresh();
      });
    }
  });
  function go(p) { path = p; refresh(); }
  api.refresh = refresh;

  // Picker mode: the window was opened to choose a file (for example a program for "Run inside WinOS").
  // Double-tap or press Choose on a matching file; the callback gets its path and the window closes.
  function pickFile(p) {
    const filter = api.data.filter;
    const name = p[p.length - 1];
    if (filter && !filter.test(name)) return toast(`Choose a file that matches ${filter.source}`);
    const w = [...wins.values()].find(x => x.el.contains(body));
    if (w) closeWin(w);
    api.data.onPick(p);
  }

  body.onclick = e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'up' && path.length) go(path.slice(0, -1));
    if (a === 'import') body.querySelector('.imp').click();
    if (a === 'choose' && sel) pickFile([...path, sel]);
    if (a === 'extract' && sel) {
      zipOps.extract(path, sel).then(r => {
        if (!r.ok) return toast(r.error);
        toast(`Extracted ${r.files} file(s) into "${r.folder}"${r.failed ? ` (${r.failed} skipped)` : ''}`);
        refresh();
      });
    }
    if (a === 'newdir' || a === 'newfile') {
      const isDir = a === 'newdir';
      if (!K.fs.canWrite(path)) return toast('Access denied. This folder is protected.');
      const dir = K.fs.get(path);
      const base = isDir ? 'New folder' : 'New Text Document.txt';
      askText(isDir ? 'Folder name' : 'File name', K.fs.unique(dir, base), v => {
        if (!v) return;
        if (dir.children[v]) return toast('That name already exists.');
        const r = isDir ? K.fs.mkdir([...path, v]) : K.fs.write([...path, v], '');
        if (!r.ok) toast(r.error);
      });
    }
  };
  refresh();
}

// ---------- Browser (Google) ----------
function renderBrowser(body, api) {
  const HOME = 'https://www.google.com';
  const startUrl = (api.data && api.data.url) || HOME;
  body.innerHTML = `<div class="toolbar">
      <button class="ib" data-a="back" title="Back">${ICON('back', 16)}</button>
      <button class="ib" data-a="forward" title="Forward">${ICON('forward', 16)}</button>
      <button class="ib" data-a="reload" title="Reload">${ICON('reload', 16)}</button>
      <button class="ib" data-a="home" title="Google">${ICON('home', 16)}</button>
      <input class="url" type="text" value="${startUrl}" spellcheck="false">
      <button data-a="go">Go</button>
    </div>
    <webview class="wv" src="${startUrl}" partition="persist:google" allowpopups></webview>
    <div class="status bstatus">Downloads from this browser are saved to WinOS Downloads.</div>`;
  const wv = $a('.wv', body), url = $a('.url', body), st = $a('.bstatus', body);

  function normalise(v) {
    v = v.trim();
    if (!v) return HOME;
    if (/^https?:\/\//i.test(v)) return v;
    if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(v)) return 'https://' + v;
    return 'https://www.google.com/search?q=' + encodeURIComponent(v);
  }
  const go = v => { const u = normalise(v); wv.src = u; url.value = u; };

  wv.addEventListener('did-navigate', e => { url.value = e.url; });
  wv.addEventListener('did-navigate-in-page', e => { url.value = e.url; });
  wv.addEventListener('page-title-updated', e => api.setTitle(e.title + ' - Google'));
  wv.addEventListener('did-fail-load', e => {
    if (e.errorCode !== -3) { st.textContent = `Could not load the page (${e.errorDescription || 'error ' + e.errorCode}).`; }
  });
  wv.addEventListener('new-window', e => wv.loadURL(e.url));

  url.onkeydown = e => { if (e.key === 'Enter') go(url.value); };
  body.onclick = e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'back' && wv.canGoBack()) wv.goBack();
    if (a === 'forward' && wv.canGoForward()) wv.goForward();
    if (a === 'reload') wv.reload();
    if (a === 'home') go(HOME);
    if (a === 'go') go(url.value);
  };
  // Keep the status line in sync with downloads started by this browser
  api.onClose(() => { /* nothing to clean up: webview is removed with the window */ });
}

// ---------- Web app (.html file opened in WinOS) ----------
function renderWebApp(body, api) {
  const p = api.data.file;
  const node = p && K.fs.get(p);
  api.setTitle((p ? p[p.length - 1] : 'Web app') + ' - Web app');
  if (!node || node.type !== 'file') { body.innerHTML = '<div class="empty">Web app file not found.</div>'; return; }
  const frame = document.createElement('iframe');
  frame.className = 'webapp';
  frame.setAttribute('sandbox', 'allow-scripts allow-forms');
  frame.srcdoc = node.content;
  body.appendChild(frame);
}

// ---------- Notepad ----------
function renderNotepad(body, api) {
  let file = api.data.file ? api.data.file.slice() : null;
  body.innerHTML = `<div class="toolbar"><button data-a="save">Save</button><button data-a="saveas">Save as…</button>
      <span class="muted lbl"></span></div><textarea class="ta" spellcheck="false" placeholder="Type here…"></textarea><div class="status wc"></div>`;
  const ta = $a('.ta', body), lbl = $a('.lbl', body);
  const node = file && K.fs.get(file);
  if (node && node.type === 'file') ta.value = node.content;

  function title() {
    api.setTitle((file ? file[file.length - 1] : 'Untitled') + ' - Notepad');
    lbl.textContent = file ? K.fs.str(file) : 'Not saved yet';
  }
  function saveAs() {
    askText('File name', 'Untitled.txt', v => {
      if (!v) return;
      const name = /\.\w+$/.test(v) ? v : v + '.txt';
      const dir = K.fs.get(['Documents']);
      const target = ['Documents', K.fs.unique(dir, name)];
      const r = K.fs.write(target, ta.value);
      if (r.ok) { file = target; title(); toast('Saved to Documents'); } else toast(r.error);
    });
  }
  function save() {
    if (!file) return saveAs();
    const r = K.fs.write(file, ta.value);
    toast(r.ok ? 'Saved' : r.error);
    title();
  }
  body.onclick = e => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'save') save();
    if (a === 'saveas') saveAs();
  };
  ta.onkeydown = e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
  };
  const wc = $a('.wc', body);
  const countText = () => {
    const t = ta.value;
    const words = t.trim() ? t.trim().split(/\s+/).length : 0;
    wc.textContent = `${words} words  ·  ${t.length} characters  ·  ${t ? t.split('\n').length : 0} lines`;
  };
  ta.addEventListener('input', countText);
  countText();
  title();
  ta.focus();
}

// ---------- Calculator ----------
function renderCalc(body) {
  let expr = '';
  const keys = ['C','⌫','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','±','0','.','='];
  body.innerHTML = `<div class="calc" tabindex="0">
    <div class="disp"><div class="cur">0</div></div>
    <div class="keys">${keys.map(k => `<button data-k="${escA(k)}" class="${'÷×−+%='.includes(k) ? (k === '=' ? 'eq' : 'op') : ''}">${escA(k)}</button>`).join('')}</div></div>`;
  const cur = $a('.cur', body), calcEl = $a('.calc', body);
  const render = () => { cur.textContent = expr || '0'; };
  function press(k) {
    if (k === 'C') expr = '';
    else if (k === '⌫') expr = expr.slice(0, -1);
    else if (k === '±') expr = expr.startsWith('-') ? expr.slice(1) : (expr ? '-' + expr : expr);
    else if (k === '=') {
      const e = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/%/g, '/100');
      if (!/^[\d+\-*/.() ]+$/.test(e)) return;
      try {
        const v = Function('"use strict";return (' + e + ')')();
        expr = Number.isFinite(v) ? String(+v.toFixed(10)) : 'Error';
      } catch { expr = 'Error'; }
    }
    else if ('÷×−+%'.includes(k)) { if (expr && !/[÷×−+%]$/.test(expr)) expr += k; }
    else expr = (expr === 'Error' ? '' : expr) + k;
    render();
  }
  body.onclick = e => { const k = e.target.closest('button')?.dataset.k; if (k) press(k); };
  const map = { '/': '÷', '*': '×', '-': '−', '+': '+', '%': '%', '.': '.', Enter: '=', '=': '=', Backspace: '⌫', Escape: 'C', Delete: 'C' };
  calcEl.onkeydown = e => {
    if (/^[0-9]$/.test(e.key)) return press(e.key);
    if (map[e.key]) { e.preventDefault(); press(map[e.key]); }
  };
  render();
  setTimeout(() => calcEl.focus(), 0);
}

// ---------- Paint ----------
function renderPaint(body, api) {
  body.innerHTML = `<div class="toolbar">
      <input type="color" value="#0078d4" title="Colour" class="colr">
      <input type="range" min="1" max="40" value="4" title="Brush size" style="width:140px">
      <button data-a="clear">Clear</button>
      <button data-a="save">Save to Pictures</button>
      <span class="muted lbl"></span></div>
    <canvas class="pad" width="900" height="560"></canvas>`;
  const c = $a('.pad', body), ctx = c.getContext('2d');
  const color = $a('.colr', body), size = $a('input[type=range]', body), lbl = $a('.lbl', body);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  const file = api.data.file;
  if (file) {
    const node = K.fs.get(file);
    if (node && node.type === 'file') {
      K.fs.read(node).then(d => {
        if (d && /^data:image/.test(d)) {
          const img = new Image();
          img.onload = () => ctx.drawImage(img, 0, 0);
          img.src = d;
        }
      });
    }
    api.setTitle(file[file.length - 1] + ' - Paint');
    lbl.textContent = K.fs.str(file);
  }
  let drawing = false, last = null;
  const pos = e => {
    const r = c.getBoundingClientRect();
    return { x: (e.clientX - r.left) * c.width / r.width, y: (e.clientY - r.top) * c.height / r.height };
  };
  c.onpointerdown = e => { drawing = true; last = pos(e); c.setPointerCapture(e.pointerId); };
  c.onpointermove = e => {
    if (!drawing) return;
    const p = pos(e);
    ctx.strokeStyle = color.value; ctx.lineWidth = +size.value; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    last = p;
  };
  c.onpointerup = c.onpointerleave = () => { drawing = false; };
  body.onclick = e => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'clear') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
    if (a === 'save') {
      askText('File name', 'Painting.png', v => {
        if (!v) return;
        const name = /\.png$/i.test(v) ? v : v + '.png';
        const dir = K.fs.get(['Pictures']);
        const r = K.fs.write(['Pictures', K.fs.unique(dir, name)], c.toDataURL('image/png'));
        toast(r.ok ? 'Saved to Pictures' : r.error);
      });
    }
  };
}

// ---------- Terminal ----------
function renderTerminal(body, api) {
  let cwd = ['Documents'];
  body.innerHTML = `<div class="term"><pre class="out"></pre><div class="line"><span class="pr"></span><input class="in" autocomplete="off" spellcheck="false"></div></div>`;
  const out = $a('.out', body), inp = $a('.in', body), pr = $a('.pr', body), term = $a('.term', body);
  const print = s => { out.textContent += s + '\n'; term.scrollTop = term.scrollHeight; };
  const prompt = () => { pr.textContent = K.fs.str(cwd) + '>'; };
  const resolveDir = name => {
    const absolute = name.startsWith('\\') || name.startsWith('/');
    let path = absolute ? [] : cwd.slice();
    for (const seg of name.split(/[\\/]+/).filter(Boolean)) {
      if (seg === '..') path = path.slice(0, -1);
      else path.push(seg);
    }
    return path;
  };
  const result = (r) => { if (!r.ok) print(r.error); };
  const cmds = {
    help: () => print('Commands: help, dir, ls, cd <dir>, mkdir <name>, type <file>, cat <file>, echo <text> [> file], del <name>, rm <name>, cls, clear, date, time, ver, whoami, linux <command>, exit'),
    dir: () => listDir(), ls: () => listDir(),
    cd: args => {
      if (!args) return print(K.fs.str(cwd));
      const p = resolveDir(args);
      const node = K.fs.get(p);
      if (!node || node.type !== 'dir') return print('The system cannot find the path specified.');
      cwd = p; prompt();
    },
    mkdir: args => { if (!args) return print('The syntax of the command is incorrect.'); result(K.fs.mkdir([...cwd, args])); },
    type: args => showFile(args), cat: args => showFile(args),
    echo: args => {
      const m = args.match(/^(.*?)\s*>\s*(.+)$/);
      if (m) return result(K.fs.write([...cwd, m[2].trim()], m[1]));
      print(args);
    },
    del: args => delFile(args), rm: args => delFile(args),
    cls: () => { out.textContent = ''; }, clear: () => { out.textContent = ''; },
    date: () => print(new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })),
    time: () => print(new Date().toLocaleTimeString()),
    ver: () => print('WinOS [Version ' + K.version + ']'),
    whoami: () => print(K.sec.user() || 'nobody'),
    exit: () => api.close(),
    linux: args => runLinux(args), wsl: args => runLinux(args)
  };
  function listDir() {
    const d = K.fs.get(cwd);
    print(` Directory of ${K.fs.str(cwd)}\n`);
    for (const [name, n] of Object.entries(d.children)) print(`${n.type === 'dir' ? '<DIR>        ' : '             '} ${name}`);
  }
  function showFile(name) {
    const n = K.fs.get([...cwd, name]);
    if (!n || n.type !== 'file') return print('The system cannot find the file specified.');
    print(/^data:/.test(n.content) ? `[binary file: ${n.mime || 'data'}]` : n.content);
  }
  function delFile(name) {
    if (!name) return print('The syntax of the command is incorrect.');
    if (!K.fs.get([...cwd, name])) return print('Could not find ' + name);
    result(K.fs.remove([...cwd, name]));
  }
  // Runs a command in Ubuntu (WSL2) and shows its output here
  async function runLinux(args) {
    if (!args) return print('Usage: linux <command>   Example: linux uname -r');
    if (!window.winos || !window.winos.wslRun) return print('Linux commands only work in the WinOS desktop app on Windows (npm start).');
    print('Running in Ubuntu (WSL2)...');
    const r = await window.winos.wslRun(args);
    if (r.stdout) print(r.stdout.replace(/\n$/, ''));
    if (r.stderr) print(r.stderr.replace(/\n$/, ''));
    if (r.error) print(r.error);
    else if (!r.ok && !r.stdout && !r.stderr) print(`The command failed (exit code ${r.code}).`);
  }
  inp.onkeydown = e => {
    if (e.key !== 'Enter') return;
    const line = inp.value.trim();
    inp.value = '';
    print(`${K.fs.str(cwd)}>${line}`);
    if (!line) return;
    const sp = line.indexOf(' ');
    const cmd = (sp === -1 ? line : line.slice(0, sp)).toLowerCase();
    const args = sp === -1 ? '' : line.slice(sp + 1).trim();
    if (cmds[cmd]) cmds[cmd](args);
    else print(`'${cmd}' is not recognized as an internal or external command.`);
  };
  body.onclick = () => inp.focus();
  print(`WinOS Terminal [Version ${K.version}]\nType "help" for a list of commands.\n`);
  prompt();
  setTimeout(() => inp.focus(), 0);
}

// ---------- Task Manager (processes, performance, devices) ----------
function renderTaskMgr(body, api) {
  api.setTitle('Task Manager');
  body.innerHTML = `<div class="tabs"><button data-t="proc" class="on">Processes</button><button data-t="perf">Performance</button><button data-t="dev">Devices</button></div>
    <div class="tabbody" style="flex:1;overflow:auto"></div>`;
  const tb = $a('.tabbody', body);
  let tab = 'proc';
  const cpuHist = {};

  function draw() {
    if (tab === 'proc') {
      const rows = K.proc.list();
      tb.innerHTML = `<table class="tm"><thead><tr><th>Name</th><th>PID</th><th>Status</th><th>CPU</th><th>Memory</th><th></th></tr></thead><tbody>
        ${rows.map(p => `<tr><td>${escA(p.name)}</td><td>${p.pid}</td><td>${p.state}</td><td>${p.cpu.toFixed(1)}%</td><td>${p.mem} MB</td>
          <td><button data-end="${p.pid}">End task</button></td></tr>`).join('') || '<tr><td colspan="6">No running processes</td></tr>'}
        <tr><td>WinOS kernel</td><td>1</td><td>Running</td><td>${(0.5 + Math.random()).toFixed(1)}%</td><td>${K.mem.used() - rows.reduce((a, p) => a + p.mem, 0)} MB</td><td></td></tr>
        </tbody></table>`;
    } else if (tab === 'perf') {
      const used = K.mem.used(), pct = Math.round(K.mem.pressure() * 100);
      const cpuTotal = K.proc.list().reduce((a, p) => a + p.cpu, 0);
      tb.innerHTML = `<div class="perf">
        <div class="stat"><div class="sl">Memory</div><div class="bar2"><i style="width:${Math.min(100, pct)}%"></i></div>
          <div class="sv">${used} MB of ${K.mem.total} MB (${pct}%)</div></div>
        <div class="stat"><div class="sl">CPU (scheduler)</div><div class="bar2"><i style="width:${Math.min(100, cpuTotal)}%"></i></div>
          <div class="sv">${cpuTotal.toFixed(1)}% busy</div></div>
        <div class="kv"><span>Time slices granted</span><b>${K.proc.slices()}</b></div>
        <div class="kv"><span>Running processes</span><b>${K.proc.list().length}</b></div>
        <div class="kv"><span>Kernel version</span><b>${K.version}</b></div>
        <div class="kv"><span>Network</span><b>${K.network()}</b></div>
        <div class="kv"><span>Signed in as</span><b>${escA(K.sec.user() || '-')}</b></div>
      </div>`;
    } else {
      tb.innerHTML = `<table class="tm"><thead><tr><th>Device</th><th>Type</th><th>Driver</th><th>Status</th></tr></thead><tbody>
        ${K.dev.list().map(d => `<tr><td>${escA(d.name)}</td><td>${d.type}</td><td>${d.driver}</td><td>${escA(d.status)}</td></tr>`).join('')}
        </tbody></table>`;
    }
  }
  body.onclick = e => {
    const t = e.target.dataset.t;
    if (t) {
      tab = t;
      $aa('.tabs button', body).forEach(b => b.classList.toggle('on', b.dataset.t === t));
      draw();
    }
    const pid = e.target.dataset.end;
    if (pid) {
      const w = [...wins.values()].find(x => x.pid === +pid);
      if (w) closeWin(w); else K.proc.kill(+pid);
      draw();
    }
  };
  draw();
  const timer = setInterval(draw, 1000);
  api.onClose(() => clearInterval(timer));
}

// ---------- Event Viewer (kernel and app log) ----------
function renderEvents(body, api) {
  api.setTitle('Event Viewer');
  body.innerHTML = `<div class="toolbar"><b>Event log</b><span class="muted">Kernel, process, security, download and app events</span></div>
    <div class="list ev"></div>`;
  const list = $a('.list', body);
  function draw() {
    const ev = K.events();
    list.innerHTML = ev.length ? ev.map(e => `<div class="row evr lv-${e.level}">
        <span class="ric">${ICON(e.level === 'error' ? 'warn' : e.level === 'warn' ? 'shield' : 'info', 16)}</span>
        <span class="nm">${escA(e.msg)}</span><span class="ty">${escA(e.src)}</span>
        <span class="ty" style="width:90px">${e.t.toLocaleTimeString()}</span></div>`).join('')
      : '<div class="empty">No events yet.</div>';
  }
  draw();
  const timer = setInterval(draw, 1500);
  api.onClose(() => clearInterval(timer));
}

// ---------- Settings ----------
function renderSettings(body, api) {
  api.setTitle('Settings');
  const acct = K.s.account || {};
  const nl = K.s.settings.nightlight;
  const ids = Object.keys(APPS).filter(id => id !== 'webapp');
  const ssOptions = [[0, 'Off'], [1, '1 minute'], [5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour']];
  body.innerHTML = `<div class="set">
    <h3>${ICON('wallpaper', 16)} Personalization</h3>
    <div class="opt"><label>Mode</label>
      <select data-s="theme"><option value="dark">Dark</option><option value="light">Light</option></select></div>
    <div class="opt"><label>Wallpaper</label>
      <span data-wp="w1" class="swatch" style="background:linear-gradient(135deg,#0b3d91,#3fa9f5)"></span>
      <span data-wp="w2" class="swatch" style="background:linear-gradient(135deg,#2d0b3a,#e86f6f)"></span>
      <span data-wp="w3" class="swatch" style="background:linear-gradient(135deg,#0f2a1d,#7fd17f)"></span></div>

    <div class="opt"><label>Picture wallpaper</label><button data-a="pickwp">Choose a picture or video…</button><span class="muted">${K.s.settings.wallpaper === 'custom' && K.s.settings.wallpaperPath ? escA(K.s.settings.wallpaperPath.join(' / ')) : 'From Pictures or Downloads'}</span></div>

    <h3>${ICON('account', 16)} Account</h3>
    <div class="opt"><label>User name</label><span>${escA(acct.username || '-')}</span></div>
    <div class="opt"><label>Email</label><input type="text" data-acct="email" value="${escA(acct.email || '')}" placeholder="Optional"></div>
    <div class="opt"><label>Date of birth</label><span>${escA(acct.dob || '-')}</span></div>
    <div class="opt"><label>Change password</label>
      <input type="password" data-pw="old" placeholder="Current password">
      <input type="password" data-pw="new" placeholder="New password">
      <button data-a="chpw">Change</button></div>

    ${systemSettingsHTML()}

    <h3>${ICON('lock', 16)} Lock screen and screensaver</h3>
    <div class="opt"><label>Screensaver starts after</label>
      <select data-s="screensaver">${ssOptions.map(([v, l]) => `<option value="${v}" ${K.s.settings.screensaver === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="opt"><button data-a="lock">${ICON('lock', 14)} Lock now</button><span class="muted">Win + L also locks</span></div>

    <h3>${ICON('fullscreen', 16)} Display</h3>
    <div class="opt"><label>Full screen mode</label><input type="checkbox" data-s="fullscreen" ${K.s.settings.fullscreen ? 'checked' : ''}><span class="muted">Hides the browser window chrome. F11 also toggles this.</span></div>

    <h3>${ICON('power', 16)} Startup apps</h3>
    <div class="muted" style="margin-bottom:6px">These open automatically after you sign in.</div>
    ${ids.map(id => `<div class="opt"><span class="ric">${ICON(APPS[id].icon, 16)}</span><label style="min-width:auto;flex:1">${escA(APPS[id].name)}</label>
      <input type="checkbox" data-startup="${id}" ${K.s.settings.startup.includes(id) ? 'checked' : ''}></div>`).join('')}

    <h3>${ICON('nightlight', 16)} Night light</h3>
    <div class="opt"><label>Night light</label><input type="checkbox" data-nl="on" ${nl.on ? 'checked' : ''}><span class="muted">Warms the screen colour</span></div>
    <div class="opt"><label>Strength</label><input type="range" min="0" max="100" data-nl="strength" value="${nl.strength}"><span class="muted">${nl.strength}%</span></div>
    <div class="opt"><label>Scheduled from</label><input type="time" data-nl="from" value="${nl.from}"><span class="muted">to</span><input type="time" data-nl="to" value="${nl.to}"></div>
    <div class="opt"><span class="muted">Schedules can cross midnight, for example 20:00 to 07:00.</span></div>

    <h3>${ICON('network', 16)} Network</h3>
    <div class="opt"><label>Status</label><span>${K.network()}</span></div>

    <h3>${ICON('update', 16)} Windows Update</h3>
    <div class="opt"><label>Version</label><span>${K.version}</span>
      <button data-a="update">Check for updates</button><span class="upd muted"></span></div>

    <h3>${ICON('info', 16)} About</h3>
    <div class="opt"><label>WinOS</label><span>Version ${K.version} (web-based desktop built with Electron)</span></div>
    <div class="opt"><label>Security</label><span class="muted">${K.sec.rules().map(escA).join('<br>')}</span></div>
    <div class="opt"><button data-a="system">Open Task Manager</button><button data-a="events">Open Event Viewer</button></div>
    <div class="opt"><button data-a="reset">Reset all data</button><span class="muted">Deletes accounts, files, settings and the Recycle Bin.</span></div>
  </div>`;

  const applyLook = () => {
    document.body.classList.toggle('light', K.s.settings.theme === 'light');
    applyWallpaper();
    $aa('[data-wp]', body).forEach(s => s.classList.toggle('on', s.dataset.wp === K.s.settings.wallpaper));
  };
  applyLook();
  $a('select[data-s=theme]', body).value = K.s.settings.theme;

  body.onclick = async e => {
    const t = e.target;
    if (t.dataset.wp) { K.s.settings.wallpaper = t.dataset.wp; K.save(); applyLook(); }
    const a = t.closest('[data-a]')?.dataset.a;
    if (a === 'lock') lockScreen();
    if (a === 'pickwp') openWallpaperPicker();
    if (a === 'diag') exportDiagnostics();
    if (a === 'snaps') openRestorePoints();
    if (t.dataset.accent) sysSetting('accent', t.dataset.accent);
    if (a === 'system') openApp('taskmgr');
    if (a === 'events') openApp('events');
    if (a === 'update') {
      const u = $a('.upd', body);
      u.textContent = 'Checking…';
      const r = await K.update.check();
      u.textContent = r.reason ? `Could not check: ${r.reason}` : (r.latest === r.current ? 'You are up to date.' : `Version ${r.latest} is available.`);
    }
    if (a === 'chpw') {
      const oldPw = $a('[data-pw=old]', body).value, newPw = $a('[data-pw=new]', body).value;
      if (newPw.length < 4) return toast('New password must be at least 4 characters.');
      const ok = await K.auth.changePassword(oldPw, newPw);
      toast(ok ? 'Password changed' : 'Current password is wrong');
      if (ok) { $a('[data-pw=old]', body).value = ''; $a('[data-pw=new]', body).value = ''; }
    }
    if (a === 'reset') {
      askText('Type RESET to erase all WinOS data', '', v => {
        if (v !== 'RESET') return;
        K.wipe();
        location.reload();
      });
    }
  };
  body.onchange = e => {
    const el = e.target;
    if (el.dataset.s === 'theme') { K.s.settings.theme = el.value; K.save(); applyLook(); }
    if (el.dataset.sys) sysSetting(el.dataset.sys, el.type === 'checkbox' ? el.checked : el.value);
    if (el.dataset.nl) {
      const key = el.dataset.nl;
      K.s.settings.nightlight[key] = key === 'on' ? el.checked : (key === 'strength' ? +el.value : el.value);
      K.save();
      updateNightLight();
      if (key === 'strength') el.nextElementSibling && (el.nextElementSibling.textContent = el.value + '%');
    }
    if (el.dataset.s === 'screensaver') { K.s.settings.screensaver = +el.value; K.save(); toast('Screensaver updated'); }
    if (el.dataset.s === 'fullscreen') setFullscreen(el.checked);
    if (el.dataset.acct === 'email') {
      const v = el.value.trim();
      if (v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return toast('That email address does not look right.');
      K.auth.updateProfile({ email: v });
      toast('Email saved');
    }
    if (el.dataset.startup) {
      const id = el.dataset.startup;
      const list = K.s.settings.startup.filter(x => x !== id);
      if (el.checked) list.push(id);
      K.s.settings.startup = list;
      K.save();
    }
  };
}

// ---------- Clock ----------
function renderClock(body, api) {
  api.setTitle('Clock');
  body.innerHTML = `<div class="clk"><div class="big"></div><div class="dt"></div></div>`;
  const big = $a('.big', body), dt = $a('.dt', body);
  const tick = () => {
    const d = new Date();
    big.textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    dt.textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  };
  tick();
  const t = setInterval(tick, 1000);
  api.onClose(() => clearInterval(t));
}

// ---------- Recycle Bin ----------
function renderRecycle(body, api) {
  body.innerHTML = `<div class="toolbar"><button data-a="empty">Empty Recycle Bin</button><span class="muted sum"></span></div>
    <div class="list"></div><div class="status"></div>`;
  const list = $a('.list', body), sum = $a('.sum', body);
  function draw() {
    const items = K.s.recycle;
    list.innerHTML = '';
    if (!items.length) list.innerHTML = '<div class="empty">The Recycle Bin is empty.</div>';
    items.forEach((it, i) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span class="ric">${ICON(fileIconName(it.name, it.node), 18)}</span>
        <span class="nm">${escA(it.name)}</span><span class="ty">${escA(K.fs.str(it.from))}</span>
        <button data-r="${i}">Restore</button><button data-d="${i}">Delete</button>`;
      list.appendChild(row);
    });
    sum.textContent = `${items.length} item(s)`;
  }
  body.onclick = e => {
    const t = e.target;
    if (t.dataset.r !== undefined) K.fs.restore(+t.dataset.r);
    else if (t.dataset.d !== undefined) { K.s.recycle.splice(+t.dataset.d, 1); K.save(); draw(); }
    else if (t.dataset.a === 'empty') { K.fs.emptyRecycle(); toast('Recycle Bin emptied'); }
  };
  api.refresh = draw;
  draw();
}

// ---------- Virtual PC (x86 emulator, v86) ----------
let v86Loading = null;
function loadV86() {
  if (window.V86Starter || window.V86) return Promise.resolve();
  if (v86Loading) return v86Loading;
  v86Loading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/libv86.js';
    s.onload = resolve;
    s.onerror = () => { v86Loading = null; reject(new Error('vendor/libv86.js was not found. Follow the steps in vendor/README.txt first.')); };
    document.head.appendChild(s);
  });
  return v86Loading;
}

function renderPC(body, api) {
  api.setTitle('Virtual PC');
  let emu = null;
  let disk = null;   // { name, buf }
  body.innerHTML = `<div class="toolbar">
      <button data-a="load">Load disk image…</button>
      <input type="file" class="diskfile" accept=".img,.iso,.vhd,.raw,.bin" hidden>
      <select class="kind">
        <option value="cdrom">CD / ISO</option>
        <option value="fda">Floppy (.img)</option>
        <option value="hda">Hard disk (.img)</option>
      </select>
      <button data-a="start" class="pri">Start</button>
      <button data-a="stop">Power off</button>
      <span class="muted pcs">No disk loaded</span></div>
    <div class="vmscreen"><div class="vmtext"></div><canvas class="vmcanvas" style="display:none"></canvas></div>`;
  const fileInput = body.querySelector('.diskfile');
  const kindSel = body.querySelector('.kind');
  const status = body.querySelector('.pcs');

  function stop() {
    if (emu) {
      try { emu.destroy ? emu.destroy() : emu.stop(); } catch {}
      emu = null;
    }
  }
  async function start() {
    if (!disk) return toast('Load a disk image first.');
    status.textContent = 'Loading emulator…';
    try { await loadV86(); }
    catch (err) { status.textContent = 'Emulator not installed'; return showMessage('Virtual PC', err.message); }
    stop();
    const Ctor = window.V86Starter || window.V86;
    const opts = {
      wasm_path: 'vendor/v86.wasm',
      memory_size: 256 * 1024 * 1024,
      vga_memory_size: 8 * 1024 * 1024,
      screen_container: body.querySelector('.vmscreen'),
      bios: { url: 'vendor/seabios.bin' },
      vga_bios: { url: 'vendor/vgabios.bin' },
      autostart: true
    };
    opts[kindSel.value] = { buffer: disk.buf };
    emu = new Ctor(opts);
    status.textContent = `Running ${disk.name}`;
  }

  body.onclick = e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'load') fileInput.click();
    if (a === 'start') start();
    if (a === 'stop') { stop(); status.textContent = 'Powered off'; }
  };
  fileInput.onchange = async () => {
    const f = fileInput.files[0];
    if (!f) return;
    status.textContent = `Reading ${f.name}…`;
    try {
      disk = { name: f.name, buf: await f.arrayBuffer() };
      status.textContent = `${f.name} loaded (${(f.size / 1048576).toFixed(0)} MB). Press Start.`;
    } catch {
      status.textContent = 'Could not read that file (too large for memory?)';
    }
  };
  api.onClose(stop);
}

// ---------- app registry ----------
// Hosts a bundled web app (Win AI, the game) in its own window
function renderIframeApp(body, api, src, title) {
  api.setTitle(title);
  body.innerHTML = `<iframe class="appframe" src="${src}" allow="pointer-lock; fullscreen; autoplay; gamepad; clipboard-read; clipboard-write"></iframe>`;
}

const APPS = {
  winai:    { name: 'Win AI',             icon: 'ai',   render: (b, a) => renderIframeApp(b, a, 'ai/win-ai.html', 'Win AI'), single: true, size: [980, 680], mem: 150 },
  blacksite:{ name: 'Blacksite: Warzone', icon: 'game', render: (b, a) => renderIframeApp(b, a, 'games/blacksite.html', 'Blacksite: Warzone'), single: true, size: [1100, 700], mem: 300 },
  explorer: { name: 'File Explorer', icon: 'folder',   render: renderExplorer, size: [840, 540], mem: 60 },
  browser:  { name: 'Google',        icon: 'globe',    render: renderBrowser,  size: [1200, 780], mem: 320 },
  downloads:{ name: 'Downloads',     icon: 'download', render: (b, a) => { a.data.path ??= ['Downloads']; renderExplorer(b, a); }, size: [840, 540], mem: 60 },
  notepad:  { name: 'Notepad',       icon: 'notepad',  render: renderNotepad, size: [700, 500], mem: 30 },
  calc:     { name: 'Calculator',    icon: 'calc',     render: renderCalc, single: true, size: [330, 480], mem: 25 },
  paint:    { name: 'Paint',         icon: 'paint',    render: renderPaint, size: [880, 640], mem: 140 },
  terminal: { name: 'Terminal',      icon: 'terminal', render: renderTerminal, size: [720, 460], mem: 45 },
  taskmgr:  { name: 'Task Manager',  icon: 'taskmgr',  render: renderTaskMgr, single: true, size: [680, 460], mem: 40 },
  events:   { name: 'Event Viewer',  icon: 'events',   render: renderEvents, single: true, size: [760, 460], mem: 35 },
  settings: { name: 'Settings',      icon: 'settings', render: renderSettings, single: true, size: [720, 580], mem: 90 },
  clock:    { name: 'Clock',         icon: 'clock',    render: renderClock, single: true, size: [320, 230], mem: 20 },
  recycle:  { name: 'Recycle Bin',   icon: 'recycle',  render: renderRecycle, single: true, size: [620, 440], mem: 25 },
  pc:       { name: 'Virtual PC', icon: 'pc',       render: renderPC, size: [820, 600], mem: 300 },
  camera:     { name: 'Camera',       icon: 'camera',    render: (b, a) => renderCamera(b, a), single: true, size: [820, 560], mem: 180 },
  gallery:    { name: 'Gallery',      icon: 'gallery',   render: (b, a) => renderGallery(b, a), single: true, size: [860, 560], mem: 90 },
  mediaplayer:{ name: 'Media Player', icon: 'media',     render: (b, a) => renderMediaPlayer(b, a), size: [820, 560], mem: 120 },
  weather:    { name: 'Weather',      icon: 'weather',   render: (b, a) => renderWeather(b, a), single: true, size: [560, 580], mem: 40 },
  zoom:       { name: 'Zoom',         icon: 'zoom',      launch: () => openApp('browser', { url: 'https://zoom.us/' }), render: () => {}, size: [1200, 780], mem: 0 },
  emulator: { name: 'PC Emulator', icon: 'pc', render: (b, a) => renderEmulator(b, a), single: true, size: [940, 680], mem: 512 },
  webapp:   { name: 'Web app',       icon: 'globe',    render: renderWebApp, size: [800, 560], mem: 80, hidden: true }
};
