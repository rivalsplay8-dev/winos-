// ============================================================
// WinOS kernel. Everything here runs inside the renderer, so it models
// kernel services in JavaScript. It does not control real hardware.
//   Kernel          - core state, boot, scheduler tick
//   Process mgmt    - process table, scheduling, run states
//   Memory mgmt     - RAM accounting, low-memory trimming
//   File system     - virtual disk, read/write/delete, Recycle Bin
//   Device / I/O    - device table, interrupt counter
//   Security        - protected system folder, access checks
//   Authentication  - accounts, salted password hashes
//   Event log       - kernel and app event log
//   Updates         - update check
//   Network         - reports connectivity (real browser traffic goes via the browser app)
// ============================================================
const K = (() => {
  // Each profile keeps its own saved desktop. The default profile keeps the original key.
  const KEY = (() => {
    try {
      const id = localStorage.getItem('winos-active-profile');
      return id && id !== 'default' ? 'winos-p-' + id : 'winos';
    } catch { return 'winos'; }
  })();
  // Files for each profile live in their own database, so deleting a profile can remove them all
  const FILES_DB = (() => {
    try {
      const id = localStorage.getItem('winos-active-profile');
      return id && id !== 'default' ? 'winos-files-' + id : 'winos-files';
    } catch { return 'winos-files'; }
  })();
  const VERSION = (window.winos && window.winos.version) || '1.0.0';
  const RAM_MB = 8192;
  const BASE_MB = 1400;

  let S = null;
  const procs = new Map();
  let nextPid = 100;
  const events = [];
  const subs = new Set();
  let interrupts = 0;
  let slices = 0;

  const defaults = () => ({
    version: VERSION,
    account: null,           // { username, email, dob, salt, hash, created }
    fs: { type: 'dir', children: {
      Desktop:   { type: 'dir', children: { 'Welcome.txt': { type: 'file', content: 'Welcome to WinOS.\n\nThis desktop runs entirely in your browser.\nOpen Google from the taskbar: anything you download appears in the Downloads folder here.' } } },
      Documents: { type: 'dir', children: {} },
      Downloads: { type: 'dir', children: {} },
      Music:     { type: 'dir', children: {} },
      Pictures:  { type: 'dir', children: {} },
      Videos:    { type: 'dir', children: {} },
      Windows:   { type: 'dir', children: { 'system.ini': { type: 'file', content: '[boot]\nshell=WinOS\nversion=1.0.0\nprotected=yes' } } }
    }},
    recycle: [],
    settings: { theme: 'dark', wallpaper: 'w1', startup: ['clock'], screensaver: 15, fullscreen: false,
      nightlight: { on: false, strength: 50, from: '20:00', to: '07:00' }, weather: null,
      wallpaperPath: null,
      taskbarPins: ['explorer', 'browser', 'notepad', 'settings'],
      desktopPins: ['explorer', 'recycle', 'browser', 'downloads', 'notepad', 'calc', 'paint', 'terminal', 'settings', 'taskmgr', 'winai', 'blacksite', 'camera', 'gallery'] }
  });

  // ---------- core / storage ----------
  function load() {
    try { S = JSON.parse(localStorage.getItem(KEY)) || defaults(); } catch { S = defaults(); }
    const d = defaults();
    S.recycle ??= [];
    S.settings = { ...d.settings, ...(S.settings || {}) };
    S.fs ??= d.fs;
    if (!S.fs.children.Windows) S.fs.children.Windows = d.fs.children.Windows;
    if (!S.fs.children.Downloads) S.fs.children.Downloads = { type: 'dir', children: {} };
    S.version = VERSION;
    // Schema versioning: older saves get the fields they lack
    if ((S.schema || 1) < 2) {
      S.settings.explorerSort ??= 'name';
    }
    S.schema = 2;
    // Validate values that could break the UI if they were edited by hand
    if (![0, 1, 5, 15, 30, 60].includes(S.settings.screensaver)) S.settings.screensaver = 15;
    if (S.settings.theme !== 'light') S.settings.theme = 'dark';
  }
  // Saves are batched: many changes in a short time become one write. Pending changes are
  // written when the window closes or reloads, so nothing is lost.
  let saveTimer = null, wiped = false;
  function flushNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (wiped || !S) return true;
    try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
    catch { log('error', 'storage', 'Disk full: changes were not saved'); return false; }
  }
  function save() { clearTimeout(saveTimer); saveTimer = setTimeout(flushNow, 250); return true; }
  function wipe() { wiped = true; clearTimeout(saveTimer); try { localStorage.removeItem(KEY); } catch {} }
  addEventListener('pagehide', flushNow);
  addEventListener('beforeunload', flushNow);
  function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
  function notify() { subs.forEach(fn => { try { fn(); } catch (e) { log('error', 'ui', String(e)); } }); }
  function log(level, src, msg) {
    events.unshift({ t: new Date(), level, src, msg });
    if (events.length > 300) events.length = 300;
  }

  // ---------- large file storage (IndexedDB, so photos and videos are not limited by localStorage) ----------
  let blobDb = null;
  const blobDbOpen = () => blobDb ??= new Promise((res, rej) => {
    const r = indexedDB.open(FILES_DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('blobs');
    r.onsuccess = () => res(r.result);
    r.onerror = () => { blobDb = null; rej(r.error || new Error('File storage is unavailable')); };
  });
  async function blobTx(mode, fn) {
    const db = await blobDbOpen();
    return new Promise((res, rej) => {
      const t = db.transaction('blobs', mode);
      const req = fn(t.objectStore('blobs'));
      let out;
      if (req) req.onsuccess = () => { out = req.result; };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error || new Error('File storage error'));
      t.onabort = () => rej(t.error || new Error('Storage is full. Delete some files and try again.'));
    });
  }
  const blobs = {
    put: (k, v) => blobTx('readwrite', s => s.put(v, k)),
    get: k => blobTx('readonly', s => s.get(k)),
    del: k => blobTx('readwrite', s => s.delete(k))
  };

  // ---------- file system ----------
  const getNode = p => {
    let n = S.fs;
    for (const k of p) {
      if (!n || n.type !== 'dir') return null;
      n = n.children[k];
    }
    return n || null;
  };
  const pathStr = p => 'C:\\' + p.join('\\');
  const uniqueName = (dir, base) => {
    if (!dir.children[base]) return base;
    const dot = base.lastIndexOf('.');
    const stem = dot > 0 ? base.slice(0, dot) : base;
    const ext = dot > 0 ? base.slice(dot) : '';
    let i = 2;
    while (dir.children[`${stem} (${i})${ext}`]) i++;
    return `${stem} (${i})${ext}`;
  };
  // Security layer: the Windows folder is protected system space
  const canWrite = p => p[0] !== 'Windows';
  // Windows does not allow these characters in file or folder names
  const validName = n => typeof n === 'string' && n.length > 0 && n.length < 230 &&
    n.trim() === n && !/[\\/:*?"<>|]/.test(n);
  const badNameMsg = 'That name contains characters Windows does not allow: \\ / : * ? " < > |';

  const fs = {
    get: getNode,
    str: pathStr,
    unique: uniqueName,
    canWrite,
    write(p, content) {
      if (!validName(p[p.length - 1])) return { ok: false, error: badNameMsg };
      if (!canWrite(p)) { log('warn', 'security', `Access denied: ${pathStr(p)}`); return { ok: false, error: 'Access denied. This folder is protected by the system.' }; }
      const par = getNode(p.slice(0, -1));
      if (!par || par.type !== 'dir') return { ok: false, error: 'The path does not exist.' };
      par.children[p[p.length - 1]] = { type: 'file', content };
      save(); notify();
      return { ok: true };
    },
    mkdir(p) {
      if (!validName(p[p.length - 1])) return { ok: false, error: badNameMsg };
      if (!canWrite(p)) { log('warn', 'security', `Access denied: ${pathStr(p)}`); return { ok: false, error: 'Access denied.' }; }
      const par = getNode(p.slice(0, -1));
      if (!par || par.type !== 'dir') return { ok: false, error: 'The path does not exist.' };
      par.children[p[p.length - 1]] = { type: 'dir', children: {} };
      save(); notify();
      return { ok: true };
    },
    remove(p) {
      const name = p[p.length - 1], from = p.slice(0, -1);
      const d = getNode(from);
      if (!d || !d.children[name]) return { ok: false, error: 'Not found.' };
      if (!canWrite(p)) { log('warn', 'security', `Access denied: ${pathStr(p)}`); return { ok: false, error: 'Access denied. This is a protected system file.' }; }
      S.recycle.push({ name, node: d.children[name], from });
      delete d.children[name];
      save(); notify();
      return { ok: true };
    },
    // Every folder on the virtual disk (except the protected Windows folder), for "Move to"
    folders() {
      const out = [];
      const walk = (node, path) => {
        for (const [n, c] of Object.entries(node.children)) {
          if (c.type !== 'dir') continue;
          const p = [...path, n];
          if (p[0] === 'Windows') continue;
          out.push(p);
          walk(c, p);
        }
      };
      walk(S.fs, []);
      return out;
    },
    // Move a file or folder into another folder. Name clashes get " (2)" added.
    move(src, destDir) {
      const name = src[src.length - 1], from = getNode(src.slice(0, -1)), dest = getNode(destDir);
      if (!from || !from.children[name]) return { ok: false, error: 'Not found.' };
      if (!dest || dest.type !== 'dir') return { ok: false, error: 'The destination folder does not exist.' };
      if (!canWrite(src) || !canWrite(destDir)) { log('warn', 'security', 'Move blocked: protected folder'); return { ok: false, error: 'Access denied. This folder is protected.' }; }
      if (from === dest) return { ok: false, error: 'It is already in that folder.' };
      const node = from.children[name];
      const d = destDir.join('/'), s = src.join('/');
      if (node.type === 'dir' && (d === s || d.startsWith(s + '/'))) return { ok: false, error: 'You cannot move a folder into itself.' };
      const newName = uniqueName(dest, name);
      delete from.children[name];
      dest.children[newName] = node;
      save(); notify();
      return { ok: true, name: newName };
    },
    rename(p, newName) {
      const name = p[p.length - 1], dir = getNode(p.slice(0, -1));
      if (!dir || !dir.children[name]) return { ok: false, error: 'Not found.' };
      if (!canWrite(p)) { log('warn', 'security', `Access denied: ${pathStr(p)}`); return { ok: false, error: 'Access denied. This is a protected system file.' }; }
      if (!validName(newName)) return { ok: false, error: badNameMsg };
      if (dir.children[newName]) return { ok: false, error: 'That name already exists.' };
      dir.children[newName] = dir.children[name];
      delete dir.children[name];
      save(); notify();
      return { ok: true };
    },
    restore(i) {
      const it = S.recycle[i];
      if (!it) return { ok: false };
      let dest = getNode(it.from);
      if (!dest || dest.type !== 'dir') dest = S.fs.children.Documents;
      dest.children[uniqueName(dest, it.name)] = it.node;
      S.recycle.splice(i, 1);
      save(); notify();
      return { ok: true };
    },
    emptyRecycle() {
      for (const it of S.recycle) if (it.node && it.node.ref) blobs.del(it.node.ref).catch(() => {});
      S.recycle = []; save(); notify();
    },
    // Store a file whose content is too big for localStorage (photos, videos, large downloads)
    async putBlobNode(p, dataUrl, mime) {
      const key = 'f:' + p.join('/') + ':' + Date.now() + ':' + Math.random().toString(36).slice(2, 8);
      await blobs.put(key, dataUrl);
      const par = getNode(p.slice(0, -1));
      if (!par || par.type !== 'dir') throw new Error('The folder does not exist.');
      par.children[p[p.length - 1]] = { type: 'file', content: '', ref: key, mime: mime || '' };
      save(); notify();
      return true;
    },
    async writeBig(p, dataUrl, mime) {
      if (!canWrite(p)) { log('warn', 'security', `Access denied: ${pathStr(p)}`); return { ok: false, error: 'Access denied.' }; }
      try { await fs.putBlobNode(p, dataUrl, mime); return { ok: true }; }
      catch (e) { return { ok: false, error: e.message || 'Could not save the file.' }; }
    },
    // Read a file as a data URL (or text). Works for small and large files.
    async read(node) {
      if (!node) return null;
      if (node.ref) return blobs.get(node.ref);
      return node.content;
    },
    // Called when a file finishes downloading in the browser
    async saveDownload(name, dataUrl, mime) {
      let dir = getNode(['Downloads']);
      if (!dir) { S.fs.children.Downloads = { type: 'dir', children: {} }; dir = S.fs.children.Downloads; }
      const isText = /^text\//.test(mime || '') || /\.(txt|md|csv|json|js|css|html?|xml)$/i.test(name);
      const finalName = uniqueName(dir, name);
      if (isText) {
        dir.children[finalName] = { type: 'file', content: await (await fetch(dataUrl)).text(), mime: mime || '' };
      } else {
        await fs.putBlobNode(['Downloads', finalName], dataUrl, mime);
      }
      save();
      log('info', 'download', `Saved ${finalName} to WinOS Downloads`);
      notify();
      return finalName;
    }
  };

  // ---------- process management ----------
  const proc = {
    spawn(app, name, memMb) {
      const pid = nextPid++;
      procs.set(pid, { pid, app, name, state: 'Running', mem: memMb, cpu: 0 });
      log('info', 'process', `Started ${name} (PID ${pid})`);
      return pid;
    },
    kill(pid) {
      const p = procs.get(pid);
      if (!p) return;
      procs.delete(pid);
      log('info', 'process', `Ended ${p.name} (PID ${pid})`);
    },
    suspend(pid, on) {
      const p = procs.get(pid);
      if (p) p.state = on ? 'Suspended' : 'Running';
    },
    list: () => [...procs.values()],
    slices: () => slices
  };

  // ---------- memory management ----------
  const mem = {
    total: RAM_MB,
    used: () => BASE_MB + [...procs.values()].reduce((a, p) => a + p.mem, 0),
    pressure: () => mem.used() / RAM_MB
  };

  // Round-robin scheduler: every tick, each runnable process gets a time slice
  function schedulerTick() {
    for (const p of procs.values()) {
      if (p.state === 'Running') {
        p.cpu = Math.min(40, p.cpu * 0.6 + Math.random() * 4);
        slices++;
      } else {
        p.cpu = 0;
      }
    }
    interrupts += 2 + Math.floor(Math.random() * 4);
  }

  // ---------- devices / I/O ----------
  const dev = {
    list() {
      return [
        { name: 'Keyboard',                type: 'Input',    driver: 'hid-keyboard', status: 'OK' },
        { name: 'Pointer (mouse / touch)', type: 'Input',    driver: 'hid-pointer',  status: 'OK' },
        { name: 'Display',                 type: 'Graphics', driver: 'gpu-canvas',   status: `${innerWidth}x${innerHeight}` },
        { name: 'Storage (virtual disk)',  type: 'Storage',  driver: 'localStorage', status: `${(JSON.stringify(S || {}).length / 1024).toFixed(0)} KB used` },
        { name: 'Audio output',            type: 'Audio',    driver: 'web-audio',    status: 'OK' },
        { name: 'Network adapter',         type: 'Network',  driver: 'net-stack',    status: navigator.onLine ? 'Connected' : 'Offline' },
        { name: 'Interrupt controller',    type: 'Kernel',   driver: 'irq',          status: `${interrupts} serviced` }
      ];
    }
  };

  // ---------- security ----------
  const sec = {
    user: () => S.account ? S.account.username : null,
    rules: () => [
      'Standard user: cannot modify the Windows system folder',
      'Passwords are stored as salted SHA-256 hashes',
      'Each program runs as its own process and cannot write another process\'s memory',
      'Downloads are isolated from the real computer by the browser sandbox'
    ]
  };

  // ---------- authentication ----------
  async function hashPw(pw, salt) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pw));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  const newSalt = () => [...crypto.getRandomValues(new Uint32Array(4))].map(x => x.toString(36)).join('');
  const auth = {
    exists: () => !!(S && S.account),
    async create({ username, email, dob, password }) {
      const salt = newSalt();
      S.account = { username, email: email || '', dob, salt, hash: await hashPw(password, salt), created: new Date().toISOString() };
      save();
      log('info', 'auth', `Account created for ${username}`);
    },
    async check(pw) {
      if (!S.account) return false;
      return (await hashPw(pw, S.account.salt)) === S.account.hash;
    },
    async changePassword(oldPw, newPw) {
      if (!(await auth.check(oldPw))) { log('warn', 'auth', 'Failed password change: wrong current password'); return false; }
      const salt = newSalt();
      S.account.salt = salt;
      S.account.hash = await hashPw(newPw, salt);
      save();
      log('info', 'auth', 'Password changed');
      return true;
    },
    updateProfile(patch) { Object.assign(S.account, patch); save(); }
  };

  // ---------- updates ----------
  const update = {
    current: () => S.version,
    async check() {
      // Use the real updater in the Electron main process when it is available
      if (window.winos && window.winos.checkUpdates) {
        const r = await window.winos.checkUpdates();
        if (!r || !r.ok) {
          const reason = (r && r.reason) || 'Could not reach the update server';
          log('warn', 'update', 'Update check failed: ' + reason);
          return { current: S.version, latest: null, reason };
        }
        log('info', 'update', r.updated ? 'Update ' + r.version + ' downloaded' : 'Update check: system is up to date');
        return { current: r.upToDate ? r.version : S.version, latest: r.version };
      }
      return new Promise(res => setTimeout(() => {
        log('info', 'update', 'Update check: system is up to date');
        res({ current: S.version, latest: S.version });
      }, 1200));
    }
  };

  // ---------- restore points: snapshots of the whole virtual disk, kept in IndexedDB ----------
  const snapshots = {
    async take() {
      flushNow();
      await blobs.put('snap:' + Date.now(), JSON.stringify(S));
      const keys = (await blobTx('readonly', s => s.getAllKeys())).filter(k => String(k).startsWith('snap:')).sort();
      for (const k of keys.slice(0, Math.max(0, keys.length - 5))) await blobs.del(k);
      log('info', 'restore', 'Restore point created');
    },
    async list() {
      const keys = (await blobTx('readonly', s => s.getAllKeys())).filter(k => String(k).startsWith('snap:')).sort().reverse();
      return keys.map(k => ({ key: k, time: new Date(+String(k).slice(5)) }));
    },
    async restore(key) {
      const txt = await blobs.get(key);
      if (!txt) { log('error', 'restore', 'That restore point could not be found'); return false; }
      S = JSON.parse(txt);
      wiped = false;
      flushNow();
      log('info', 'restore', 'Restored a restore point');
      location.reload();
      return true;
    }
  };

  // ---------- kernel start ----------
  function start() {
    setInterval(schedulerTick, 1000);
    addEventListener('error', e => log('error', 'app',
      `${e.message || 'Unknown error'}${e.filename ? ` (${e.filename.split('/').pop()}:${e.lineno})` : ''}`));
    addEventListener('unhandledrejection', e => log('error', 'app', String(e.reason)));
    log('info', 'kernel', `WinOS kernel ${VERSION} started`);
  }

  return {
    load, save, subscribe, notify, log, start, flush: flushNow, wipe, snapshots,
    events: () => events,
    get s() { return S; },
    version: VERSION,
    fs, proc, mem, dev, sec, auth, update,
    network: () => navigator.onLine ? 'Connected' : 'Offline'
  };
})();
