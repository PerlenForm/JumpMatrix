const UPDATE_MANIFEST_URL = 'https://gofile.me/7Ou8H/5FbHAwv5O';

function isNewerVersion(remoteVer, localVer) {
  const r = String(remoteVer).split('.').map(Number);
  const l = String(localVer).split('.').map(Number);
  const len = Math.max(r.length, l.length);
  for (let i = 0; i < len; i++) {
    const rv = r[i] || 0;
    const lv = l[i] || 0;
    if (rv > lv) return true;
    if (rv < lv) return false;
  }
  return false;
}

function initBackupAndUpdater() {
  document.getElementById('backup-btn').onclick = () => {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + '_' + pad(now.getHours()) + '-' + pad(now.getMinutes()) + '-' + pad(now.getSeconds());
    const blob = new Blob([JSON.stringify(appData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jumpmatrix-backup-' + stamp + '.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const fileInput = document.getElementById('restore-file-input');
  document.getElementById('restore-trigger-btn').onclick = () => fileInput.click();
  fileInput.onchange = (e) => {
    const file = e.target.files.item(0);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (parsed && Array.isArray(parsed.pages)) {
          appData = { settings: { ...defaultData.settings, ...(parsed.settings || {}) }, pages: parsed.pages };
          activePageId = appData.pages.at(0).id;
          await saveData();
          await applyStaticTranslations(getLang());
          applySettingsToDOM();
          renderSettingsGroups();
          alert(t('restoreSuccess', getLang()));
          showDialView();
        } else { alert(t('restoreInvalid', getLang())); }
      } catch { alert(t('restoreReadError', getLang())); }
      fileInput.value = '';
    };
    reader.readAsText(file);
  };

  const currentVer = chrome.runtime.getManifest().version;
  const verEl = document.getElementById('app-current-version');
  if (verEl) verEl.textContent = currentVer;

  const checkBtn = document.getElementById('check-update-btn');
  if (!checkBtn) return;

  checkBtn.onclick = async () => {
    const lang = getLang();
    const statusBox = document.getElementById('update-status-box');
    const downloadLink = document.getElementById('download-update-link');

    statusBox.classList.remove('hidden', 'has-update');
    downloadLink.classList.add('hidden');

    if (!UPDATE_MANIFEST_URL) {
      statusBox.textContent = t('updateNotConfigured', lang);
      return;
    }

    checkBtn.disabled = true;
    statusBox.textContent = t('checkingUpdates', lang);

    try {
      const res = await fetch(UPDATE_MANIFEST_URL + '?t=' + Date.now());
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();

      if (data.version && isNewerVersion(data.version, currentVer)) {
        statusBox.classList.add('has-update');
        statusBox.textContent = t('updateAvailable', lang, { ver: data.version }) + (data.changelog ? ' — ' + data.changelog : '');
        if (data.downloadUrl) {
          downloadLink.href = data.downloadUrl;
          downloadLink.classList.remove('hidden');
        }
      } else {
        statusBox.textContent = t('updateLatest', lang, { ver: currentVer });
      }
    } catch {
      statusBox.textContent = t('updateError', lang);
    } finally {
      checkBtn.disabled = false;
    }
  };
}
