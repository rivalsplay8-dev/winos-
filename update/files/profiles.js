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
  render();
})();
