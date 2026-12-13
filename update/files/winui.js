// ============================================================
// WinOS design system: Windows 11 refined.
// One set of colours, corner sizes, shadows and spacing for the whole shell:
// windows and title bars, taskbar, Start menu, buttons, inputs, menus, notifications,
// Settings rows and the sign-in screens. Loaded last so it overrides the earlier styling.
// Individual apps keep their own inner layout.
// ============================================================
(() => {
  const css = `
  :root{
    --accent:#0078d4;
    --radius:8px;
    --radius-sm:4px;
    --panel:rgba(32,32,32,.84);
    --win:#202020;
    --win-fg:#ffffff;
    --fg:#ffffff;
    --border:rgba(255,255,255,.09);
    --hover:rgba(255,255,255,.07);
    --muted:#b8b8b8;
    --shadow:0 8px 32px rgba(0,0,0,.42)
  }
  body.light{
    --panel:rgba(243,243,243,.86);
    --win:#f3f3f3;
    --win-fg:#1a1a1a;
    --fg:#1a1a1a;
    --border:rgba(0,0,0,.09);
    --hover:rgba(0,0,0,.05);
    --muted:#5c5c5c;
    --shadow:0 8px 32px rgba(0,0,0,.14)
  }
  body{font-family:"Segoe UI Variable","Segoe UI",system-ui,sans-serif;font-size:13px;-webkit-font-smoothing:antialiased}

  /* Windows: one title bar style, soft corners, consistent shadow */
  .win{border-radius:var(--radius);border:1px solid var(--border);box-shadow:var(--shadow);background:var(--win);overflow:hidden}
  .win .tb{height:40px;flex-basis:40px;background:transparent;padding-left:14px}
  .win .ttl{font-size:12px;font-weight:600;color:var(--muted)}
  .win .ctl button{width:46px;height:40px;border-radius:0}
  .win .ctl .x:hover{background:#c42b1c;color:#fff}

  /* Taskbar: Mica-style panel, rounded buttons */
  #taskbar{height:48px;background:var(--panel);backdrop-filter:blur(30px) saturate(150%);border-top:1px solid var(--border)}
  #taskbar .tbtn{border-radius:var(--radius-sm)}
  #taskbar .tbtn:hover{background:var(--hover)}
  #tbSearch{background:var(--hover);border:1px solid transparent;border-radius:var(--radius-sm);color:var(--fg)}
  #tbSearch:focus{border-color:var(--accent);outline:none}

  /* Start menu */
  #start{background:var(--panel);border:1px solid var(--border);border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,.42);backdrop-filter:blur(40px) saturate(170%)}
  #startSearch{background:var(--hover);border:1px solid transparent;border-radius:var(--radius-sm);color:var(--fg)}
  #startSearch:focus{border-color:var(--accent);outline:none}
  #start h4{color:var(--muted);font-weight:600;font-size:12px}
  .tile{border-radius:var(--radius)}
  .tile:hover{background:var(--hover)}

  /* Buttons and inputs */
  button{background:var(--hover);color:var(--fg);border:1px solid var(--border);border-radius:var(--radius-sm)}
  button:hover{background:rgba(127,127,127,.2)}
  button.go{background:var(--accent);border-color:transparent;color:#fff}
  button.go:hover{filter:brightness(1.1)}
  input:not([type=checkbox]):not([type=range]),select,textarea{border-radius:var(--radius-sm)}
  input:focus,select:focus,textarea:focus{outline:2px solid var(--accent);outline-offset:-1px}

  /* Menus, notifications and dialogs */
  #ctx,.sysfly{background:var(--panel);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow)}
  #toast{background:var(--panel);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow)}
  #modal .card,#setup .card,#lock .card{border-radius:12px;background:var(--panel)}

  /* Settings rows */
  .opt{border-radius:var(--radius-sm);padding:8px 10px}
  .opt:hover{background:var(--hover)}
  h3{font-weight:600;font-size:14px}

  /* Desktop icon labels stay readable on any wallpaper */
  #desktop{color:var(--fg)}
  `;
  const style = document.createElement('style');
  style.id = 'winos-design-system';
  style.textContent = css;
  document.head.appendChild(style);
})();
