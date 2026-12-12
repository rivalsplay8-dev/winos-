// ============================================================
// WinOS media and capture: Camera, Gallery, Media Player, Weather,
// screenshots (F5), screen recording (F6) and the night light.
// ============================================================
const MEDIA_IMG = /\.(png|jpe?g|gif|bmp|webp)$/i;
const MEDIA_VID = /\.(mp4|webm|mov|ogv|mkv)$/i;
const MEDIA_AUD = /\.(mp3|wav|ogg|m4a|flac|aac)$/i;

function blobToDataUrl(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error || new Error('Could not read the file'));
    r.readAsDataURL(blob);
  });
}
async function dataUrlToObjectUrl(dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  return URL.createObjectURL(blob);
}
async function nodeObjectUrl(node) {
  const d = await K.fs.read(node);
  if (!d) throw new Error('This file is empty or missing.');
  return dataUrlToObjectUrl(d);
}
// Save a captured or imported file into a WinOS folder
async function saveMedia(folder, name, dataUrl, mime) {
  const dir = K.fs.get(folder);
  if (!dir) throw new Error(`The ${folder.join('\\')} folder is missing.`);
  const finalName = K.fs.unique(dir, name);
  const r = await K.fs.writeBig([...folder, finalName], dataUrl, mime);
  if (!r.ok) throw new Error(r.error);
  return finalName;
}
const stamp = () => new Date().toLocaleString('sv').replace(/[: ]/g, '-');

// ---------- screenshot (F5 or F+5) and screen recording (F6 or F+6) ----------
// Captures only the WinOS window, never the whole screen. Needs the desktop app (npm start).
async function winosStream() {
  const id = window.winos && window.winos.captureSource ? await window.winos.captureSource() : null;
  if (!id) throw new Error('Capture only works in the WinOS desktop app (npm start).');
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: id, maxFrameRate: 30 } }
  });
}

async function captureFrame() {
  const stream = await winosStream();
  try {
    const v = document.createElement('video');
    v.muted = true;
    v.srcObject = stream;
    await v.play();
    await new Promise(r => setTimeout(r, 200));   // let a real frame arrive
    if (!v.videoWidth) throw new Error('No picture was captured.');
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    return c.toDataURL('image/png');
  } finally {
    stream.getTracks().forEach(t => t.stop());
  }
}
async function takeScreenshot() {
  try {
    const url = await captureFrame();
    const name = await saveMedia(['Pictures'], `Screenshot ${stamp()}.png`, url, 'image/png');
    toast(`Screenshot saved to Pictures (${name})`);
  } catch (e) {
    toast('Screenshot failed: ' + (e.message || e.name));
  }
}

let recorder = null, recChunks = [], recStream = null;
function setRecIndicator(on) { $('#recDot').classList.toggle('hidden', !on); }
async function toggleRecording() {
  if (recorder) { recorder.stop(); return; }
  if (!window.MediaRecorder) return toast('Screen recording is not supported here.');
  try {
    recStream = await winosStream();
    recChunks = [];
    recorder = new MediaRecorder(recStream, { mimeType: MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : undefined });
    recorder.ondataavailable = e => { if (e.data && e.data.size) recChunks.push(e.data); };
    recorder.onstop = async () => {
      if (recStream) recStream.getTracks().forEach(t => t.stop());
      const blob = new Blob(recChunks, { type: 'video/webm' });
      recChunks = []; recorder = null; recStream = null;
      setRecIndicator(false);
      if (!blob.size) return toast('The recording was empty and was not saved.');
      try {
        const name = await saveMedia(['Videos'], `Screen recording ${stamp()}.webm`, await blobToDataUrl(blob), 'video/webm');
        toast(`Recording saved to Videos (${name})`);
      } catch (e) { toast('Could not save the recording: ' + e.message); }
    };
    recStream.getVideoTracks()[0].addEventListener('ended', () => { if (recorder && recorder.state !== 'inactive') recorder.stop(); });
    recorder.start(1000);
    setRecIndicator(true);
    toast('Recording the screen. Press F6 to stop.');
  } catch (e) {
    recorder = null;
    if (recStream) recStream.getTracks().forEach(t => t.stop());
    recStream = null;
    toast('Screen recording did not start: ' + (e.message || e.name));
  }
}

