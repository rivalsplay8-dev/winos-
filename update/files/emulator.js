// ============================================================
// WinOS PC Emulator: runs an x86 PC inside WinOS with the v86 engine
// (open source, MIT licence). Setup steps: emulator/README.txt
// ============================================================
const EMU = {
  lib: 'emulator/libv86.js',
  wasm: 'emulator/v86.wasm',
  bios: 'emulator/bios/seabios.bin',
  vgaBios: 'emulator/bios/vgabios.bin'
};
const EMU_CDN = 'https://cdn.jsdelivr.net/npm/v86@latest/build/libv86.js';
const EMU_RAM = [64, 128, 256, 512];
const EMU_WATCHDOG_MS = 90000;
const EMU_MAX_IMAGE = 1.5 * 1024 * 1024 * 1024;

// ---------- storage: IndexedDB, so large images and states survive restarts ----------
let emuDbPromise = null;
function emuDbName() {
  try {
    const id = localStorage.getItem('winos-active-profile');
    return id && id !== 'default' ? 'winos-emulator-' + id : 'winos-emulator';
  } catch { return 'winos-emulator'; }
}
function emuDb() {
  if (!emuDbPromise) {
    emuDbPromise = new Promise((res, rej) => {
      // Each profile has its own emulator disk images
      const r = indexedDB.open(emuDbName(), 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('images');
        r.result.createObjectStore('states');
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => { emuDbPromise = null; rej(r.error || new Error('Browser storage is unavailable')); };
    });
  }
  return emuDbPromise;
}
async function emuTx(store, mode, fn) {
  const db = await emuDb();
  return new Promise((res, rej) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    let out;
    if (req) req.onsuccess = () => { out = req.result; };
    tx.oncomplete = () => res(out);
    tx.onerror = () => rej(tx.error || new Error('Storage error'));
    tx.onabort = () => rej(tx.error || new Error('Storage write was aborted (the browser may be out of space)'));
  });
}
const emuPut = (store, key, value) => emuTx(store, 'readwrite', os => os.put(value, key));
const emuGet = (store, key) => emuTx(store, 'readonly', os => os.get(key));
const emuKeys = store => emuTx(store, 'readonly', os => os.getAllKeys());

// ---------- engine loading ----------
function emuScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => res();
    s.onerror = () => rej(new Error('Could not load ' + src));
    document.head.appendChild(s);
  });
}
async function emuEngine(log) {
  if ((typeof window.V86Starter === 'function' || typeof window.V86 === 'function')) return;
  // Errors thrown while the engine script runs do not fail the load event,
  // so listen for them and report the real cause.
  let runError = null;
  const onErr = e => { if (!runError) runError = e.message || String(e.error || 'unknown error'); };
  addEventListener('error', onErr);
  try {
    try {
      await emuScript(EMU.lib);
    } catch {
      log('Local engine not found, trying the internet copy...', 'warn');
      await emuScript(EMU_CDN);
    }
  } finally {
    removeEventListener('error', onErr);
  }
  if (typeof window.V86Starter !== 'function' && typeof window.V86 !== 'function') {
    const found = Object.getOwnPropertyNames(window).filter(k => /v86|starter/i.test(k));
    throw new Error('The v86 engine loaded but did not start' +
      (runError ? ': ' + runError : '.') +
      ' Engine names found on the page: ' + (found.join(', ') || 'none') + '.');
  }
}
async function emuExists(url) {
  try {
    const r = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    return r.ok;
  } catch {
    return false;
  }
}

