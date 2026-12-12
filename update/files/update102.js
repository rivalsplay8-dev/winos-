// ============================================================
// WinOS 1.0.2: twelve new visible features.
// 1 Timer and stopwatch, 2 Snake, 3 Tic-tac-toe, 4 Memory Match, 5 Typing Test,
// 6 Character Map, 7 Colour Picker, 8 Find Files, 9 World Clock, 10 Dice and Coin,
// 11 Text Tools, 12 Notification Centre (Win+N).
// Loaded after polish.js. Adds apps to the APPS registry.
// ============================================================
(() => {
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const pad = n => String(n).padStart(2, '0');
  const esc2 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const copyText = async (text, what) => {
    try {
      await navigator.clipboard.writeText(String(text));
      toast(`${what || 'Copied'}: ${String(text).slice(0, 60)}`);
    } catch { toast('Could not copy. Select the text and press Ctrl+C.'); }
  };

  // ---------- styles ----------
  const style = document.createElement('style');
  style.textContent = `
    .u2-big{font-size:48px;font-weight:300;text-align:center;margin:18px 0;font-variant-numeric:tabular-nums}
    .u2-center{text-align:center}
    .u2-canvas{background:#111;border-radius:6px;outline:none;max-width:100%;display:block;margin:8px auto}
    .u2-grid{display:grid;gap:6px;max-width:360px;margin:10px auto}
    .u2-cell{aspect-ratio:1;font-size:26px;border:0;border-radius:8px;background:rgba(255,255,255,.1);color:inherit;cursor:pointer}
    .u2-cell:disabled{cursor:default}
    .u2-cell.on{background:rgba(255,255,255,.22)}
    .u2-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08)}
    .u2-row code{flex:1;min-width:120px;word-break:break-all}
    .u2-chars{display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:4px}
    .u2-chars button{height:44px;font-size:20px;border:0;border-radius:6px;background:rgba(255,255,255,.08);color:inherit;cursor:pointer}
    .u2-text{width:100%;min-height:120px;box-sizing:border-box;background:rgba(255,255,255,.08);color:inherit;border:1px solid rgba(255,255,255,.2);border-radius:6px;padding:8px;font:14px system-ui;resize:vertical}
    .u2-type{font:18px/1.6 system-ui;background:rgba(255,255,255,.05);padding:12px;border-radius:8px;margin:10px 0}
    .u2-type .ok{color:#7fd18b}
    .u2-type .bad{color:#ff7b7b;background:rgba(255,80,80,.25)}
    .u2-type .cur{border-bottom:2px solid var(--accent,#2f7de1)}
    #u2nc{position:fixed;top:0;right:0;bottom:48px;width:360px;max-width:92vw;background:rgba(28,28,34,.97);color:#fff;z-index:9000;box-shadow:-4px 0 24px rgba(0,0,0,.4);display:flex;flex-direction:column;font:13px system-ui}
    #u2nc.hidden{display:none}
    #u2nc header{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;font-size:15px;font-weight:600}
    #u2nc .list{overflow:auto;padding:0 12px 12px;flex:1}
    #u2nc .n{background:rgba(255,255,255,.08);border-radius:8px;padding:10px 12px;margin-bottom:8px}
    #u2nc .n small{display:block;opacity:.6;margin-top:4px}
    #u2nc button{background:rgba(255,255,255,.12);color:#fff;border:0;border-radius:6px;padding:6px 10px;cursor:pointer}
  `;
  document.head.appendChild(style);

  // ============================================================
  // 1. Timer and stopwatch
  // ============================================================
  function renderTimer(body, api) {
    api.setTitle('Timer');
    const st = { mode: 'timer', minutes: 5, tmRun: false, tmLeft: 5 * 60000, endAt: 0, swRun: false, swMs: 0, swAt: 0, laps: [] };
    const swElapsed = () => st.swMs + (st.swRun ? Date.now() - st.swAt : 0);
    const tmLeft = () => (st.tmRun ? st.endAt - Date.now() : st.tmLeft);
    const fmt = (ms, withCs) => {
      const total = Math.max(0, ms);
      const t = Math.floor(total / 1000);
      const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
      const main = h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
      return withCs ? `${main}.${pad(Math.floor((total % 1000) / 10))}` : main;
    };
    const beep = () => {
      try {
        const ac = new AudioContext();
        [0, 0.35, 0.7].forEach(t => {
          const o = ac.createOscillator(), g = ac.createGain();
          o.frequency.value = 880; g.gain.value = 0.2;
          o.connect(g); g.connect(ac.destination);
          o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.2);
        });
      } catch {}
    };

    body.innerHTML = `<div class="app-pad">
      <div class="app-bar">
        <button class="app-btn" data-m="timer">Timer</button>
        <button class="app-btn ghost" data-m="stopwatch">Stopwatch</button>
      </div>
      <div id="tmBody"></div></div>`;
    const area = body.querySelector('#tmBody');
    const tabs = body.querySelectorAll('[data-m]');

    const drawNow = () => {
      const big = area.querySelector('#tmBig');
      if (!big) return;
      if (st.mode === 'timer') {
        big.textContent = fmt(tmLeft(), false);
        area.querySelector('#tmStart').textContent = st.tmRun ? 'Pause' : 'Start';
      } else {
        big.textContent = fmt(swElapsed(), true);
        area.querySelector('#swStart').textContent = st.swRun ? 'Stop' : 'Start';
        area.querySelector('#swLaps').innerHTML = st.laps
          .map((ms, i) => `<div class="u2-row"><span>Lap ${st.laps.length - i}</span><code>${fmt(ms, true)}</code></div>`).join('');
      }
    };

    const drawShell = () => {
      tabs.forEach(b => { b.className = 'app-btn' + (b.dataset.m === st.mode ? '' : ' ghost'); });
      if (st.mode === 'timer') {
        area.innerHTML = `<div class="u2-big" id="tmBig"></div>
          <div class="app-bar" style="justify-content:center">
            <label>Minutes <input class="app-in" type="number" min="1" max="600" id="tmMin" value="${st.minutes}" style="width:80px"></label>
          </div>
          <div class="app-bar" style="justify-content:center">
            <button class="app-btn" id="tmStart">Start</button>
            <button class="app-btn ghost" id="tmReset">Reset</button>
          </div>`;
        area.querySelector('#tmMin').onchange = e => {
          st.minutes = Math.min(600, Math.max(1, +e.target.value || 5));
          if (!st.tmRun) st.tmLeft = st.minutes * 60000;
          drawNow();
        };
        area.querySelector('#tmStart').onclick = () => {
          if (st.tmRun) { st.tmLeft = st.endAt - Date.now(); st.tmRun = false; }
          else {
            if (st.tmLeft <= 0) st.tmLeft = st.minutes * 60000;
            st.endAt = Date.now() + st.tmLeft; st.tmRun = true;
          }
          drawNow();
        };
        area.querySelector('#tmReset').onclick = () => { st.tmRun = false; st.tmLeft = st.minutes * 60000; drawNow(); };
      } else {
        area.innerHTML = `<div class="u2-big" id="tmBig"></div>
          <div class="app-bar" style="justify-content:center">
            <button class="app-btn" id="swStart">Start</button>
            <button class="app-btn ghost" id="swLap">Lap</button>
            <button class="app-btn ghost" id="swReset">Reset</button>
          </div>
          <div id="swLaps"></div>`;
        area.querySelector('#swStart').onclick = () => {
          if (st.swRun) { st.swMs = swElapsed(); st.swRun = false; }
          else { st.swAt = Date.now(); st.swRun = true; }
          drawNow();
        };
        area.querySelector('#swLap').onclick = () => { if (st.swRun) { st.laps.unshift(swElapsed()); drawNow(); } };
        area.querySelector('#swReset').onclick = () => { st.swRun = false; st.swMs = 0; st.laps = []; drawNow(); };
      }
      drawNow();
    };

    tabs.forEach(b => { b.onclick = () => { st.mode = b.dataset.m; drawShell(); }; });

    const tick = setInterval(() => {
      if (!body.isConnected) { clearInterval(tick); return; }
      if (st.tmRun && tmLeft() <= 0) {
        st.tmRun = false; st.tmLeft = 0;
        beep();
        toast('Timer finished');
      }
      drawNow();
    }, 200);

    drawShell();
  }

  // ============================================================
  // 2. Snake
  // ============================================================
  function renderSnake(body, api) {
    api.setTitle('Snake');
    const N = 20, CELL = 18;
    let snake, dir, nextDir, food, score, over, paused;
    const best = lsGet('winos-snake-best', 0);
    body.innerHTML = `<div class="app-pad u2-center">
      <div class="app-bar" style="justify-content:center">
        <span id="snScore">Score 0</span><span class="muted2">Best ${best}</span>
        <button class="app-btn" id="snNew">New game</button>
      </div>
      <canvas class="u2-canvas" tabindex="0" width="${N * CELL}" height="${N * CELL}"></canvas>
      <div class="muted2">Arrow keys or WASD to steer. Space pauses.</div></div>`;
    const cv = body.querySelector('canvas');
    const ctx = cv.getContext('2d');
    const label = body.querySelector('#snScore');

    const placeFood = () => {
      do { food = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) }; }
      while (snake.some(p => p.x === food.x && p.y === food.y));
    };
    const reset = () => {
      snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
      dir = { x: 1, y: 0 }; nextDir = { x: 1, y: 0 };
      score = 0; over = false; paused = false;
      placeFood();
    };
    const draw = () => {
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = '#e25555';
      ctx.fillRect(food.x * CELL + 2, food.y * CELL + 2, CELL - 4, CELL - 4);
      snake.forEach((p, i) => {
        ctx.fillStyle = i ? '#4cc26a' : '#9be7a9';
        ctx.fillRect(p.x * CELL + 1, p.y * CELL + 1, CELL - 2, CELL - 2);
      });
      label.textContent = `Score ${score}`;
      if (over || paused) {
        ctx.fillStyle = 'rgba(0,0,0,.55)';
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.fillStyle = '#fff';
        ctx.font = '16px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(over ? 'Game over. Press New game.' : 'Paused', cv.width / 2, cv.height / 2);
      }
    };
    const step = () => {
      if (!body.isConnected) { clearInterval(timer); return; }
      if (over || paused) return;
      dir = nextDir;
      const h = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
      if (h.x < 0 || h.y < 0 || h.x >= N || h.y >= N || snake.some(p => p.x === h.x && p.y === h.y)) {
        over = true;
        if (score > best) lsSet('winos-snake-best', score);
        draw();
        return;
      }
      snake.unshift(h);
      if (h.x === food.x && h.y === food.y) { score++; placeFood(); }
      else snake.pop();
      draw();
    };

    const keys = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    cv.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      if (k === ' ') { e.preventDefault(); if (!over) { paused = !paused; draw(); } return; }
      const d = keys[k];
      if (!d) return;
      e.preventDefault();
      if (d[0] === -dir.x && d[1] === -dir.y) return; // cannot turn straight back
      nextDir = { x: d[0], y: d[1] };
    });
    body.querySelector('#snNew').onclick = () => { reset(); draw(); cv.focus(); };

    const timer = setInterval(step, 120);
    reset();
    draw();
    cv.focus();
  }

  // ============================================================
  // 3. Tic-tac-toe (you are X, the CPU is O)
  // ============================================================
  function renderTTT(body, api) {
    api.setTitle('Tic-tac-toe');
    const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    const score = lsGet('winos-ttt', { you: 0, cpu: 0, draw: 0 });
    let board = Array(9).fill('');
    let busy = false;

    const winner = b => {
      for (const [a, c, d] of LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
      return b.every(Boolean) ? 'draw' : null;
    };
    const cpuMove = () => {
      const pick = who => {
        for (const line of LINES) {
          const mine = line.filter(i => board[i] === who);
          const empty = line.filter(i => !board[i]);
          if (mine.length === 2 && empty.length === 1) return empty[0];
        }
        return -1;
      };
      let m = pick('O');
      if (m < 0) m = pick('X');
      if (m < 0 && !board[4]) m = 4;
      if (m < 0) {
        const free = board.map((c, i) => (c ? -1 : i)).filter(i => i >= 0);
        m = free[Math.floor(Math.random() * free.length)];
      }
      return m;
    };
    const finish = w => {
      if (w === 'X') score.you++;
      else if (w === 'O') score.cpu++;
      else score.draw++;
      lsSet('winos-ttt', score);
    };
    const draw = () => {
      const w = winner(board);
      const msg = w ? (w === 'draw' ? 'Draw.' : w === 'X' ? 'You win!' : 'The CPU wins.') : (busy ? 'CPU is thinking...' : 'Your turn (X)');
      body.innerHTML = `<div class="app-pad u2-center">
        <div class="app-bar" style="justify-content:center"><span>You: ${score.you}</span><span>CPU: ${score.cpu}</span><span>Draws: ${score.draw}</span></div>
        <div class="u2-grid" style="grid-template-columns:repeat(3,1fr)">${board.map((c, i) =>
          `<button class="u2-cell" data-i="${i}" ${c || w || busy ? 'disabled' : ''}>${c}</button>`).join('')}</div>
        <p>${msg}</p>
        <button class="app-btn" id="tttNew">New game</button></div>`;
      body.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => play(+b.dataset.i); });
      body.querySelector('#tttNew').onclick = newGame;
    };
    const play = i => {
      if (busy || board[i] || winner(board)) return;
      board[i] = 'X';
      let w = winner(board);
      if (w) { finish(w); draw(); return; }
      busy = true;
      draw();
      setTimeout(() => {
        if (!body.isConnected) return;
        board[cpuMove()] = 'O';
        w = winner(board);
        if (w) finish(w);
        busy = false;
        draw();
      }, 350);
    };
    const newGame = () => { board = Array(9).fill(''); busy = false; draw(); };
    newGame();
  }

  // ============================================================
  // 4. Memory Match
  // ============================================================
  function renderMemory(body, api) {
    api.setTitle('Memory Match');
    const SYM = ['★', '♥', '♦', '♣', '♠', '●', '▲', '■'];
    let best = lsGet('winos-memory-best', null);
    let cards, open, moves, found, lock;

    const shuffle = () => {
      cards = [...SYM, ...SYM].map((s, i) => ({ s, up: false, done: false, id: i })).sort(() => Math.random() - 0.5);
      open = []; moves = 0; found = 0; lock = false;
    };
    const draw = () => {
      body.innerHTML = `<div class="app-pad u2-center">
        <div class="app-bar" style="justify-content:center">
          <span>Moves ${moves}</span><span class="muted2">Best ${best ?? '-'}</span>
          <button class="app-btn" id="mmNew">New game</button>
        </div>
        <div class="u2-grid" style="grid-template-columns:repeat(4,1fr)">${cards.map((c, i) =>
          `<button class="u2-cell ${c.up || c.done ? 'on' : ''}" data-i="${i}" ${c.done ? 'disabled' : ''}>${c.up || c.done ? c.s : ''}</button>`).join('')}</div>
        <p>${found === SYM.length ? `All pairs found in ${moves} moves.` : 'Find the matching pairs.'}</p></div>`;
      body.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => flip(+b.dataset.i); });
      body.querySelector('#mmNew').onclick = () => { shuffle(); draw(); };
    };
    const flip = i => {
      const c = cards[i];
      if (lock || c.up || c.done) return;
      c.up = true;
      open.push(i);
      if (open.length < 2) { draw(); return; }
      moves++;
      const [a, b] = open.map(j => cards[j]);
      if (a.s === b.s) {
        a.done = b.done = true;
        found++;
        open = [];
        if (found === SYM.length && (best === null || moves < best)) {
          best = moves;
          lsSet('winos-memory-best', best);
          toast('New best score in Memory Match!');
        }
        draw();
      } else {
        lock = true;
        draw();
        setTimeout(() => {
          if (!body.isConnected) return;
          a.up = b.up = false;
          open = [];
          lock = false;
          draw();
        }, 700);
      }
    };
    shuffle();
    draw();
  }

  // ============================================================
  // 5. Typing Test
  // ============================================================
  function renderTyping(body, api) {
    api.setTitle('Typing Test');
    const TEXTS = [
      'The quick brown fox jumps over the lazy dog while the sun rises over the quiet hills.',
      'WinOS runs entirely in your browser, with a desktop, apps, and a file system that feels familiar.',
      'Practice makes steady progress, so type slowly at first and let your speed grow over time.',
      'A good keyboard habit is to look at the screen, not your fingers, and keep your wrists relaxed.'
    ];
    let best = lsGet('winos-typing-best', 0);
    let text, startAt = 0, finished = false;

    const finish = typed => {
      finished = true;
      const mins = Math.max((Date.now() - startAt) / 60000, 1 / 60);
      let correct = 0;
      for (let i = 0; i < text.length; i++) if (typed[i] === text[i]) correct++;
      const wpm = Math.round(text.length / 5 / mins);
      const acc = Math.round((correct / text.length) * 100);
      if (wpm > best) { best = wpm; lsSet('winos-typing-best', best); }
      body.querySelector('#tyIn').disabled = true;
      body.querySelector('#tyBest').textContent = `Best ${best} WPM`;
      body.querySelector('#tyRes').textContent = `Speed ${wpm} WPM. Accuracy ${acc}%.`;
    };
    const setup = () => {
      text = TEXTS[Math.floor(Math.random() * TEXTS.length)];
      startAt = 0; finished = false;
      body.innerHTML = `<div class="app-pad">
        <div class="app-bar"><button class="app-btn" id="tyNew">New text</button><span class="muted2" id="tyBest">Best ${best} WPM</span></div>
        <div class="u2-type" id="tyText"></div>
        <textarea class="u2-text" id="tyIn" placeholder="Start typing here..."></textarea>
        <div id="tyRes" class="muted2"></div></div>`;
      const inp = body.querySelector('#tyIn');
      const show = () => {
        const v = inp.value;
        body.querySelector('#tyText').innerHTML = [...text].map((ch, i) => {
          let cls = '';
          if (i < v.length) cls = v[i] === ch ? 'ok' : 'bad';
          else if (i === v.length) cls = 'cur';
          return `<span class="${cls}">${esc2(ch)}</span>`;
        }).join('');
      };
      inp.oninput = () => {
        if (!startAt && inp.value) startAt = Date.now();
        show();
        if (!finished && inp.value.length >= text.length) finish(inp.value);
      };
      body.querySelector('#tyNew').onclick = setup;
      show();
      inp.focus();
    };
    setup();
  }

  // ============================================================
  // 6. Character Map (click a character to copy it)
  // ============================================================
  function renderCharMap(body, api) {
    api.setTitle('Character Map');
    const RANGES = [[0x21, 0x7e], [0xa1, 0xff], [0x2190, 0x21ff], [0x2200, 0x22ff], [0x2500, 0x257f],
      [0x25a0, 0x25ff], [0x2600, 0x26ff], [0x20a0, 0x20cf], [0x391, 0x3c9], [0x2150, 0x215f]];
    const chars = RANGES.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i)))
      .filter(c => c.trim());
    body.innerHTML = `<div class="app-pad">
      <div class="app-bar"><input class="app-in" id="cmQ" placeholder="Filter by character, or type a hex code like 2192" style="flex:1"></div>
      <div class="u2-chars" id="cmGrid"></div></div>`;
    const grid = body.querySelector('#cmGrid');
    const draw = list => {
      grid.innerHTML = list.map(c => `<button data-c="${esc2(c)}" title="U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}">${esc2(c)}</button>`).join('');
    };
    grid.onclick = e => { const b = e.target.closest('[data-c]'); if (b) copyText(b.dataset.c, 'Copied'); };
    body.querySelector('#cmQ').oninput = e => {
      const v = e.target.value.trim();
      draw(v ? chars.filter(c => c.includes(v) || c.codePointAt(0).toString(16) === v.toLowerCase()) : chars);
    };
    draw(chars);
  }

  // ============================================================
  // 7. Colour Picker
  // ============================================================
  function renderColours(body, api) {
    api.setTitle('Colour Picker');
    let cur = '#2f7de1';
    let saved = lsGet('winos-colours', []);
    const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const draw = () => {
      const [r, g, b] = rgb(cur);
      body.innerHTML = `<div class="app-pad">
        <div class="app-bar">
          <input type="color" id="coPick" value="${cur}" style="width:64px;height:44px;border:0;background:none">
          <div id="coPrev" style="flex:1;height:64px;border-radius:10px;background:${cur}"></div>
        </div>
        <div class="u2-row"><span>HEX</span><code>${cur}</code><button class="app-btn ghost" data-copy="${cur}">Copy</button></div>
        <div class="u2-row"><span>RGB</span><code>rgb(${r}, ${g}, ${b})</code><button class="app-btn ghost" data-copy="rgb(${r}, ${g}, ${b})">Copy</button></div>
        <div class="app-bar" style="margin-top:12px"><button class="app-btn" id="coSave">Save colour</button></div>
        <div class="app-bar">${saved.map(c => `<button class="swatch" title="${c}" data-sw="${c}" style="background:${c}"></button>`).join('') ||
          '<span class="muted2">Saved colours appear here.</span>'}</div></div>`;
      const pick = body.querySelector('#coPick');
      pick.oninput = e => { cur = e.target.value; body.querySelector('#coPrev').style.background = cur; };
      pick.onchange = e => { cur = e.target.value; draw(); };
      body.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => copyText(b.dataset.copy, 'Copied'); });
      body.querySelector('#coSave').onclick = () => {
        saved = [cur, ...saved.filter(c => c !== cur)].slice(0, 24);
        lsSet('winos-colours', saved);
        draw();
      };
      body.querySelectorAll('[data-sw]').forEach(b => { b.onclick = () => { cur = b.dataset.sw; draw(); }; });
    };
    draw();
  }

  // ============================================================
  // 8. Find Files (searches by name in your main folders)
  // ============================================================
  function renderFind(body, api) {
    api.setTitle('Find Files');
    const ROOTS = ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Music', 'Videos'];
    body.innerHTML = `<div class="app-pad">
      <div class="app-bar"><input class="app-in" id="ffQ" placeholder="Search file and folder names" style="flex:1"></div>
      <div id="ffRes" class="muted2">Type part of a name to search Desktop, Documents, Downloads, Pictures, Music and Videos.</div></div>`;
    const walk = (node, path, q, out) => {
      if (!node || !node.children) return;
      for (const name of Object.keys(node.children)) {
        const child = node.children[name];
        const p = [...path, name];
        if (name.toLowerCase().includes(q)) out.push({ p, dir: child.type === 'dir' });
        if (child.type === 'dir' && out.length < 200) walk(child, p, q, out);
      }
    };
    const run = () => {
      const q = body.querySelector('#ffQ').value.trim().toLowerCase();
      const res = body.querySelector('#ffRes');
      if (!q) { res.textContent = 'Type part of a name to search.'; return; }
      const out = [];
      ROOTS.forEach(r => { try { walk(K.fs.get([r]), [r], q, out); } catch {} });
      res.innerHTML = out.length
        ? out.slice(0, 200).map(({ p, dir }) => {
            const path = p.join('\\');
            return `<div class="u2-row"><span>${dir ? 'Folder' : 'File'}</span><code>${esc2(path)}</code><button class="app-btn ghost" data-p="${esc2(path)}">Copy path</button></div>`;
          }).join('')
        : 'No matches.';
      res.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => copyText(b.dataset.p, 'Copied path'); });
    };
    body.querySelector('#ffQ').oninput = run;
    body.querySelector('#ffQ').focus();
  }

  // ============================================================
  // 9. World Clock
  // ============================================================
  function renderWorld(body, api) {
    api.setTitle('World Clock');
    let zones = lsGet('winos-worldclock', ['UTC', 'America/New_York', 'Europe/London', 'Asia/Riyadh', 'Asia/Tokyo', 'Australia/Sydney']);
    let all = zones;
    try { all = Intl.supportedValuesOf('timeZone'); } catch {}
    body.innerHTML = `<div class="app-pad">
      <div class="app-bar"><select class="app-in" id="wcAdd" style="flex:1"><option value="">Add a city...</option>${all.map(z =>
        `<option value="${esc2(z)}">${esc2(z.replace(/_/g, ' '))}</option>`).join('')}</select></div>
      <div id="wcList"></div></div>`;
    const list = body.querySelector('#wcList');
    const tickNow = () => {
      list.querySelectorAll('.wc').forEach(el => {
        try {
          el.textContent = new Date().toLocaleTimeString([], { timeZone: el.dataset.z, hour: '2-digit', minute: '2-digit', second: '2-digit' });
        } catch { el.textContent = 'n/a'; }
      });
    };
    const draw = () => {
      list.innerHTML = zones.map(z => `<div class="u2-row">
          <span style="flex:1">${esc2(z.split('/').pop().replace(/_/g, ' '))}<br><small class="muted2">${esc2(z)}</small></span>
          <code class="wc" data-z="${esc2(z)}" style="flex:none;font-size:20px"></code>
          <button class="app-btn ghost" data-rm="${esc2(z)}">Remove</button></div>`).join('');
      list.querySelectorAll('[data-rm]').forEach(b => {
        b.onclick = () => { zones = zones.filter(z => z !== b.dataset.rm); lsSet('winos-worldclock', zones); draw(); };
      });
      tickNow();
    };
    body.querySelector('#wcAdd').onchange = e => {
      const z = e.target.value;
      if (z && !zones.includes(z)) { zones.push(z); lsSet('winos-worldclock', zones); draw(); }
    };
    const timer = setInterval(() => {
      if (!body.isConnected) { clearInterval(timer); return; }
      tickNow();
    }, 1000);
    draw();
  }

  // ============================================================
  // 10. Dice and Coin
  // ============================================================
  function renderDice(body, api) {
    api.setTitle('Dice & Coin');
    let count = 2, last = [], coin = '';
    const draw = () => {
      body.innerHTML = `<div class="app-pad u2-center">
        <div class="app-bar" style="justify-content:center">
          <label>Dice <select class="app-in" id="diCount">
            <option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label>
          <button class="app-btn" id="diRoll">Roll</button>
          <button class="app-btn ghost" id="diFlip">Flip coin</button>
        </div>
        <div class="app-bar" style="justify-content:center">${last.map(v =>
          `<div style="width:64px;height:64px;border-radius:12px;background:rgba(255,255,255,.12);display:grid;place-items:center;font-size:30px">${v}</div>`).join('')}</div>
        <p style="font-size:22px">${last.length ? `Total ${last.reduce((a, b) => a + b, 0)}` : 'Roll the dice'}</p>
        <p style="font-size:22px">${esc2(coin)}</p></div>`;
      const sel = body.querySelector('#diCount');
      sel.value = String(count);
      sel.onchange = e => { count = +e.target.value; };
      body.querySelector('#diRoll').onclick = roll;
      body.querySelector('#diFlip').onclick = flip;
    };
    const roll = () => {
      last = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * 6));
      draw();
    };
    const flip = () => {
      coin = 'Flipping...';
      draw();
      setTimeout(() => {
        if (!body.isConnected) return;
        coin = Math.random() < 0.5 ? 'Heads' : 'Tails';
        draw();
      }, 500);
    };
    draw();
  }

  // ============================================================
  // 11. Text Tools
  // ============================================================
  function renderTextTools(body, api) {
    api.setTitle('Text Tools');
    body.innerHTML = `<div class="app-pad">
      <textarea class="u2-text" id="ttIn" placeholder="Paste or type text here"></textarea>
      <div class="app-bar" style="margin-top:8px">
        <button class="app-btn" data-op="upper">UPPERCASE</button>
        <button class="app-btn" data-op="lower">lowercase</button>
        <button class="app-btn" data-op="title">Title Case</button>
        <button class="app-btn" data-op="reverse">Reverse</button>
        <button class="app-btn" data-op="spaces">Remove extra spaces</button>
        <button class="app-btn" data-op="b64e">Base64 encode</button>
        <button class="app-btn" data-op="b64d">Base64 decode</button>
        <button class="app-btn ghost" id="ttCopy">Copy result</button>
        <button class="app-btn ghost" id="ttClear">Clear</button>
      </div>
      <div class="muted2" id="ttStats"></div></div>`;
    const inp = body.querySelector('#ttIn');
    const stats = body.querySelector('#ttStats');
    const ops = {
      upper: s => s.toUpperCase(),
      lower: s => s.toLowerCase(),
      title: s => s.toLowerCase().replace(/\b\p{L}/gu, c => c.toUpperCase()),
      reverse: s => Array.from(s).reverse().join(''),
      spaces: s => s.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim(),
      b64e: s => btoa(String.fromCharCode(...new TextEncoder().encode(s))),
      b64d: s => new TextDecoder().decode(Uint8Array.from(atob(s.trim()), c => c.charCodeAt(0)))
    };
    const showStats = () => {
      const s = inp.value;
      const words = s.trim() ? s.trim().split(/\s+/).length : 0;
      stats.textContent = `${words} words, ${s.length} characters, ${s ? s.split('\n').length : 0} lines`;
    };
    inp.oninput = showStats;
    body.querySelectorAll('[data-op]').forEach(b => {
      b.onclick = () => {
        try {
          inp.value = ops[b.dataset.op](inp.value);
          showStats();
        } catch { toast('That text is not valid for this action.'); }
      };
    });
    body.querySelector('#ttCopy').onclick = () => copyText(inp.value, 'Copied');
    body.querySelector('#ttClear').onclick = () => { inp.value = ''; showStats(); };
    showStats();
  }

  // ============================================================
  // 12. Notification Centre (Win+N): keeps the last 40 WinOS messages
  // ============================================================
  const NOTIF_KEY = 'winos-notif-hist';
  let ncPanel = null;

  function renderNotifPanel() {
    const hist = lsGet(NOTIF_KEY, []);
    ncPanel.innerHTML = `<header><span>Notifications</span>
        <div><button id="ncClear">Clear all</button> <button id="ncClose">Close</button></div></header>
      <div class="list">${hist.length
        ? hist.map(n => `<div class="n">${esc2(n.msg)}<small>${new Date(n.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div>`).join('')
        : '<div class="muted2">No notifications yet.</div>'}</div>`;
    ncPanel.querySelector('#ncClear').onclick = () => { lsSet(NOTIF_KEY, []); renderNotifPanel(); };
    ncPanel.querySelector('#ncClose').onclick = toggleNotifPanel;
  }

  function toggleNotifPanel() {
    if (!ncPanel) {
      ncPanel = document.createElement('div');
      ncPanel.id = 'u2nc';
      ncPanel.className = 'hidden';
      document.body.appendChild(ncPanel);
    }
    if (ncPanel.classList.contains('hidden')) {
      renderNotifPanel();
      ncPanel.classList.remove('hidden');
    } else {
      ncPanel.classList.add('hidden');
    }
  }

  // Record every toast so the centre can show it later.
  const prevToast = window.toast;
  window.toast = function (msg) {
    try {
      const hist = lsGet(NOTIF_KEY, []);
      hist.unshift({ msg: String(msg), t: Date.now() });
      lsSet(NOTIF_KEY, hist.slice(0, 40));
      if (ncPanel && !ncPanel.classList.contains('hidden')) renderNotifPanel();
    } catch {}
    return prevToast.apply(this, arguments);
  };

  addEventListener('keydown', e => {
    if (typeof sessionActive !== 'undefined' && !sessionActive) return;
    if (e.key === 'Escape' && ncPanel && !ncPanel.classList.contains('hidden')) { toggleNotifPanel(); return; }
    if (e.metaKey && e.key.toLowerCase() === 'n') { e.preventDefault(); toggleNotifPanel(); }
  });

  // ============================================================
  // Register the apps
  // ============================================================
  Object.assign(APPS, {
    timer:      { name: 'Timer',          icon: 'clock',     render: renderTimer,     size: [440, 460], single: true, mem: 30 },
    snake:      { name: 'Snake',          icon: 'game',      render: renderSnake,     size: [460, 500], single: true, mem: 40 },
    ttt:        { name: 'Tic-tac-toe',    icon: 'game',      render: renderTTT,       size: [420, 480], single: true, mem: 30 },
    memory:     { name: 'Memory Match',   icon: 'game',      render: renderMemory,    size: [460, 500], single: true, mem: 30 },
    typing:     { name: 'Typing Test',    icon: 'key',       render: renderTyping,    size: [640, 420], single: true, mem: 30 },
    charmap:    { name: 'Character Map',  icon: 'file',      render: renderCharMap,   size: [640, 480], single: true, mem: 30 },
    colours:    { name: 'Colour Picker',  icon: 'wallpaper', render: renderColours,   size: [460, 480], single: true, mem: 30 },
    findfiles:  { name: 'Find Files',     icon: 'search',    render: renderFind,      size: [620, 500], single: true, mem: 40 },
    worldclock: { name: 'World Clock',    icon: 'globe',     render: renderWorld,     size: [460, 500], single: true, mem: 30 },
    dice:       { name: 'Dice & Coin',    icon: 'game',      render: renderDice,      size: [420, 360], single: true, mem: 20 },
    texttools:  { name: 'Text Tools',     icon: 'file',      render: renderTextTools, size: [620, 480], single: true, mem: 30 }
  });
  K.log('info', 'updates', 'WinOS 1.0.2 installed: timer, games, typing test, character map, colour picker, find files, world clock, dice, text tools, notification centre');
})();
