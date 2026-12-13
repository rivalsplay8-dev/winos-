// ============================================================
// Tells the user inside WinOS when an update is ready.
// The toast also goes into the Notification Centre (Win+N).
// Loaded last. The Restart now / Later note from polish.js still appears too.
// ============================================================
(() => {
  if (!window.winos || !window.winos.onUpdate) return;
  let told = null;   // the version already announced in this session
  window.winos.onUpdate(info => {
    if (!info || !info.version || info.version === told) return;
    told = info.version;
    if (typeof window.toast === 'function') {
      window.toast(`WinOS ${info.version} is ready. Restart WinOS to finish installing it.`);
    }
  });
})();
