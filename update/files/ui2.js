// ============================================================
// WinOS 1.1 look: Windows 11 style windows, centred taskbar,
// a bigger rounder Start menu, polished app icons, and both themes.
// Loaded last. Styling only: nothing here changes how apps work.
// ============================================================
(() => {
  const css = `
  :root{--radius:8px;--r-win:8px;--r-ctl:6px;--accent-soft:color-mix(in srgb,var(--accent) 22%,transparent)}
  body{-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}

  /* ---- Windows: rounded, soft shadow, opening animation ---- */
  .win{border-radius:var(--r-win);border:1px solid var(--border);
    box-shadow:0 18px 48px rgba(0,0,0,.38),0 2px 8px rgba(0,0,0,.22);
    animation:w11In .22s cubic-bezier(.2,.8,.2,1)}
  body.light .win{box-shadow:0 18px 48px rgba(0,0,0,.14),0 2px 8px rgba(0,0,0,.08)}
  @keyframes w11In{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}
  @media (prefers-reduced-motion:reduce){.win,#start{animation:none!important}}

  /* ---- Taskbar: icons centred, start and tray at the edges ---- */
  #taskbar{display:grid;grid-template-columns:1fr auto 1fr;padding:0 10px;
    background:var(--panel);backdrop-filter:blur(30px) saturate(180%);
    border-top:1px solid var(--border)}
  #taskbar > .tbox:first-child{justify-self:start}
  #taskItems{justify-self:center;gap:4px}
  #tray{justify-self:end}
  #taskbar .tbtn,#taskItems > *{border-radius:var(--r-ctl)}
  #taskbar .tbtn:hover,#taskItems > *:hover{background:var(--hover)}

  /* ---- Start menu: larger, rounder, search box at the top ---- */
  #start{width:640px;height:700px;bottom:60px;border-radius:12px;padding:24px;
    background:var(--panel);backdrop-filter:blur(40px) saturate(180%);
    box-shadow:0 24px 64px rgba(0,0,0,.45);
    animation:w11Start .18s ease}
  @keyframes w11Start{from{opacity:0;transform:translate(-50%,10px)}to{opacity:1;transform:translateX(-50%)}}
  #startSearch{border-radius:8px;height:40px;font-size:14px;padding:0 14px}
  #start h4{letter-spacing:.2px;color:var(--muted)}

  /* ---- Buttons and controls ---- */
  button,input{font-family:inherit}
  .ib,.tbtn,#showDesk{border-radius:var(--r-ctl)}
  input:focus,button:focus-visible{outline:2px solid var(--accent);outline-offset:1px}

  /* ---- App icons: a soft gloss on the colour tile, icon above it ---- */
  .ict{position:relative;overflow:hidden}
  .ict::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;
    background:linear-gradient(180deg,rgba(255,255,255,.28),rgba(255,255,255,0) 55%)}
  .ict svg{position:relative;z-index:1}

  /* ---- Accent highlights ---- */
  #taskItems .tbtn.active,#taskItems > .on{box-shadow:inset 0 -2px 0 var(--accent)}

  /* ---- Smooth mode: no animations or blur on slower computers ---- */
  body.calm .win,body.calm #start{animation:none!important}
  body.calm .win{box-shadow:0 4px 14px rgba(0,0,0,.3)}
  body.calm #taskbar,body.calm #start{transition:none}
  `;

  const style = document.createElement('style');
  style.id = 'winos-look-1-1';
  style.textContent = css;
  document.head.appendChild(style);

  // On slower computers, turn on Smooth mode (Reduce transparency) the first time WinOS starts.
  // If you change the setting yourself, your choice is kept.
  try {
    const s = K.s.settings;
    const weak = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
                 (navigator.deviceMemory && navigator.deviceMemory <= 4);
    if (s.calm === undefined && weak) {
      s.calm = true;
      document.body.classList.add('calm');
      K.save();
    }
  } catch {}
})();
