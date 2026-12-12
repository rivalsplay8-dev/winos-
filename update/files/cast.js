// ============================================================
// WinOS Cast: streams only the WinOS window to a browser on the same network.
// The window is captured by its own source id, so other windows and the desktop are not shared.
// ============================================================
(() => {
  const winEnv = () => window.winos || {};
  let pc = null, stream = null, pollTimer = null, active = false;

  const gathered = conn => new Promise(res => {
    if (conn.iceGatheringState === 'complete') return res();
    conn.addEventListener('icegatheringstatechange', () => { if (conn.iceGatheringState === 'complete') res(); });
    setTimeout(res, 4000);
  });

  const stopCast = () => {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
    if (pc) { try { pc.close(); } catch {} }
    pc = null;
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
    if (active && winEnv().castStop) winEnv().castStop();
    active = false;
  };

  async function startCast(body) {
    const info = body.querySelector('[data-info]');
    if (!winEnv().castStart) { info.textContent = 'Casting only works in the WinOS desktop app (npm start).'; return; }
    stopCast();
    info.textContent = 'Starting...';
    let session;
    try { session = await window.busy(winEnv().castStart()); }
    catch (e) { info.textContent = 'Could not start the cast server: ' + (e.message || e) + '. Allow WinOS through the firewall on private networks.'; return; }
    active = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: session.sourceId, maxFrameRate: 30 } }
      });
    } catch (e) {
      stopCast();
      info.textContent = 'Could not capture the WinOS window: ' + (e.message || e);
      return;
    }
    pc = new RTCPeerConnection({ iceServers: [] });
    stream.getTracks().forEach(t => pc.addTrack(t, stream));
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    await winEnv().castOffer(pc.localDescription.sdp);

    const addrs = session.addresses.length ? session.addresses : ['127.0.0.1'];
    const urls = addrs.map(a => `http://${a}:${session.port}/cast?code=${session.code}`);
    info.innerHTML = `<div style="font-size:28px;letter-spacing:4px;margin:8px 0">${session.code}</div>
      <div>On another device on the same Wi-Fi, open one of these addresses in a browser:</div>
      ${urls.map(u => `<div class="pre" style="margin:6px 0">${u}</div>`).join('')}
      <div data-status style="margin-top:8px">Waiting for the viewer to connect...</div>`;

    pollTimer = setInterval(async () => {
      if (!pc || pc.currentRemoteDescription) return;
      const answer = await winEnv().castPoll();
      if (answer && pc && !pc.currentRemoteDescription) {
        await pc.setRemoteDescription({ type: 'answer', sdp: answer });
        const st = body.querySelector('[data-status]');
        if (st) st.textContent = 'Viewer connected. Only the WinOS window is being shared.';
        toast('A viewer connected to your cast');
      }
    }, 1000);
  }

  function renderCast(body, api) {
    api.setTitle('Cast WinOS');
    body.innerHTML = `<div class="app-pad">
      <p>Shares only this WinOS window with a browser on a device on the same Wi-Fi. Other windows and the desktop are not shared.</p>
      <div class="app-bar"><button class="app-btn" data-start>Start casting</button><button class="app-btn ghost" data-stop>Stop</button></div>
      <div data-info class="muted2">Not casting.</div></div>`;
    body.onclick = e => {
      if (e.target.closest('[data-start]')) return startCast(body);
      if (e.target.closest('[data-stop]')) {
        stopCast();
        const info = body.querySelector('[data-info]');
        if (info) info.textContent = 'Not casting.';
      }
    };
    api.onClose(() => { if (active) stopCast(); });
  }

  Object.assign(APPS, {
    cast: { name: 'Cast WinOS', icon: 'screen', render: renderCast, size: [560, 420], single: true, mem: 80 }
  });
})();