// ---------- Camera ----------
function renderCamera(body, api) {
  api.setTitle('Camera');
  body.innerHTML = `<div class="cam">
      <div class="cam-view"><video autoplay muted playsinline></video><div class="cam-msg muted">Starting camera...</div></div>
      <div class="toolbar"><button class="pri" data-a="photo">Take photo</button><button data-a="rec">Record video</button><span class="muted cam-st"></span></div>
    </div>`;
  const video = $a('video', body), msg = $a('.cam-msg', body), st = $a('.cam-st', body);
  let stream = null, rec = null, chunks = [], timer = null, t0 = 0;

  const say = t => { msg.textContent = t; msg.style.display = t ? '' : 'none'; };
  const explain = e => {
    const n = e && e.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'Camera access was blocked. Allow the camera for WinOS in your system privacy settings.';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No camera was found on this computer.';
    if (n === 'NotReadableError') return 'The camera is being used by another app.';
    return 'Camera error: ' + ((e && e.message) || n || 'unknown');
  };
  async function open() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return say('This app cannot access a camera here.');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
    } catch (e) {
      if (e && e.name === 'NotFoundError') {
        // No microphone found: fall back to video only
        try { stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); }
        catch (e2) { return say(explain(e2)); }
      } else {
        return say(explain(e));
      }
    }
    video.srcObject = stream;
    say('');
  }
  function photo() {
    if (!stream || !video.videoWidth) return toast('The camera is not ready yet.');
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0);
    saveMedia(['Pictures'], `Photo ${stamp()}.jpg`, c.toDataURL('image/jpeg', 0.92), 'image/jpeg')
      .then(n => toast(`Photo saved to Pictures (${n})`))
      .catch(e => toast('Could not save the photo: ' + e.message));
  }
  function toggleRec() {
    if (rec) { rec.stop(); return; }
    if (!stream) return toast('The camera is not ready yet.');
    if (!window.MediaRecorder) return toast('Video recording is not supported here.');
    chunks = [];
    try {
      rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : undefined });
    } catch (e) { rec = null; return toast('Could not start recording: ' + e.message); }
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      chunks = []; rec = null;
      clearInterval(timer);
      st.textContent = '';
      const b = $a('[data-a=rec]', body);
      if (b) b.textContent = 'Record video';
      if (!blob.size) return toast('The recording was empty.');
      try {
        const n = await saveMedia(['Videos'], `Video ${stamp()}.webm`, await blobToDataUrl(blob), 'video/webm');
        toast(`Video saved to Videos (${n})`);
      } catch (e) { toast('Could not save the video: ' + e.message); }
    };
    rec.start(1000);
    t0 = Date.now();
    $a('[data-a=rec]', body).textContent = 'Stop recording';
    timer = setInterval(() => { st.textContent = 'Recording ' + Math.floor((Date.now() - t0) / 1000) + 's'; }, 500);
  }

  body.onclick = e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'photo') photo();
    if (a === 'rec') toggleRec();
  };
  api.onClose(() => {
    clearInterval(timer);
    if (rec) rec.stop();
    setTimeout(() => { if (stream) stream.getTracks().forEach(t => t.stop()); }, 400);
  });
  open();
}

// ---------- Gallery ----------
function renderGallery(body, api) {
  api.setTitle('Gallery');
  const folders = ['Pictures', 'Videos', 'Downloads'];
  let folder = (api.data && api.data.folder) || 'Pictures';
  body.innerHTML = `<div class="toolbar">${folders.map(f => `<button data-f="${f}" class="${f === folder ? 'on' : ''}">${f}</button>`).join('')}<span class="muted gc"></span></div><div class="gallery"></div>`;
  const grid = $a('.gallery', body), count = $a('.gc', body);
  let urls = [];
  const revoke = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };

  function draw() {
    revoke();
    const dir = K.fs.get([folder]);
    const names = dir ? Object.keys(dir.children)
      .filter(n => dir.children[n].type === 'file' && (MEDIA_IMG.test(n) || MEDIA_VID.test(n) || MEDIA_AUD.test(n)))
      .sort((a, b) => a.localeCompare(b)) : [];
    count.textContent = `${names.length} item(s)`;
    grid.innerHTML = names.length ? '' : '<div class="empty">Nothing here yet. Take photos with Camera, or press F5 for a screenshot.</div>';
    for (const n of names) {
      const node = dir.children[n];
      const tile = document.createElement('div');
      tile.className = 'gtile';
      tile.innerHTML = `<div class="gthumb">${ICON(MEDIA_AUD.test(n) ? 'media' : 'gallery', 32)}</div><div class="gcap">${escA(n)}</div>`;
      tile.ondblclick = () => MEDIA_IMG.test(n) ? openApp('paint', { file: [folder, n] }) : openApp('mediaplayer', { file: [folder, n] });
      grid.appendChild(tile);
      nodeObjectUrl(node).then(u => {
        urls.push(u);
        const th = tile.querySelector('.gthumb');
        if (MEDIA_IMG.test(n)) th.innerHTML = `<img src="${u}" alt="">`;
        else if (MEDIA_VID.test(n)) th.innerHTML = `<video src="${u}" muted preload="metadata"></video>`;
      }).catch(() => {});
    }
  }
  body.onclick = e => {
    const f = e.target.closest('[data-f]')?.dataset.f;
    if (!f) return;
    folder = f;
    $aa('[data-f]', body).forEach(b => b.classList.toggle('on', b.dataset.f === f));
    draw();
  };
  api.refresh = draw;
  api.onClose(revoke);
  draw();
}

