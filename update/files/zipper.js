// ============================================================
// Zip files and imports for File Explorer:
// - Click a zip to select it, then press "Extract all" to unpack it into a new folder
// - Double-tap a zip to open it as a folder (it is unpacked the first time)
// - "Import files" copies files from this PC into the open folder
// Zips are read in the browser, so no extra software is needed. Loaded last.
// ============================================================
(() => {
  const css = document.createElement('style');
  css.textContent = `
    [data-a="extract"][hidden],[data-a="import"][hidden],[data-a="choose"][hidden]{display:none!important}
    .row.sel{background:var(--accent-soft,rgba(0,120,212,.25))}`;
  document.head.appendChild(css);

  const MIME = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
    mp4: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', mov: 'video/quicktime',
    mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', pdf: 'application/pdf', zip: 'application/zip'
  };
  const TEXT = /\.(txt|md|json|csv|html?|css|js|xml|log|ini)$/i;

  // Decompresses deflate data (the usual zip compression) using the browser's built-in support
  async function inflate(data) {
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // Reads the file list of a zip and returns each file's name and bytes
  async function readZip(buf) {
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 22 - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('This is not a valid zip file.');
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const td = new TextDecoder();
    const entries = [];
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('The zip file is damaged.');
      const nameLen = dv.getUint16(p + 28, true);
      entries.push({
        method: dv.getUint16(p + 10, true),
        csize: dv.getUint32(p + 20, true),
        name: td.decode(u8.subarray(p + 46, p + 46 + nameLen)),
        lho: dv.getUint32(p + 42, true)
      });
      p += 46 + nameLen + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    }
    const out = [];
    for (const e of entries) {
      const name = e.name.replace(/\\/g, '/');
      if (name.endsWith('/')) continue;                       // folder entry
      if (dv.getUint32(e.lho, true) !== 0x04034b50) throw new Error('The zip file is damaged.');
      const start = e.lho + 30 + dv.getUint16(e.lho + 26, true) + dv.getUint16(e.lho + 28, true);
      const data = u8.subarray(start, start + e.csize);
      let bytes;
      if (e.method === 0) bytes = data;
      else if (e.method === 8) bytes = await inflate(data);
      else throw new Error(`"${name}" uses a compression type WinOS cannot read yet.`);
      out.push({ name, bytes });
    }
    return out;
  }

  // Saves one file. Text is stored as text; pictures, video and other files are stored as data.
  async function putFile(p, bytes) {
    const name = p[p.length - 1];
    if (TEXT.test(name)) return K.fs.write(p, new TextDecoder().decode(bytes));
    const mime = MIME[name.split('.').pop().toLowerCase()] || 'application/octet-stream';
    const url = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.readAsDataURL(new Blob([bytes], { type: mime }));
    });
    return K.fs.writeBig(p, url, mime);
  }

  // Makes each folder along the way, so a file can be placed inside
  function ensureDirs(base, segs) {
    let cur = [...base];
    for (const s of segs) {
      cur = [...cur, s];
      if (!K.fs.get(cur)) K.fs.mkdir(cur);
    }
  }

  // Unpacks a zip into a new folder beside it
  async function extract(parent, zipName) {
    try {
      const zipNode = K.fs.get([...parent, zipName]);
      if (!zipNode || zipNode.type !== 'file') return { ok: false, error: 'That zip file no longer exists.' };
      const folder = K.fs.unique(K.fs.get(parent), zipName.replace(/\.zip$/i, ''));
      const target = [...parent, folder];
      K.fs.mkdir(target);
      const bytes = await (await fetch(await K.fs.read(zipNode))).arrayBuffer();
      const entries = await readZip(bytes);
      let files = 0, failed = 0;
      for (const f of entries) {
        const parts = f.name.split('/').filter(s => s && s !== '.');
        if (!parts.length || parts.includes('..')) { failed++; continue; }
        ensureDirs(target, parts.slice(0, -1));
        const r = await putFile([...target, ...parts], f.bytes);
        if (r && r.ok) files++; else failed++;
      }
      return { ok: true, folder, files, failed };
    } catch (e) {
      return { ok: false, error: e.message || 'Could not extract the zip file.' };
    }
  }

  // Double-tapping a zip opens it as a folder. It is unpacked the first time only.
  async function openZip(parent, zipName) {
    const base = zipName.replace(/\.zip$/i, '');
    const existing = K.fs.get([...parent, base]);
    if (existing && existing.type === 'dir') return { ok: true, folder: base };
    return extract(parent, zipName);
  }

  // Copies files from this PC into a folder
  async function importFiles(parent, files) {
    let n = 0;
    for (const f of files) {
      const name = K.fs.unique(K.fs.get(parent), f.name);
      const bytes = new Uint8Array(await f.arrayBuffer());
      const r = await putFile([...parent, name], bytes);
      if (r && r.ok) n++;
      else toast(r && r.error ? r.error : `Could not add ${f.name}`);
    }
    return n;
  }

  window.zipOps = { extract, openZip, importFiles };
})();
