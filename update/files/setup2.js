// ============================================================
// WinOS first-run wizard: Welcome, Look, Account, Comfort, Finish.
// Replaces the single setup page. It creates the account with the same K.auth.create
// call as before, then applies the look and lock-screen choices. Loaded last.
// ============================================================
(() => {
  const setup = document.getElementById('setup');
  if (!setup) return;

  // Keep the old page in place (other code focuses its fields), but hide it
  const oldCard = setup.querySelector('.card');
  if (oldCard) oldCard.style.display = 'none';

  const css = document.createElement('style');
  css.textContent = `
    #wizard{width:min(520px,92vw);min-width:0!important;align-items:stretch!important;text-align:left}
    #wizard h2{margin:6px 0 4px;text-align:left;font-size:22px}
    #wizard .wiz-steps{display:flex;gap:8px;margin-bottom:4px}
    #wizard .wiz-steps span{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:12px;border:1px solid rgba(255,255,255,.25);opacity:.6}
    #wizard .wiz-steps span.on{background:var(--accent);border-color:var(--accent);opacity:1;color:#fff}
    #wizard .wiz-steps span.done{opacity:1;background:rgba(255,255,255,.12)}
    #wizard label{margin-top:8px;font-size:13px}
    #wizard label.check{display:flex;gap:8px;align-items:center}
    #wizard input,#wizard select{width:100%;box-sizing:border-box}
    #wizard label.check input{width:auto}
    #wizard .wiz-nav{display:flex;justify-content:space-between;align-items:center;margin-top:14px}
    #wizard .err{color:#f87171;min-height:18px}
    #wizard ul.wiz-sum{padding-left:18px;line-height:1.8}`;
  document.head.appendChild(css);

  const wiz = document.createElement('div');
  wiz.id = 'wizard';
  wiz.className = 'card';
  setup.appendChild(wiz);
  setup.onkeydown = null;

  const STEPS = ['Welcome', 'Look', 'Account', 'Comfort', 'Finish'];
  const LAST = STEPS.length - 1;
  const data = { theme: 'dark', calm: false, screensaver: '15', username: '', email: '', dob: '', password: '', password2: '' };
  let step = 0;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const timeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return 'Unknown'; } };
  const setErr = msg => { const e = wiz.querySelector('[data-err]'); if (e) e.textContent = msg; };

  // Save what is typed on the current page before moving on
  function collect() {
    const el = f => wiz.querySelector(`[data-f="${f}"]`);
    for (const k of ['theme', 'screensaver', 'username', 'email', 'dob']) {
      const e = el(k); if (e) data[k] = e.value.trim();
    }
    const c = el('calm'); if (c) data.calm = c.checked;
    const p = el('password'); if (p) data.password = p.value;
    const p2 = el('password2'); if (p2) data.password2 = p2.value;
  }

  function body() {
    switch (step) {
      case 0:
        return `<p>Welcome to WinOS. Setting up takes about a minute.</p>
          <p class="muted">Your data stays in this browser on this PC. You can change everything later in Settings.</p>`;
      case 1:
        return `<label>Theme</label>
          <select data-f="theme">
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
          <label class="check"><input type="checkbox" data-f="calm"> Smooth mode: fewer animations, better on slower PCs</label>
          <p class="muted">Time zone: ${esc(timeZone())} (from this PC)</p>`;
      case 2:
        return `<label>User name</label>
          <input data-f="username" autocomplete="off" placeholder="e.g. Sara" value="${esc(data.username)}">
          <label>Password</label>
          <input data-f="password" type="password" autocomplete="new-password" placeholder="At least 4 characters" value="${esc(data.password)}">
          <label>Confirm password</label>
          <input data-f="password2" type="password" autocomplete="new-password" value="${esc(data.password2)}">
          <label>Email (optional)</label>
          <input data-f="email" type="email" autocomplete="off" placeholder="you@example.com" value="${esc(data.email)}">
          <label>Date of birth</label>
          <input data-f="dob" type="date" value="${esc(data.dob)}">`;
      case 3:
        return `<label>Lock the screen after</label>
          <select data-f="screensaver">
            <option value="5">5 minutes</option>
            <option value="15">15 minutes</option>
            <option value="30">30 minutes</option>
          </select>
          <p class="muted">The screen saver starts after this much time without use. You can change it in Settings.</p>`;
      default:
        return `<ul class="wiz-sum">
            <li>Account: ${esc(data.username)}</li>
            <li>Theme: ${data.theme === 'light' ? 'Light' : 'Dark'}</li>
            <li>Smooth mode: ${data.calm ? 'On' : 'Off'}</li>
            <li>Lock screen after ${esc(data.screensaver)} minutes</li>
          </ul>
          <p class="muted">Press Finish to create the account and open your desktop.</p>`;
    }
  }

  function render() {
    wiz.innerHTML = `
      <div class="wiz-steps">${STEPS.map((t, i) => `<span class="${i === step ? 'on' : i < step ? 'done' : ''}" title="${t}">${i + 1}</span>`).join('')}</div>
      <h2>${STEPS[step]}</h2>
      <div class="wiz-body">${body()}</div>
      <div class="err" data-err></div>
      <div class="wiz-nav">
        ${step > 0 ? '<button data-back>Back</button>' : '<span></span>'}
        <button class="go" data-next>${step === LAST ? 'Finish setup' : step === 0 ? 'Get started' : 'Next'}</button>
      </div>`;

    // Put saved choices back into the fields
    const set = (f, fn) => { const e = wiz.querySelector(`[data-f="${f}"]`); if (e) fn(e); };
    set('theme', e => { e.value = data.theme; });
    set('calm', e => { e.checked = !!data.calm; });
    set('screensaver', e => { e.value = data.screensaver; });

    wiz.querySelector('[data-next]').onclick = next;
    const back = wiz.querySelector('[data-back]');
    if (back) back.onclick = () => { collect(); step--; render(); };
    const first = wiz.querySelector('input, select');
    if (first) first.focus();
  }

  function validate() {
    if (step !== 2) return true;
    if (!data.username) return setErr('Enter a user name.'), false;
    if (data.password.length < 4) return setErr('Password must be at least 4 characters.'), false;
    if (data.password !== data.password2) return setErr('The passwords do not match.'), false;
    if (data.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) return setErr('That email address does not look right (or leave it empty).'), false;
    if (!data.dob) return setErr('Enter your date of birth.'), false;
    if (new Date(data.dob) > new Date()) return setErr('Date of birth cannot be in the future.'), false;
    return true;
  }

  async function finish() {
    try {
      await K.auth.create({ username: data.username, email: data.email, dob: data.dob, password: data.password });
      data.password = ''; data.password2 = '';
      const s = K.s.settings;
      s.theme = data.theme === 'light' ? 'light' : 'dark';
      s.calm = !!data.calm;
      s.screensaver = +data.screensaver || 15;
      document.body.classList.toggle('light', s.theme === 'light');
      document.body.classList.toggle('calm', !!s.calm);
      K.save();
      K.log('info', 'setup', 'First-run setup completed');
      setup.classList.add('hidden');
      startSession(true);
    } catch (e) {
      setErr('Could not create the account: ' + (e && e.message ? e.message : e));
    }
  }

  function next() {
    collect();
    if (!validate()) return;
    if (step === LAST) return finish();
    step++;
    render();
  }

  wiz.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); next(); } });

  // Start the wizard each time the first-run page is shown
  new MutationObserver(() => {
    if (!setup.classList.contains('hidden')) { step = 0; render(); }
  }).observe(setup, { attributes: true, attributeFilter: ['class'] });
  if (!setup.classList.contains('hidden')) render();
})();
