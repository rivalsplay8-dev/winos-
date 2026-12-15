// ============================================================
// WinOS look: neutral, with a floating dock, a centred Start menu, and a black default wallpaper
// with a glowing "WinOS" logo that fades out at the edges.
// Look and layout only. Nothing here changes what apps do.
// Loaded last, so it overrides winui.js and ui2.js.
// ============================================================
(() => {
  const css = document.createElement('style');
  css.id = 'revamp-css';
  css.textContent = `
  :root{
    --accent:#e6e6e6;
    --radius:12px;
    --radius-sm:8px;
    --panel:rgba(22,22,22,.78);
    --win:#1c1c1c;
    --win-fg:#ffffff;
    --fg:#ffffff;
    --border:rgba(255,255,255,.10);
    --hover:rgba(255,255,255,.08);
    --muted:#b5b5b5;
    --shadow:0 18px 48px rgba(0,0,0,.45)
  }
  body.light{
    --panel:rgba(250,250,250,.8);
    --win:#f6f6f6;
    --win-fg:#161616;
    --fg:#161616;
    --border:rgba(0,0,0,.10);
    --hover:rgba(0,0,0,.05);
    --muted:#555;
    --shadow:0 18px 48px rgba(0,0,0,.16)
  }

  /* Windows: rounded, plain title bar, soft shadow */
  .win{border-radius:14px;box-shadow:var(--shadow);overflow:hidden;animation:rvFade .2s ease-out}
  .win .tb{background:transparent}
  .win .ctl .x:hover{background:#c42b1c;color:#fff}
  @keyframes rvFade{from{opacity:0}to{opacity:1}}

  /* Taskbar: a floating dock at the bottom centre */
  #taskbar{left:50%!important;right:auto!important;bottom:12px!important;top:auto!important;transform:translateX(-50%);
    width:auto!important;min-width:520px;max-width:calc(100vw - 24px);height:56px!important;border-radius:20px!important;
    border:1px solid var(--border)!important;background:var(--panel)!important;box-shadow:0 14px 40px rgba(0,0,0,.4);
    backdrop-filter:blur(30px) saturate(120%)}
  #taskbar .tbtn{border-radius:12px;transition:transform .16s ease,background .16s ease}
  #taskbar .tbtn:hover{transform:translateY(-2px);background:var(--hover)}
  #taskbar .tbtn.active{background:rgba(255,255,255,.12)}
  #taskbar .tbtn.active::after{content:"";position:absolute;left:50%;bottom:2px;width:12px;height:3px;margin-left:-6px;border-radius:2px;background:var(--fg)}
  body.wp-tbtop #taskbar{top:12px!important;bottom:auto!important}

  /* Start menu: centred above the dock */
  #start{left:50%!important;right:auto!important;bottom:80px!important;transform:translateX(-50%);
    border-radius:18px!important;border:1px solid var(--border)!important;box-shadow:0 24px 64px rgba(0,0,0,.5)!important}
  body.wp-tbtop #start{top:80px!important;bottom:auto!important}

  /* Buttons and selections */
  .toolbar button,.dlg button{border-radius:8px}
  .toolbar button:hover{background:var(--hover)}
  .row.sel{background:rgba(255,255,255,.12)!important}

  /* Default wallpaper: black with a slanted, glowing WinOS that fades at the edges */
  #wpLogo{display:none;position:absolute;inset:0;align-items:center;justify-content:center;pointer-events:none;overflow:hidden}
  #wallpaper[data-default="1"]{background:#000!important;background-image:none!important}
  #wallpaper[data-default="1"] #wpLogo{display:flex}
  #wpLogo span{display:inline-block;transform:skewX(-14deg);white-space:nowrap;
    font:800 min(19vw,230px)/1 "Segoe UI Black","Segoe UI",system-ui,sans-serif;letter-spacing:-.05em;color:#eef4ff;
    text-shadow:0 0 12px rgba(170,205,255,.85),0 0 36px rgba(110,160,255,.6),0 0 90px rgba(80,120,255,.35);
    -webkit-mask-image:radial-gradient(ellipse 46% 44% at 50% 50%,#000 58%,transparent 100%);
            mask-image:radial-gradient(ellipse 46% 44% at 50% 50%,#000 58%,transparent 100%)}

  body.calm .win,body.calm #start{animation:none!important}
  @media (prefers-reduced-motion:reduce){.win{animation:none!important}}
  `;
  document.head.appendChild(css);

  // The logo sits inside the wallpaper layer
  const wp = document.querySelector('#wallpaper');
  if (wp) {
    const logo = document.createElement('div');
    logo.id = 'wpLogo';
    logo.innerHTML = '<span>WinOS</span>';
    wp.appendChild(logo);

    // The default wallpaper is the one with no picture or preset class
    const syncDefault = () => {
      const isDefault = (wp.className === '' || wp.className === 'w1') && !wp.style.backgroundImage;
      wp.dataset.default = isDefault ? '1' : '0';
    };
    new MutationObserver(syncDefault).observe(wp, { attributes: true, attributeFilter: ['class', 'style'] });
    syncDefault();
  }
})();
