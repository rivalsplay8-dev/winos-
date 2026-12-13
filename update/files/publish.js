// Publishes a WinOS update: hashes the web files, signs the manifest, and writes it to update/.
// Usage:
//   npm run publish                 keep the version in package.json
//   npm run publish -- 1.0.2        set a new version first
//   npm run publish -- --push       also commit and push to git (WinOS picks it up within an hour)
//   npm run publish -- --key <file> sign with a key stored outside the project (recommended)
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.join(__dirname, '..');
const args = process.argv.slice(2);
const push = args.includes('--push');
const newVersion = args.find(a => /^\d+\.\d+\.\d+$/.test(a));

const pkgPath = path.join(root, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
// The version given on the command line is used for the update only. package.json keeps the
// version of the copy you run, so publishing never makes your own WinOS look already updated.
const version = newVersion || pkg.version;

// Use --key <file> to sign with a key stored outside the project (recommended).
// Without it, the key is read from keys/update-private.pem.
const keyIdx = args.indexOf('--key');
const privFile = keyIdx >= 0 && args[keyIdx + 1] ? path.resolve(args[keyIdx + 1]) : path.join(root, 'keys', 'update-private.pem');
if (!fs.existsSync(privFile)) { console.error('No signing key found. Run: npm run keygen'); process.exit(1); }
if (!pkg.winos || !pkg.winos.updateUrl || /YOUR-/.test(pkg.winos.updateUrl)) {
  console.error('Set winos.updateUrl in package.json to your GitHub raw address first.'); process.exit(1);
}

// Only web files are published. Engine files, binaries and the app's own scripts are left out.
const WEB = /\.(html|js|css|svg|png|json|txt|ico)$/i;
// api.txt and publish.js are never published: api.txt holds secret keys, and publish.js is a script.
const SKIP = new Set(['main.js', 'preload.js', 'package.json', 'package-lock.json', 'updater.js', 'api.txt', 'publish.js']);
// Stops the publish if any file contains an API key, so keys can never go public with an update
const SECRET = /gsk_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,}|sk-proj-[A-Za-z0-9_-]{20,}/;
function collect() {
  const out = [];
  for (const f of fs.readdirSync(root)) {
    if (f.startsWith('.') || SKIP.has(f)) continue;
    if (fs.statSync(path.join(root, f)).isFile() && WEB.test(f)) out.push(f);
  }
  for (const dir of ['ai', 'games']) {
    const d = path.join(root, dir);
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d)) {
      if (fs.statSync(path.join(d, f)).isFile() && WEB.test(f)) out.push(`${dir}/${f}`);
    }
  }
  return out.sort();
}

const outDir = path.join(root, 'update');
fs.rmSync(outDir, { recursive: true, force: true });
const files = collect().map(rel => {
  const data = fs.readFileSync(path.join(root, rel));
  if (SECRET.test(data.toString('utf8'))) {
    console.error(`Stopped: ${rel} contains an API key. Remove the key from that file, then publish again.`);
    process.exit(1);
  }
  const dest = path.join(outDir, 'files', rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, data);
  return { path: rel, sha256: crypto.createHash('sha256').update(data).digest('hex'), size: data.length };
});

const manifest = Buffer.from(JSON.stringify({ version, published: new Date().toISOString(), files }, null, 2));
fs.writeFileSync(path.join(outDir, 'manifest.json'), manifest);
const key = crypto.createPrivateKey(fs.readFileSync(privFile));
fs.writeFileSync(path.join(outDir, 'manifest.sig'), crypto.sign(null, manifest, key).toString('base64'));
console.log(`Built WinOS ${version} with ${files.length} files in update/.`);

if (push) {
  const run = c => execSync(c, { cwd: root, stdio: 'inherit' });
  try {
    run('git add -A');
    run(`git commit -m "WinOS ${version}"`);
    run('git push');
    console.log(`Pushed WinOS ${version}. Running copies update within an hour (or on their next start).`);
  } catch (e) {
    console.error('The git step failed. Check that this folder is a git repo connected to GitHub, then run publish again with --push.');
    process.exit(1);
  }
} else {
  console.log('Next: commit and push the update/ folder to GitHub, or run npm run publish -- --push.');
}
