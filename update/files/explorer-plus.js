// ============================================================
// File Explorer, batch 1 (15 features):
//  1 Right-click menu on files and folders        9  Backspace goes up a folder
//  2 Right-click menu on empty space             10  Copy path (menu, Ctrl+Shift+C)
//  3 Ctrl+click adds or removes one item         11  Open in new window (menu)
//  4 Shift+click selects a range                 12  Properties (menu, Alt+Enter)
//  5 Ctrl+A selects everything                   13  Selection count in the status bar
//  6 Ctrl+C copies, folders included             14  Ctrl+Shift+N makes a new folder
//  7 Ctrl+X cuts, Ctrl+V pastes                  15  Escape clears the selection
//  8 Enter opens the selected item
// Rename (F2), Delete (Del) and Extract all already exist in apps.js and zipper.js.
// Loaded last. Works on every File Explorer window.
// ============================================================
(() => {
  let clip = null;     // { op: 'copy' | 'cut', items: [path, ...] }
  let anchor = null;   // last row clicked, used for Shift+click ranges
  let menu = null;

  const css = document.createElement('style');
  css.textContent = `
    .xm{position:fixed;z-index:99999;min-width:220px;padding:6px;border-radius:8px;background:#2b2b2b;color:#fff;
      box-shadow:0 8px 24px rgba(0,0,0,.45);font:13px "Segoe UI",sans-serif}
    .xm button{display:flex;justify-content:space-between;gap:24px;width:100%;text-align:left;background:none;border:0;
      color:inherit;padding:7px 10px;border-radius:5px;cursor:pointer;font:inherit}
    .xm button:hover{background:rgba(255,255,255,.1)}
    .xm hr{border:0;border-top:1px solid rgba(255,255,255,.12);margin:4px 0}
    .xm .k{opacity:.6;font-size:11px}`;
  document.head.appendChild(css);

  // ---------- helpers ----------
  // The window body of a File Explorer (it is the only body that has a path)
  const bodyOf = el => {
    const b = el && el.closest ? el.closest('.body') : null;
    return b && b.dataset.path ? b : null;
  };
  const pathOf = body => JSON.parse(body.dataset.path);
  const rowsOf = body => [...body.querySelectorAll('.list .row')];
  const selectedRows = body => [...body.querySelectorAll('.list .row.sel')];
  const nameOf = row => row.querySelector('.nm').textContent;
  const winOf = body => [...wins.values()].find(w => w.el.contains(body));
  const refreshOf = body => { const w = winOf(body); if (w && w.refresh) w.refresh(); };

  // Shows how many items are selected, at the end of the status line
  function setCount(body) {
    const st = body.querySelector('.status');
    if (!st) return;
    const n = selectedRows(body).length;
    st.textContent = st.textContent.replace(/ · \d+ selected$/, '') + (n ? ` · ${n} selected` : '');
  }

  function selectAll(body) {
    rowsOf(body).forEach(r => r.classList.add('sel'));
    setCount(body);
  }
  function selectNone(body) {
    rowsOf(body).forEach(r => r.classList.remove('sel'));
    setCount(body);
  }

  // Click, Ctrl+click and Shift+click selection. Plain clicks still run apps.js's own handler.
  document.addEventListener('click', e => {
    const body = bodyOf(e.target);
    if (!body) return;
    const row = e.target.closest('.row');
    if (!row || !body.contains(row)) return;

    if (e.ctrlKey || e.shiftKey) {
      e.stopPropagation();
      e.preventDefault();
      const rows = rowsOf(body);
      if (e.shiftKey && anchor && rows.includes(anchor)) {
        const a = rows.indexOf(anchor), b = rows.indexOf(row);
        rows.forEach((r, i) => r.classList.toggle('sel', i >= Math.min(a, b) && i <= Math.max(a, b)));
      } else {
        row.classList.toggle('sel');
      }
      anchor = row;
      setCount(body);
      return;
    }
    anchor = row;
    setTimeout(() => setCount(body), 0);   // runs after apps.js has changed the selection
  }, true);

  // ---------- right-click menu ----------
  function closeMenu() { if (menu) { menu.remove(); menu = null; } }
  document.addEventListener('mousedown', e => { if (menu && !menu.contains(e.target)) closeMenu(); }, true);

  function openMenu(x, y, items) {
    closeMenu();
    menu = document.createElement('div');
    menu.className = 'xm';
    menu.innerHTML = items.map((it, i) => it === 'sep'
      ? '<hr>'
      : `<button data-i="${i}">${esc(it.label)}${it.key ? `<span class="k">${esc(it.key)}</span>` : ''}</button>`).join('');
    document.body.appendChild(menu);
    menu.style.left = Math.max(0, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = Math.max(0, Math.min(y, innerHeight - menu.offsetHeight - 8)) + 'px';
    menu.onclick = e => {
      const b = e.target.closest('button[data-i]');
      if (!b) return;
      const it = items[+b.dataset.i];
      closeMenu();
      it.run();
    };
  }

  document.addEventListener('contextmenu', e => {
    const body = bodyOf(e.target);
    if (!body) return;
    e.preventDefault();
    const row = e.target.closest('.row');
    if (row && body.contains(row)) {
      if (!row.classList.contains('sel')) { selectNone(body); row.classList.add('sel'); setCount(body); }
      return rowMenu(body, e.clientX, e.clientY);
    }
    openMenu(e.clientX, e.clientY, [
      { label: 'New folder', key: 'Ctrl+Shift+N', run: () => newFolder(body) },
      { label: 'Paste', key: 'Ctrl+V', run: () => paste(body) },
      'sep',
      { label: 'Select all', key: 'Ctrl+A', run: () => selectAll(body) },
      { label: 'Properties', key: 'Alt+Enter', run: () => properties(body) }
    ]);
  });

  function rowMenu(body, x, y) {
    const dir = pathOf(body);
    const names = selectedRows(body).map(nameOf);
    const one = names.length === 1 ? names[0] : null;
    const oneNode = one ? K.fs.get([...dir, one]) : null;
    const items = [
      { label: 'Open', key: 'Enter', run: () => openSelected(body) }
    ];
    if (oneNode && oneNode.type === 'dir') items.push({ label: 'Open in new window', run: () => openApp('explorer', { path: [...dir, one] }) });
    items.push('sep',
      { label: 'Cut', key: 'Ctrl+X', run: () => cutOrCopy('cut', body) },
      { label: 'Copy', key: 'Ctrl+C', run: () => cutOrCopy('copy', body) },
      { label: 'Paste', key: 'Ctrl+V', run: () => paste(body) },
      'sep',
      { label: 'Rename', key: 'F2', run: () => rename(body, one) },
      { label: 'Delete', key: 'Del', run: () => removeSelected(body) },
      { label: 'Copy path', key: 'Ctrl+Shift+C', run: () => copyPath(body) },
      'sep',
      { label: 'Properties', key: 'Alt+Enter', run: () => properties(body) });
    openMenu(x, y, items);
  }

  // ---------- actions ----------
  function openSelected(body) {
    const rows = selectedRows(body);
    if (!rows.length) return;
    rows[0].dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));   // same as double-clicking it
  }

  function newFolder(body) {
    const b = body.querySelector('[data-a="newdir"]');
    if (b) b.click();
  }

  function rename(body, one) {
    if (!one) return toast('Select one item to rename.');
    const dir = pathOf(body);
    askText('Rename', one, v => {
      if (!v || v === one) return;
      const r = K.fs.rename([...dir, one], v);
      if (!r.ok) toast(r.error); else refreshOf(body);
    });
  }

  function removeSelected(body) {
    const dir = pathOf(body);
    const names = selectedRows(body).map(nameOf);
    if (!names.length) return toast('Select something to delete.');
    let done = 0;
    for (const n of names) {
      const r = K.fs.remove([...dir, n]);
      if (r.ok) done++; else toast(r.error);
    }
    if (done) toast(`Moved ${done} item(s) to the Recycle Bin`);
    refreshOf(body);
  }

  function cutOrCopy(op, body) {
    const dir = pathOf(body);
    const items = selectedRows(body).map(r => [...dir, nameOf(r)]);
    if (!items.length) return toast('Select something first.');
    clip = { op, items };
    toast(`${items.length} item(s) ${op === 'cut' ? 'cut' : 'copied'}. Press Ctrl+V in a folder to paste.`);
  }

  // Copies a file or folder (with everything inside it) into a folder
  async function copyInto(src, destDir) {
    const node = K.fs.get(src);
    if (!node) return false;
    const dirObj = K.fs.get(destDir);
    const target = [...destDir, K.fs.unique(dirObj, src[src.length - 1])];
    if (node.type === 'dir') {
      K.fs.mkdir(target);
      for (const child of Object.keys(node.children)) await copyInto([...src, child], target);
      return true;
    }
    if (node.ref) {
      const url = await K.fs.read(node);
      if (!url) return false;
      const r = await K.fs.writeBig(target, url, node.mime || 'application/octet-stream');
      return !!(r && r.ok);
    }
    const r = K.fs.write(target, node.content || '');
    return !!(r && r.ok);
  }

  async function paste(body) {
    if (!clip) return toast('Nothing to paste. Copy or cut something first.');
    const dest = pathOf(body);
    if (!K.fs.canWrite(dest)) return toast('Access denied. This folder is protected.');
    const made = window.wpBatchStart ? window.wpBatchStart() : null;   // lets Ctrl+Z undo the whole paste
    const destStr = dest.join('/');
    let done = 0;
    for (const src of clip.items) {
      if (clip.op === 'cut') {
        const r = K.fs.move(src, dest);
        if (r.ok) done++; else toast(r.error);
      } else {
        const srcStr = src.join('/');
        const node = K.fs.get(src);
        if (node && node.type === 'dir' && (destStr === srcStr || destStr.startsWith(srcStr + '/'))) {
          toast('You cannot copy a folder into itself.');
          continue;
        }
        if (await copyInto(src, dest)) done++;
      }
    }
    if (clip.op === 'cut') clip = null;   // a cut is pasted once, like Windows
    if (window.wpBatchEnd) window.wpBatchEnd(made, clip === null ? 'Paste' : 'Paste (copy)');
    if (done) toast(`Pasted ${done} item(s)`);
    refreshOf(body);
  }

  function copyPath(body) {
    const dir = pathOf(body);
    const names = selectedRows(body).map(nameOf);
    const text = names.length ? names.map(n => K.fs.str([...dir, n])).join('\n') : K.fs.str(dir);
    const done = () => toast('Path copied');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => toast(text));
    } else {
      toast(text);
    }
  }

  function properties(body) {
    const dir = pathOf(body);
    const names = selectedRows(body).map(nameOf);
    const where = K.fs.str(dir);
    if (names.length > 1) {
      return showMessage(`${names.length} items selected`, `Location: ${where}`);
    }
    const name = names.length === 1 ? names[0] : (dir.length ? dir[dir.length - 1] : 'This PC');
    const node = names.length === 1 ? K.fs.get([...dir, name]) : K.fs.get(dir);
    const isDir = !!node && node.type === 'dir';
    const ext = name.includes('.') ? name.split('.').pop().toUpperCase() : '';
    const type = isDir ? 'Folder' : ext ? `${ext} file` : 'File';
    const contents = !node ? '' : isDir
      ? `${Object.keys(node.children).length} item(s)`
      : node.ref ? 'Stored in WinOS' : `${(node.content || '').length} characters`;
    const parent = names.length === 1 ? where : K.fs.str(dir.slice(0, -1));
    showMessage(name, `Type: ${type} · Location: ${parent} · Contents: ${contents}`);
  }

  // ---------- keyboard ----------
  document.addEventListener('keydown', e => {
    if (!sessionActive || !activeWin || !activeWin.el) return;
    const body = activeWin.el.querySelector('.body[data-path]');
    if (!body) return;
    if (e.target.closest && e.target.closest('input, textarea')) return;
    const k = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;

    if (ctrl && k === 'a') { e.preventDefault(); selectAll(body); }
    else if (ctrl && e.shiftKey && k === 'c') { e.preventDefault(); copyPath(body); }
    else if (ctrl && e.shiftKey && k === 'n') { e.preventDefault(); newFolder(body); }
    else if (ctrl && k === 'c') { e.preventDefault(); cutOrCopy('copy', body); }
    else if (ctrl && k === 'x') { e.preventDefault(); cutOrCopy('cut', body); }
    else if (ctrl && k === 'v') { e.preventDefault(); paste(body); }
    else if (e.key === 'Enter' && e.altKey) { e.preventDefault(); properties(body); }
    else if (e.key === 'Enter') { if (selectedRows(body).length) { e.preventDefault(); openSelected(body); } }
    else if (e.key === 'Backspace') { const up = body.querySelector('[data-a="up"]'); if (up) { e.preventDefault(); up.click(); } }
    else if (e.key === 'Escape') { if (menu) closeMenu(); else selectNone(body); }
  }, true);
})();
