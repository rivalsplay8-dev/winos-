// ============================================================
// WinOS gaming: Game Mode (less visual load while a game is open) and a daily game time limit.
// Both are set in Settings > Gaming. Settings are kept per profile. Loaded last.
// ============================================================
(() => {
  const GAME_APPS = ['library', 'blacksite'];

  const style = document.createElement('style');
  style.id = 'winos-gaming-css';
  style.textContent = `
    body.gamemode .win,body.gamemode #start{animation:none!important;transition:none!important;box-shadow:none!important}
    body.gamemode #taskbar,body.gamemode #start{backdrop-filter:none!important}
    body.gamemode #taskbar{transform:translateY(calc(100% - 3px));transition:transform .2s ease}
    body.gamemode #taskbar:hover{transform:none}`;
  document.head.appendChild(style);

  const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const profileId = () => { try { return localStorage.getItem('winos-active-profile') || 'default'; } catch { return 'default'; } };
  const storeKey = () => 'winos-gaming-' + profileId();
  const defaults = () => ({ mode: 'auto', limitMin: 0, day: today(), usedSec: 0, warned: false });

  function load() {
    try { return Object.assign(defaults(), JSON.parse(localStorage.getItem(storeKey()) || 'null') || {}); }
    catch { return defaults(); }
  }
  function save() { try { localStorage.setItem(storeKey(), JSON.stringify(S)); } catch {} }

  let S = load();
  const origToast = window.toast;
  const gameWindows = () => [...wins.values()].filter(w => GAME_APPS.includes(w.app));
  const gameOpen = () => gameWindows().length > 0;
  const gameModeOn = () => S.mode === 'on' || (S.mode === 'auto' && gameOpen());

  // While Game Mode is on, pop-ups are muted. Screenshot, recording and time messages still show.
  window.toast = (...args) => {
    const text = String(args[0] || '');
    if (document.body.classList.contains('gamemode') && !/screenshot|recording|game time/i.test(text)) return;
    return origToast(...args);
  };

  function refreshUsed() {
    const el = document.querySelector('[data-gused]');
    if (el) el.textContent = `You have played ${Math.round(S.usedSec / 60)} min today.`;
  }

  // Runs every 2 seconds: applies Game Mode and counts game time
  function tick() {
    if (S.day !== today()) { S.day = today(); S.usedSec = 0; S.warned = false; }
    document.body.classList.toggle('gamemode', gameModeOn());
    if (!(typeof sessionActive !== 'undefined' && sessionActive) || !gameOpen()) return;

    S.usedSec += 2;
    if (S.limitMin > 0) {
      const left = S.limitMin * 60 - S.usedSec;
      if (left <= 600 && left > 0 && !S.warned) {
        S.warned = true;
        origToast('10 minutes of game time left today.');
      }
      if (left <= 0) {
        gameWindows().forEach(w => closeWin(w));
        origToast("Today's game time is up. Come back tomorrow.");
        save();
        lockScreen();
        return;
      }
    }
    save();
    refreshUsed();
  }

  function addSection(set) {
    if (set.dataset.gaming || !set.dataset.extended) return;   // wait until Settings has built its own sections
    set.dataset.gaming = '1';

    const h = document.createElement('h3');
    h.id = 'sec-gaming';
    h.textContent = 'Gaming';
    const d = document.createElement('div');
    d.innerHTML = `
      <div class="opt"><label>Game Mode</label>
        <select data-gm>
          <option value="auto">On while a game is open</option>
          <option value="on">Always on</option>
          <option value="off">Off</option>
        </select>
        <span class="muted">Turns off visual effects, hides the taskbar and mutes pop-ups while you play.</span>
      </div>
      <div class="opt"><label>Daily game time</label>
        <select data-glimit>
          <option value="0">No limit</option>
          <option value="30">30 minutes</option>
          <option value="60">1 hour</option>
          <option value="120">2 hours</option>
          <option value="180">3 hours</option>
          <option value="240">4 hours</option>
        </select>
        <span class="muted" data-gused></span>
      </div>`;
    set.appendChild(h);
    set.appendChild(d);

    const nav = set.querySelector('.set-nav');
    if (nav && !nav.querySelector('[data-jump="gaming"]')) {
      const b = document.createElement('button');
      b.dataset.jump = 'gaming';
      b.textContent = 'Gaming';
      nav.appendChild(b);
    }
    d.querySelector('[data-gm]').value = S.mode;
    d.querySelector('[data-glimit]').value = String(S.limitMin);
    refreshUsed();
  }

  document.addEventListener('change', e => {
    if (e.target.matches('[data-gm]')) { S.mode = e.target.value; save(); tick(); }
    if (e.target.matches('[data-glimit]')) { S.limitMin = +e.target.value; S.warned = false; save(); refreshUsed(); }
  });

  // Add the Gaming section whenever a Settings window appears
  new MutationObserver(() => {
    document.querySelectorAll('.set:not([data-gaming])').forEach(addSection);
  }).observe(document.body, { childList: true, subtree: true });

  setInterval(tick, 2000);
  tick();
})();
