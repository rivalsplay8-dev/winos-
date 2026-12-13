// ============================================================
// "Run inside WinOS": places a Windows program's window inside a WinOS window.
// Needs the desktop app and Windows. The program is started only after the password is confirmed.
// Loaded last.
// ============================================================
(() => {
  const inApp = () => !!(window.winos && window.winos.embedStart);

  APPS.embed = {
    name: 'Run inside WinOS',
    icon: 'screen',
    size: [860, 600],
    mem: 180,
    single: true,
    render(body, api) {
      body.innerHTML = `
        <div style="display:flex;gap:8px;align-items:center;padding:8px">
          <button data-pick>Choose program...</button>
          <button data-stop>Close program</button>
          <span class="muted" data-st style="margin-left:auto">${inApp() ? 'No program open' : 'Only works in the WinOS desktop app on Windows'}</span>
        </div>
        <div data-area style="flex:1;min-height:200px;background:#000;position:relative"></div>`;

      const area = body.querySelector('[data-area]');
      const st = body.querySelector('[data-st]');
      let running = false;

      const place = () => {
        const r = area.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;   // hidden or minimised: nothing to place
        window.winos.embedMove({ x: r.left, y: r.top, w: r.width, h: r.height });
      };

      const ro = new ResizeObserver(() => { if (running) place(); });
      ro.observe(area);

      window.winos.onEmbedEvent(m => {
        if (m.type === 'closed') { running = false; st.textContent = 'Program closed'; }
      });

      // Asks for the password, then starts the program inside this window
      const startFile = async file => {
        const name = file.split(/[\\/]/).pop();
        if (running) return toast('A program is already running here. Close it first.');
        if (!window.winos.embedStart || !window.winos.runExe) {
          st.textContent = 'Update needed';
          return toast('Copy the newest preload.js into your WinOS folder and restart WinOS.');
        }
        st.textContent = 'Waiting for your password...';
        let ok = false;
        try { ok = await askPassword(`Enter your password to run ${name} inside WinOS.`, 'Run program'); }
        catch (err) { st.textContent = 'Password box error: ' + (err && err.message ? err.message : err); return; }
        if (!ok) { st.textContent = 'Cancelled. No program open'; return; }
        st.textContent = 'Starting... (this can take up to 30 seconds)';
        try {
          const r = await window.winos.embedStart(file);
          if (!r.ok) { st.textContent = 'Could not start: ' + (r.reason || 'unknown error'); return toast(r.reason || 'Could not start the program.'); }
          running = true;
          st.textContent = `Running ${name} inside WinOS`;
          place();
        } catch (err) {
          st.textContent = 'Start error: ' + (err && err.message ? err.message : err);
        }
      };

      // Opens WinOS File Explorer so the user can pick a program. Programs are copied to the
      // private WinOS folder first (exe:run), then started inside this window.
      body.querySelector('[data-pick]').onclick = () => {
        if (!inApp() || !window.winos.runExe) return toast('Run inside WinOS works in the desktop app on Windows.');
        openApp('explorer', {
          pick: true,
          filter: /\.exe$/i,
          onPick: async p => {
            const name = p[p.length - 1];
            try {
              st.textContent = `Preparing ${name}...`;
              const dataUrl = await K.fs.read(K.fs.get(p));
              const r = await window.winos.runExe(name, dataUrl);
              if (!r.ok) { st.textContent = r.error === 'Cancelled' ? 'No program open' : 'Could not prepare: ' + r.error; return; }
              startFile(r.path);
            } catch (err) {
              st.textContent = 'Error: ' + (err && err.message ? err.message : err);
            }
          }
        });
      };

      // Opened by double-clicking a program in File Explorer
      if (api && api.data && api.data.exe) startFile(api.data.exe);

      body.querySelector('[data-stop]').onclick = async () => {
        if (!running) return;
        await window.winos.embedStop();
        running = false;
        st.textContent = 'Stopped';
      };

      // Stop the program when this WinOS window is closed
      const watch = setInterval(() => {
        if (!document.body.contains(body)) {
          clearInterval(watch);
          ro.disconnect();
          if (running) window.winos.embedStop();
        }
      }, 1000);
    }
  };
})();
