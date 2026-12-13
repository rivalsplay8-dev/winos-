// ============================================================
// WinOS profiles: up to two accounts on this PC. Each profile keeps its own
// saved desktop. The sign-in screen shows a button for each profile.
// Choosing a profile reloads WinOS onto that profile's sign-in.
// Loaded last. kernel.js reads the active profile when it starts.
// ============================================================
(() => {
  const ACTIVE = 'winos-active-profile';
  const LIST = 'winos-profiles';
  const MAX = 2;
  const PENDING = 'winos-pending-db-delete';

  const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const keyFor = id => (id === 'default' ? 'winos' : 'winos-p-' + id);
  const current = () => read(ACTIVE) || 'default';

  function list() {
    try {
      const l = JSON.parse(read(LIST) || 'null');
      if (Array.isArray(l) && l.length) return l;
    } catch {}
    return [{ id: 'default' }];
  }

  function nameOf(id) {
    try {
      const d = JSON.parse(read(keyFor(id)) || 'null');
      return (d && d.account && d.account.username) || 'New profile';
    } catch { return 'New profile'; }
  }

  function switchTo(id) {
    write(ACTIVE, id);
    location.reload();
  }

  function addProfile() {
    const l = list();
    if (l.length >= MAX) return;
    const id = 'p' + Date.now().toString(36);
    write(LIST, JSON.stringify([...l, { id }]));
    switchTo(id);
  }

  function showErr(msg) {
    const e = document.getElementById('lErr');
    if (e) e.textContent = msg;
  }

  // Deletes the profile that is signed in. Needs its password (type it in the box above).
  async function deleteActive() {
    const l = list();
    if (l.length < 2) return showErr('You need at least one profile.');
    const pw = (document.getElementById('lPass') || {}).value || '';
    if (!pw) return showErr("Type this profile's password in the box above, then click Delete this profile.");
    let ok = false;
    try { ok = await K.auth.check(pw); } catch {}
    if (!ok) return showErr('Wrong password for this profile.');
    const id = current();
    if (!confirm(`Delete the profile "${nameOf(id)}"? Its desktop, files and settings will be removed.`)) return;
    K.wipe();                       // removes this profile's saved data and stops it being saved again
    markDelete(filesDbFor(id), emuDbFor(id));  // its files are removed on the next start
    const rest = l.filter(p => p.id !== id);
    write(LIST, JSON.stringify(rest));
    try { localStorage.removeItem(keyFor(id)); } catch {}
    write(ACTIVE, rest[0].id);
    location.reload();
  }

  // Database names for each profile (the default profile keeps the original names)
  const filesDbFor = id => (id === 'default' ? 'winos-files' : 'winos-files-' + id);
  const emuDbFor = id => (id === 'default' ? 'winos-emulator' : 'winos-emulator-' + id);

  function pendingList() {
    try { const p = JSON.parse(read(PENDING) || '[]'); return Array.isArray(p) ? p : []; } catch { return []; }
  }
  function markDelete(...names) {
    write(PENDING, JSON.stringify([...new Set([...pendingList(), ...names])]));
  }
  function forget(name) {
    write(PENDING, JSON.stringify(pendingList().filter(n => n !== name)));
  }

  // Runs after a restart, so the deleted profile's databases are not open any more.
  // Databases still in use are never touched. A database that is blocked is tried again next start.
  function clearPending() {
    const active = [filesDbFor(current()), emuDbFor(current())];
    for (const name of pendingList()) {
      if (active.includes(name)) continue;
      try {
        const req = indexedDB.deleteDatabase(name);
        req.onsuccess = () => forget(name);
      } catch {}
    }
  }

  function render() {
    const lock = document.getElementById('lock');
    if (!lock) return;
    let strip = document.getElementById('profStrip');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'profStrip';
      strip.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.addprof !== undefined) return addProfile();
        if (b.dataset.delprof !== undefined) return deleteActive();
        if (b.dataset.prof && b.dataset.prof !== current()) switchTo(b.dataset.prof);
      });
      lock.appendChild(strip);
    }
    const active = current();
    const all = list();
    strip.textContent = '';
    for (const p of all) {
      const b = document.createElement('button');
      b.dataset.prof = p.id;
      if (p.id === active) b.className = 'on';
      const name = nameOf(p.id);
      const av = document.createElement('span');
      av.className = 'pav';
      av.textContent = (name[0] || 'U').toUpperCase();
      b.append(av, name);
      strip.appendChild(b);
    }
    if (all.length < MAX) {
      const add = document.createElement('button');
      add.dataset.addprof = '';
      add.textContent = '+ Add profile';
      strip.appendChild(add);
    }
    if (all.length >= 2) {
      const del = document.createElement('button');
      del.dataset.delprof = '';
      del.textContent = 'Delete this profile';
      strip.appendChild(del);
    }
  }

  const style = document.createElement('style');
  style.id = 'winos-profiles-css';
  style.textContent = `
    #profStrip{position:absolute;left:0;right:0;bottom:64px;display:flex;justify-content:center;
      gap:10px;flex-wrap:wrap;padding:0 16px;z-index:5}
    #profStrip button{display:flex;align-items:center;gap:10px;min-width:200px;padding:10px 14px;
      border:1px solid rgba(255,255,255,.2);border-radius:8px;background:rgba(0,0,0,.35);
      color:#fff;font:inherit;cursor:pointer}
    #profStrip button:hover{background:rgba(255,255,255,.22)}
    #profStrip button.on{background:rgba(255,255,255,.28);border-color:#fff}
    #profStrip .pav{width:28px;height:28px;border-radius:50%;background:#2f7de1;color:#fff;
      display:grid;place-items:center;font-weight:600}`;
  document.head.appendChild(style);

  // Show the profile buttons whenever the sign-in screen appears
  const lock = document.getElementById('lock');
  if (lock) {
    new MutationObserver(() => { if (!lock.classList.contains('hidden')) render(); })
      .observe(lock, { attributes: true, attributeFilter: ['class'] });
  }
  clearPending();
  render();
})();
