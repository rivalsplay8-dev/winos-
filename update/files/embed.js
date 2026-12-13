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
        if (!(await askPassword(`Enter your password to run ${name} inside WinOS.`, 'Run program'))) return;
        st.textContent = 'Starting...';
        const r = await window.winos.embedStart(file);
        if (!r.ok) { st.textContent = 'Could not start'; return toast(r.reason); }
        running = true;
        st.textContent = `Running ${name} inside WinOS`;
        place();
      };

      body.querySelector('[data-pick]').onclick = async () => {
        if (!inApp()) return toast('Run inside WinOS works in the desktop app on Windows.');
        const file = await window.winos.embedPick();
        if (file) startFile(file);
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
