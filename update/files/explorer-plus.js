// ============================================================
// File Explorer extras (batch 1):
//  1 F2 rename          2 Delete key -> Recycle Bin     3 Enter opens the selected item
//  4 Backspace goes up  5 Ctrl+C / Ctrl+X / Ctrl+V      6 Alt+Enter Properties
//  7 Search box filters this folder                     8 Status line shows item counts and the selection
// Wraps the File Explorer's render, so apps.js is not changed. Loaded after zipper.js.
// ============================================================
(() => {
  // Shared between Explorer windows, so copy in one window can paste in another
  const clip = { mode: null, paths: [] };   // mode: 'copy' | 'cut'

  const css = document.createElement('style');
  css.textContent = `
    .xsearch{width:170px;margin-left:6px;padding:4px 8px;border-radius:6px;border:1px solid var(--line,#3a3a3a);background:var(--panel,transparent);color:inherit}
    .row.xhide{display:none}`;
  document.head.appendChild(css);

  const curPath = body => JSON.parse(body.dataset.path || '[]');
  const selectedRow = body => body.querySelector('.list .row.sel');
  const rowName = row => row.querySelector('.nm').textContent;
  const selectedPath = body => {
    const row = selectedRow(body);
    return row ? [...curPath(body), rowName(row)] : null;
  };

  // Copies a file or a whole folder. Pictures, video and other stored blobs are copied as data.
  async function copyNode(src, destDir) {
    const name = src[src.length - 1];
    const node = K.fs.get(src);
    if (!node) return { ok: false, error: 'Not found.' };
    const parent = K.fs.get(destDir);
    if (!parent || parent.type !== 'dir') return { ok: false, error: 'The destination folder does not exist.' };
    const newName = K.fs.unique(parent, name);
    const dst = [...destDir, newName];
    if (node.type === 'dir') {
      const made = K.fs.mkdir(dst);
      if (!made.ok) return made;
      for (const child of Object.keys(node.children)) {
        const r = await copyNode([...src, child], dst);
        if (!r.ok) return r;
      }
      return { ok: true };
    }
    if (node.ref || node.content === undefined) {
      const url = await K.fs.read(node);
      return K.fs.writeBig(dst, url, node.mime || 'application/octet-stream');
    }
    return K.fs.write(dst, node.content);
  }

  // Estimated size in bytes. Stored blobs are data URLs, so their size is the length of the encoded data.
  async function sizeOf(node) {
    if (node.type === 'dir') {
      let total = 0;
      for (const c of Object.values(node.children)) total += await sizeOf(c);
      return total;
    }
    if (node.ref || node.content === undefined) {
      const url = await K.fs.read(node);
      const i = String(url || '').indexOf(',');
      return i < 0 ? 0 : Math.floor((String(url).length - i - 1) * 3 / 4);
    }
    return new Blob([node.content]).size;
  }

  const fmtSize = b => b < 1024 ? b + ' bytes' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB';

  function enhance(body, api) {
    body.tabIndex = 0;
    const toolbar = body.querySelector('.toolbar');
    const list = body.querySelector('.list');
    const status = body.querySelector('.status');

    // 7: search box
    const search = document.createElement('input');
    search.className = 'xsearch';
    search.placeholder = 'Search this folder';
    toolbar.appendChild(search);

    // 8: status line (item count and the selected item)
    function applyView() {
      const rows = [...list.querySelectorAll('.row')];
      const q = search.value.trim().toLowerCase();
      let shown = 0;
      for (const r of rows) {
        const match = !q || rowName(r).toLowerCase().includes(q);
        r.classList.toggle('xhide', !match);
        if (match) shown++;
      }
      if (!rows.length) return;
      const sel = selectedRow(body);
      status.textContent = `${shown} item(s)` + (q ? ` matching "${search.value.trim()}"` : '') + (sel ? ` · "${rowName(sel)}" selected` : '');
    }
    search.oninput = applyView;
    new MutationObserver(applyView).observe(list, { childList: true });
    list.addEventListener('click', () => setTimeout(applyView, 0));

    // 1-6: keyboard
    body.addEventListener('keydown', async e => {
      if (e.target.matches('input, textarea, select')) return;
      const key = e.key;
      const ctrl = e.ctrlKey || e.metaKey;
      const sel = selectedPath(body);
      let handled = true;

      if (key === 'F2' && sel) {
        const old = sel[sel.length - 1];
        askText('New name', old, v => {
          if (!v || v === old) return;
          const r = K.fs.rename(sel, v);
          if (!r.ok) toast(r.error);
        });
      }
      else if (key === 'Delete' && sel) {
        const r = K.fs.remove(sel);
        if (!r.ok) toast(r.error); else toast(`Moved "${sel[sel.length - 1]}" to the Recycle Bin`);
      }
      else if (key === 'Enter' && e.altKey && sel) {
        showProperties(sel);
      }
      else if (key === 'Enter' && sel) {
        selectedRow(body).dispatchEvent(new Event('dblclick'));
      }
      else if (key === 'Backspace' && !ctrl) {
        const up = body.querySelector('[data-a="up"]');
        if (up) up.click();
      }
      else if (ctrl && (key === 'c' || key === 'x') && sel) {
        clip.mode = key === 'c' ? 'copy' : 'cut';
        clip.paths = [sel];
        toast(`${clip.mode === 'copy' ? 'Copied' : 'Cut'} "${sel[sel.length - 1]}"`);
      }
      else if (ctrl && key === 'v' && clip.paths.length) {
        await paste(body, api);
      }
      else handled = false;

      if (handled) e.preventDefault();
    });

    // Alt+Enter also reachable from the context of a selected row
    async function showProperties(p) {
      const node = K.fs.get(p);
      if (!node) return toast('That item no longer exists.');
      const size = await sizeOf(node);
      const kind = node.type === 'dir' ? 'File folder' : (node.mime || 'File');
      const where = K.fs.str(p.slice(0, -1));
      showMessage(`${p[p.length - 1]} - Properties`,
        `Type: ${kind}\nLocation: ${where}\nSize: ${fmtSize(size)}${node.type === 'dir' ? `\nItems: ${Object.keys(node.children).length}` : ''}`);
    }

    async function paste(body) {
      const dest = curPath(body);
      let done = 0, failed = 0;
      for (const src of clip.paths) {
        const r = clip.mode === 'cut'
          ? K.fs.move(src, dest)
          : await copyNode(src, dest);
        if (r && r.ok) done++;
        else { failed++; toast(r && r.error ? r.error : 'Could not paste.'); }
      }
      if (clip.mode === 'cut') clip.paths = [];
      if (done) toast(`${clip.mode === 'cut' ? 'Moved' : 'Pasted'} ${done} item(s)`);
      return failed === 0;
    }

    applyView();
  }

  // Wrap the existing File Explorer without changing apps.js
  const base = APPS.explorer.render;
  APPS.explorer.render = function (body, api) {
    base(body, api);
    enhance(body, api);
  };
})();