// ---------- Media Player (audio and video) ----------
function renderMediaPlayer(body, api) {
  api.setTitle('Media Player');
  body.innerHTML = `<div class="mp">
      <div class="mp-stage"><div class="muted">Open a file, or pick one from your library.</div></div>
      <div class="toolbar"><button class="pri" data-a="open">Open file</button><input type="file" class="mp-file" accept="audio/*,video/*" hidden><span class="muted mp-name"></span></div>
      <div class="mp-lib"></div></div>`;
  const stage = $a('.mp-stage', body), nameEl = $a('.mp-name', body), lib = $a('.mp-lib', body), fileIn = $a('.mp-file', body);
  let current = null;

  function play(url, name, isVideo) {
    if (current) URL.revokeObjectURL(current);
    current = url;
    stage.innerHTML = '';
    const el = document.createElement(isVideo ? 'video' : 'audio');
    el.controls = true;
    el.autoplay = true;
    el.src = url;
    el.onerror = () => toast(`This file cannot be played here: ${name}`);
    stage.appendChild(el);
    nameEl.textContent = name;
  }
  function drawLib() {
    const items = [];
    for (const f of ['Music', 'Videos', 'Downloads']) {
      const d = K.fs.get([f]);
      if (!d) continue;
      for (const n of Object.keys(d.children)) {
        if (d.children[n].type === 'file' && (MEDIA_VID.test(n) || MEDIA_AUD.test(n))) items.push([f, n]);
      }
    }
    lib.innerHTML = items.length
      ? items.map(([f, n]) => `<div class="row mp-item" data-f="${f}" data-n="${escA(n)}"><span class="ric">${ICON('media', 16)}</span><span class="nm">${escA(n)}</span><span class="ty">${f}</span></div>`).join('')
      : '<div class="empty">No media in Music, Videos or Downloads yet.</div>';
  }
  async function playStored(folderName, name) {
    try {
      const u = await nodeObjectUrl(K.fs.get([folderName, name]));
      play(u, name, MEDIA_VID.test(name));
    } catch (e) { toast('Could not open ' + name + ': ' + e.message); }
  }

  fileIn.onchange = () => {
    const f = fileIn.files && fileIn.files[0];
    fileIn.value = '';
    if (!f) return;
    play(URL.createObjectURL(f), f.name, f.type.startsWith('video') || MEDIA_VID.test(f.name));
  };
  body.onclick = e => {
    if (e.target.closest('[data-a=open]')) fileIn.click();
    const it = e.target.closest('.mp-item');
    if (it) playStored(it.dataset.f, it.dataset.n);
  };
  api.refresh = drawLib;
  api.onClose(() => { if (current) URL.revokeObjectURL(current); stage.innerHTML = ''; });
  drawLib();
  if (api.data && api.data.file) playStored(api.data.file[0], api.data.file[api.data.file.length - 1]);
}

// ---------- Weather (Open-Meteo, no API key) ----------
const WX_CODES = { 0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers',
  82: 'Heavy showers', 85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm',
  96: 'Thunderstorm with hail', 99: 'Thunderstorm with heavy hail' };
const wxLabel = c => WX_CODES[c] || 'Unknown';