// ---------- the app ----------
function renderEmulator(body, api) {
  api.setTitle('PC Emulator');
  body.innerHTML = `
    <div class="toolbar">
      <select class="emu-src" title="Disk image" style="min-width:200px"></select>
      <button class="pri" data-a="boot">Boot</button>
      <button data-a="pause">Pause</button>
      <button data-a="reset">Reset</button>
      <button data-a="cad">Ctrl+Alt+Del</button>
      <button data-a="save">Save state</button>
      <button data-a="restore">Restore</button>
      <button data-a="fs">Fullscreen</button>
      <button data-a="stop">Stop</button>
      <label class="muted">RAM
        <select class="emu-ram">${EMU_RAM.map(m => `<option value="${m}" ${m === 128 ? 'selected' : ''}>${m} MB</option>`).join('')}</select>
      </label>
    </div>
    <div class="toolbar">
      <input type="file" class="emu-file" accept=".img,.ima,.vfd,.raw,.vhd,.bin,.iso">
      <span class="muted emu-status">Stopped</span>
    </div>
    <div class="emu-wrap">
      <div class="emu-screen" tabindex="0">
        <div class="emu-text"></div>
        <canvas class="emu-canvas" style="display:none"></canvas>
      </div>
    </div>
    <div class="status emu-log"></div>`;

  const q = s => body.querySelector(s);
  const srcSel = q('.emu-src'), statusEl = q('.emu-status'), logEl = q('.emu-log');
  const ramSel = q('.emu-ram'), fileIn = q('.emu-file'), screen = q('.emu-screen');

  let emu = null;          // the running V86 instance, or null
  let booting = false;     // guards against double clicks on Boot
  let running = false;     // CPU running (not paused)
  let imageName = null;    // image the current machine was started from
  let watchdog = null;

  const setStatus = t => { statusEl.textContent = t; };
  const log = (msg, level = 'info') => {
    const line = document.createElement('div');
    line.className = 'lv-' + level;
    line.textContent = `${new Date().toLocaleTimeString()}  ${msg}`;
    logEl.appendChild(line);
    while (logEl.children.length > 80) logEl.removeChild(logEl.firstChild);
    logEl.scrollTop = logEl.scrollHeight;
    K.log(level === 'error' ? 'error' : 'info', 'emulator', msg);
  };

  async function refreshImages(select) {
    let keys = [];
    try { keys = await emuKeys('images'); } catch (e) { log('Could not read saved images: ' + e.message, 'error'); }
    srcSel.innerHTML = keys.length
      ? keys.map(k => `<option value="${escA(k)}">${escA(k)}</option>`).join('')
      : '<option value="">No disk images yet. Add one with the file box.</option>';
    if (select) srcSel.value = select;
  }

  function teardown() {
    clearTimeout(watchdog);
    watchdog = null;
    if (emu) { try { emu.destroy(); } catch {} }
    emu = null;
    running = false;
    imageName = null;
  }

  async function boot() {
    if (booting) return;
    if (emu) return log('The machine is already running. Stop it first to boot another image.', 'warn');
    const name = srcSel.value;
    if (!name) return log('Choose a disk image first.', 'warn');
    booting = true;
    try {
      setStatus('Checking files...');
      const missing = [];
      for (const u of [EMU.bios, EMU.vgaBios]) if (!(await emuExists(u))) missing.push(u);
      if (missing.length) throw new Error(`Missing: ${missing.join(', ')}. See emulator/README.txt.`);

      const rec = await emuGet('images', name);
      if (!rec || !rec.buffer) throw new Error(`The image "${name}" was not found in storage.`);

      setStatus('Loading engine...');
      await emuEngine(log);
      const hasWasm = await emuExists(EMU.wasm);
      const isCd = /\.iso$/i.test(name);
      // Floppy images: .ima / .vfd / .flp, or a .img of exactly 1.44 MB (such as winkernel.img)
      const isFloppy = /\.(ima|vfd|flp)$/i.test(name) ||
        (/\.img$/i.test(name) && rec.buffer.byteLength === 1474560);

      const cfg = {
        memory_size: (+ramSel.value) * 1024 * 1024,
        vga_memory_size: 8 * 1024 * 1024,
        screen_container: screen,
        bios: { url: EMU.bios },
        vga_bios: { url: EMU.vgaBios },
        autostart: true
      };
      if (hasWasm) cfg.wasm_path = EMU.wasm;
      // copy the buffer so the stored image stays intact for the next boot
      if (isFloppy) {
        cfg.fda = { buffer: rec.buffer.slice(0) };
        cfg.boot_order = 0x123;     // floppy first, then hard disk, then CD
      } else if (isCd) cfg.cdrom = { buffer: rec.buffer.slice(0) };
      else cfg.hda = { buffer: rec.buffer.slice(0) };

      // newer v86 builds export the class as V86; older ones as V86Starter
      const Engine = window.V86Starter || window.V86;
      emu = new Engine(cfg);
      imageName = name;
      running = true;
      emu.add_listener('emulator-started', () => setStatus(`Running: ${name}`));
      emu.add_listener('emulator-stopped', () => { if (emu) setStatus('Paused'); });
      clearTimeout(watchdog);
      watchdog = setTimeout(() => log('No display after 90 seconds. The image may not be bootable, or it needs more RAM.', 'warn'), EMU_WATCHDOG_MS);
      setStatus(`Starting ${name}...`);
      log(`Started ${name} (${isFloppy ? 'floppy' : isCd ? 'CD' : 'hard disk'}) with ${ramSel.value} MB RAM. Click the screen to type into it.`);
    } catch (err) {
      teardown();
      setStatus('Stopped');
      log(err.message || String(err), 'error');
    } finally {
      booting = false;
    }
  }

  function togglePause() {
    if (!emu) return log('The machine is not running.', 'warn');
    try {
      if (running) { emu.stop(); running = false; setStatus('Paused'); log('Paused.'); }
      else { emu.run(); running = true; setStatus(`Running: ${imageName}`); log('Resumed.'); }
    } catch (e) { log('Pause failed: ' + e.message, 'error'); }
  }

  function sendCtrlAltDel() {
    if (!emu) return log('The machine is not running.', 'warn');
    // Ctrl down, Alt down, Del down/up (extended), Alt up, Ctrl up
    try { emu.keyboard_send_scancodes([0x1d, 0x38, 0xe0, 0x53, 0xe0, 0xd3, 0xb8, 0x9d]); }
    catch (e) { log('Could not send keys: ' + e.message, 'error'); }
  }

  function saveState() {
    if (!emu || !imageName) return log('Boot the machine first, then save its state.', 'warn');
    setStatus('Saving state...');
    emu.save_state(async (err, state) => {
      if (err) { setStatus(`Running: ${imageName}`); return log('Save failed: ' + err, 'error'); }
      try {
        await emuPut('states', imageName, state);
        log(`Saved state for ${imageName} (${Math.round(state.byteLength / 1048576)} MB).`);
      } catch (e) {
        log('Could not store the state (browser storage may be full): ' + e.message, 'error');
      } finally {
        setStatus(running ? `Running: ${imageName}` : 'Paused');
      }
    });
  }

  async function restoreState() {
    if (!emu || !imageName) return log('Boot the machine first, then restore a state.', 'warn');
    try {
      const st = await emuGet('states', imageName);
      if (!st) return log('No saved state for this image yet.', 'warn');
      emu.restore_state(st);
      log('State restored.');
    } catch (e) {
      log('Restore failed: ' + e.message, 'error');
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    if (!screen.requestFullscreen) return log('Fullscreen is not available here.', 'warn');
    screen.requestFullscreen().catch(e => log('Fullscreen failed: ' + e.message, 'error'));
  }

  // Add a new image to storage
  fileIn.onchange = async () => {
    const f = fileIn.files && fileIn.files[0];
    fileIn.value = '';
    if (!f) return;
    if (f.size > EMU_MAX_IMAGE) {
      return log(`That file is ${(f.size / 1073741824).toFixed(1)} GB. The limit is 1.5 GB.`, 'error');
    }
    setStatus('Reading image...');
    try {
      const buffer = await f.arrayBuffer();
      await emuPut('images', f.name, { name: f.name, size: f.size, buffer });
      log(`Saved disk image ${f.name} (${Math.round(f.size / 1048576)} MB).`);
      await refreshImages(f.name);
    } catch (e) {
      log('Could not save the image: ' + e.message, 'error');
    } finally {
      setStatus(emu ? (running ? `Running: ${imageName}` : 'Paused') : 'Stopped');
    }
  };

  body.onclick = e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'boot') boot();
    if (a === 'pause') togglePause();
    if (a === 'reset') { if (emu) { try { emu.restart(); log('Machine reset.'); } catch (err) { log('Reset failed: ' + err.message, 'error'); } } else log('The machine is not running.', 'warn'); }
    if (a === 'cad') sendCtrlAltDel();
    if (a === 'save') saveState();
    if (a === 'restore') restoreState();
    if (a === 'fs') toggleFullscreen();
    if (a === 'stop') { teardown(); setStatus('Stopped'); log('Machine stopped.'); }
  };
  screen.addEventListener('click', () => screen.focus());

  refreshImages();
  setStatus('Stopped');
  log('PC Emulator ready. Add or choose a disk image, then press Boot.');

  // Closing the window always shuts the machine down, so nothing keeps running in the background
  api.onClose(teardown);
}
