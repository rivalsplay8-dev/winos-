// ============================================================
// WinOS revamp: a colourful look with a floating dock and a centred Start menu.
// Look and layout only. Nothing here changes what apps do.
// - Each app gets its own colour (its title-bar stripe), chosen from its name, so windows are easy to tell apart.
// - The taskbar becomes a floating dock at the bottom centre; Start opens above it.
// - Windows fade in on open. Calm mode and reduced-motion turn the motion off.
// Loaded last, so it overrides winui.js and ui2.js.
// ============================================================
(() => {
  const css = document.createElement('style');
  css.id = 'revamp-css';
  css.textContent = `
  :root{
    --accent:#9b5cff;
    --accent2:#ff4fa3;
    --accent3:#ffb020;
    --grad:linear-gradient(135deg,#9b5cff 0%,#ff4fa3 55%,#ffb020 100%);
    --radius:14px;
    --radius-sm:10px;
    --panel:rgba(24,20,38,.74);
    --win:#1b1826;
    --win-fg:#ffffff;
    --fg:#ffffff;
    --border:rgba(255,255,255,.12);
    --hover:rgba(255,255,255,.09);
    --muted:#c6bfd9;
    --shadow:0 18px 50px rgba(0,0,0,.45),0 0 0 1px rgba(255,255,255,.04)
  }
  body.light{
    --panel:rgba(255,255,255,.72);
    --win:#fbf8ff;
    --win-fg:#221a33;
    --fg:#221a33;
    --border:rgba(60,30,90,.12);
    --hover:rgba(60,30,90,.07);
    --muted:#6a5f80;
    --shadow:0 18px 50px rgba(60,30,90,.18)
  }

  /* Windows: rounded, a coloured stripe per app, and a soft glow */
  .win{border-radius:16px;box-shadow:var(--shadow);overflow:hidden;animation:rvFade .22s ease-out}
  .win::before{content:"";position:absolute;left:0;right:0;top:0;height:3px;z-index:3;pointer-events:none;
    background:hsl(var(--app-h,280) 90% 62%)}
  .win .tb{background:linear-gradient(180deg,hsla(var(--app-h,280) 80% 55% / .20),transparent 85%)}
  .win .ctl button{border-radius:0}
  .win .ctl .x:hover{background:#ff4d6d;color:#fff}
  .win.focused,.win:focus-within{box-shadow:0 22px 60px rgba(0,0,0,.5),0 0 0 1px hsla(var(--app-h,280) 90% 62% / .55)}
  @keyframes rvFade{from{opacity:0}to{opacity:1}}

  /* Taskbar: a floating dock at the bottom centre */
  #taskbar{left:50%!important;right:auto!important;bottom:12px!important;top:auto!important;transform:translateX(-50%);
    width:auto!important;min-width:520px;max-width:calc(100vw - 24px);height:58px!important;border-radius:22px!important;
    border:1px solid var(--border)!important;background:var(--panel)!important;box-shadow:0 14px 44px rgba(0,0,0,.42);
    backdrop-filter:blur(30px) saturate(170%)}
  #taskbar .tbtn{border-radius:14px;transition:transform .16s ease,background .16s ease}
  #taskbar .tbtn:hover{transform:translateY(-3px) scale(1.08);background:var(--hover)}
  #taskbar .tbtn.active{background:hsla(280 90% 65% / .22)}
  #taskbar .tbtn.active::after{content:"";position:absolute;left:50%;bottom:2px;width:14px;height:3px;margin-left:-7px;border-radius:2px;background:var(--grad)}
  #startBtn{background:var(--grad)!important;border-radius:14px!important;color:#fff!important}
  body.wp-tbtop #taskbar{top:12px!important;bottom:auto!important}

  /* Start menu: centred above the dock */
  #start{left:50%!important;right:auto!important;bottom:84px!important;transform:translateX(-50%);
    border-radius:22px!important;border:1px solid var(--border)!important;box-shadow:0 24px 70px rgba(0,0,0,.5)!important}
  body.wp-tbtop #start{top:84px!important;bottom:auto!important}

  /* Buttons and toolbars */
  .toolbar button,.dlg button{border-radius:10px}
  .toolbar button:hover{background:var(--hover)}
  .dlg .ok,.dlg button.primary{background:var(--grad);color:#fff;border:0}
  .row.sel{background:hsla(280 90% 65% / .28)!important}

  /* Desktop: a little more room and softer labels */
  #desktop{color:var(--fg)}

  body.calm .win,body.calm #start{animation:none!important}
  @media (prefers-reduced-motion:reduce){.win{animation:none!important}}
  `;
  document.head.appendChild(css);

  // A stable hue for each app name, so every app keeps the same colour
  const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; };
  const tag = el => {
    const w = typeof wins !== 'undefined' ? [...wins.values()].find(x => x.el === el) : null;
    if (!w) return;
    el.dataset.app = w.app;
    el.style.setProperty('--app-h', hue(w.app));
  };

  // Tag windows as they open, and any that are already open
  const layerEl = typeof layer !== 'undefined' ? layer : null;
  if (layerEl) {
    layerEl.querySelectorAll('.win').forEach(tag);
    new MutationObserver(muts => {
      for (const m of muts) m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.classList.contains('win')) tag(n); });
    }).observe(layerEl, { childList: true });
  }
})();