function renderWeather(body, api) {
  api.setTitle('Weather');
  body.innerHTML = `<div class="wx">
      <div class="toolbar"><input class="wx-q" placeholder="Search a city, e.g. London" style="flex:1;min-width:180px">
        <button class="pri" data-a="find">Search</button><button data-a="here">Use my location</button></div>
      <div class="wx-pick"></div>
      <div class="wx-out"></div></div>`;
  const q = $a('.wx-q', body), pick = $a('.wx-pick', body), out = $a('.wx-out', body);

  async function forecast(loc) {
    out.innerHTML = '<div class="muted">Loading forecast...</div>';
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
      `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`;
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error('service returned ' + r.status);
      const d = await r.json();
      const c = d.current, dy = d.daily;
      out.innerHTML = `<div class="wx-now">
          <div>${ICON('weather', 48)}</div>
          <div><div class="wx-temp">${Math.round(c.temperature_2m)}°C</div><div>${escA(wxLabel(c.weather_code))}</div>
          <div class="muted">${escA(loc.name)} · humidity ${c.relative_humidity_2m}% · wind ${Math.round(c.wind_speed_10m)} km/h</div></div></div>
        <div class="wx-days">${dy.time.map((t, i) => `<div class="wx-day">
            <div>${new Date(t + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })}</div>
            <div>${ICON('weather', 20)}</div>
            <div>${Math.round(dy.temperature_2m_max[i])}° / ${Math.round(dy.temperature_2m_min[i])}°</div>
            <div class="muted">${escA(wxLabel(dy.weather_code[i]))}</div>
            <div class="muted">rain ${dy.precipitation_probability_max[i] ?? 0}%</div></div>`).join('')}</div>
        <div class="muted" style="margin-top:10px">Data: Open-Meteo</div>`;
    } catch (e) {
      out.innerHTML = `<div class="err">Could not load the forecast. Check your internet connection. (${escA(e.message)})</div>`;
    }
  }
  async function find() {
    const term = q.value.trim();
    if (!term) return toast('Type a city name first.');
    pick.innerHTML = '<div class="muted">Searching...</div>';
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(term)}&count=5&language=en&format=json`);
      if (!r.ok) throw new Error('service returned ' + r.status);
      const res = (await r.json()).results || [];
      pick.innerHTML = res.length
        ? res.map((p, i) => `<button data-i="${i}">${escA(p.name)}${p.admin1 ? ', ' + escA(p.admin1) : ''}, ${escA(p.country || '')}</button>`).join('')
        : '<div class="muted">No city found with that name.</div>';
      pick.onclick = e => {
        const i = e.target.closest('[data-i]')?.dataset.i;
        if (i === undefined) return;
        const p = res[+i];
        const loc = { name: p.name, lat: p.latitude, lon: p.longitude };
        K.s.settings.weather = loc; K.save();
        pick.innerHTML = '';
        forecast(loc);
      };
    } catch (e) {
      pick.innerHTML = `<div class="err">Search failed. Check your internet connection. (${escA(e.message)})</div>`;
    }
  }
  function here() {
    if (!navigator.geolocation) return toast('Location is not available on this computer.');
    navigator.geolocation.getCurrentPosition(p => {
      const loc = { name: 'My location', lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) };
      K.s.settings.weather = loc; K.save();
      forecast(loc);
    }, e => toast(e.code === 1 ? 'Location access was blocked.' : 'Could not get your location.'), { timeout: 15000 });
  }
  body.onclick = e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'find') find();
    if (a === 'here') here();
  };
  q.onkeydown = e => { if (e.key === 'Enter') find(); };

  const saved = K.s.settings.weather;
  if (saved && saved.lat !== undefined) forecast(saved);
  else out.innerHTML = '<div class="muted">Search for a city, or use your location, to see the forecast.</div>';
}

// ---------- Night light ----------
function nightLightOn(nl, now) {
  if (!nl || !nl.on) return false;
  const [fh, fm] = nl.from.split(':').map(Number);
  const [th, tm] = nl.to.split(':').map(Number);
  const cur = now.getHours() * 60 + now.getMinutes();
  const a = fh * 60 + fm, b = th * 60 + tm;
  // Handles schedules that cross midnight, such as 20:00 to 07:00
  return a <= b ? (cur >= a && cur < b) : (cur >= a || cur < b);
}
function updateNightLight() {
  const nl = K.s.settings.nightlight;
  const el = $('#nightlight');
  if (!el || !nl) return;
  el.classList.toggle('hidden', !nightLightOn(nl, new Date()));
  el.style.opacity = (nl.strength / 100 * 0.6).toFixed(2);
}

// ---------- F+5 and F+6: press F together with 5 or 6 ----------
// Works while WinOS has focus. Ignored while typing in a text box, and ignored on key repeat.
(() => {
  const held = new Set();
  let fired = false;
  const typing = t => !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  addEventListener('keydown', e => {
    if (!sessionActive || typing(e.target)) return;
    const k = e.key.toLowerCase();
    if (e.repeat) return;
    held.add(k);
    if (fired || !held.has('f')) return;
    if (held.has('5')) { fired = true; e.preventDefault(); toast('Taking screenshot...'); takeScreenshot(); }
    else if (held.has('6')) { fired = true; e.preventDefault(); toggleRecording(); }
  });
  addEventListener('keyup', e => {
    held.delete(e.key.toLowerCase());
    if (!held.has('f') || (!held.has('5') && !held.has('6'))) fired = false;
  });
  addEventListener('blur', () => { held.clear(); fired = false; });
})();
