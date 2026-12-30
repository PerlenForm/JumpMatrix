const GITHUB_OWNER = 'PerlenForm';
const GITHUB_REPO = 'JumpMatrix';
const UPDATE_CHECK_INTERVAL = 24 * 60 * 60 * 1000; // 24 часа в миллисекундах

function isNewerVersion(remoteVer, localVer) {
  const cleanRemote = String(remoteVer).replace(/^v/i, '');
  const cleanLocal = String(localVer).replace(/^v/i, '');
  const r = cleanRemote.split('.').map(Number);
  const l = cleanLocal.split('.').map(Number);
  const len = Math.max(r.length, l.length);
  for (let i = 0; i < len; i++) {
    const rv = r[i] || 0;
    const lv = l[i] || 0;
    if (rv > lv) return true;
    if (rv < lv) return false;
  }
  return false;
}

function toggleUpdateBadge(show) {
  const settingsBtn = document.getElementById('open-settings-btn');
  const aboutTabBtn = document.querySelector('.settings-nav-btn[data-tab="tab-about"]');
  if (settingsBtn) settingsBtn.classList.toggle('has-update-badge', show);
  if (aboutTabBtn) aboutTabBtn.classList.toggle('has-update-badge', show);
}

async function fetchLatestRelease() {
  const apiHost = 'api.' + 'github.com';
  const apiUrl = 'https://' + apiHost + '/repos/' + GITHUB_OWNER + '/' + GITHUB_REPO + '/releases/latest';

  // Способ 1: Проверяем раздел Releases на GitHub
  const res = await fetch(apiUrl, { headers: { Accept: 'application/vnd.github+json' } });
  if (res.ok) {
    return await res.json();
  }

  // Способ 2 (если релизов ещё нет): Читаем version прямо из manifest.json в ветке main
  const rawHost = 'raw.' + 'githubusercontent.com';
  const rawUrl = 'https://' + rawHost + '/' + GITHUB_OWNER + '/' + GITHUB_REPO + '/main/srс/manifest.json?t=' + Date.now();
  const rawRes = await fetch(rawUrl);
  if (!rawRes.ok) throw new Error('Repo or manifest not found (HTTP ' + rawRes.status + ')');

  const remoteManifest = await rawRes.json();
  const zipHost = 'github.com';
  return {
    tag_name: remoteManifest.version || '',
    body: '',
    zipball_url: 'https://' + zipHost + '/' + GITHUB_OWNER + '/' + GITHUB_REPO + '/archive/refs/heads/main.zip'
  };
}


async function checkUpdatesInBackground() {
  
  const currentVer = chrome.runtime.getManifest().version;
  const cache = await chrome.storage.local.get(['jm_update_state']);
  const state = cache.jm_update_state || { lastCheck: 0, latestVer: '' };

  // Сразу показываем точку, если новая версия уже найдена ранее и ещё не установлена
  if (state.latestVer && isNewerVersion(state.latestVer, currentVer)) {
    toggleUpdateBadge(true);
  } else {
    toggleUpdateBadge(false);
  }

  // Если с последней проверки прошло меньше 24 часов — не делаем лишний запрос в сеть
  if (Date.now() - state.lastCheck < UPDATE_CHECK_INTERVAL) return;

  try {
    const release = await fetchLatestRelease();
    const latestVer = String(release.tag_name || '').replace(/^v/i, '');
    const hasUpdate = Boolean(latestVer && isNewerVersion(latestVer, currentVer));

    await chrome.storage.local.set({
      jm_update_state: { lastCheck: Date.now(), latestVer: hasUpdate ? latestVer : '' }
    });
    toggleUpdateBadge(hasUpdate);
  } catch {
    // Тихо игнорируем сетевые ошибки при фоновой проверке
  }
}

function initBackupAndUpdater() {
//  document.getElementById('backup-btn').onclick = () => {
//    const now = new Date();
//    const pad = (n) => String(n).padStart(2, '0');
//    const stamp = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + '_' + pad(now.getHours()) + '-' + pad(now.getMinutes()) + '-' + pad(now.getSeconds());
//    const blob = new Blob([JSON.stringify(appData, null, 2)], { type: 'application/json' });
//    const url = URL.createObjectURL(blob);
//    const a = document.createElement('a');
//    a.href = url;
//    a.download = 'jumpmatrix-backup-' + stamp + '.json';
//  a.click();
//    URL.revokeObjectURL(url);
//  };

  document.getElementById('backup-btn').onclick = async () => {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + '_' + pad(now.getHours()) + '-' + pad(now.getMinutes()) + '-' + pad(now.getSeconds());
    const fileName = 'jumpmatrix-backup-' + stamp + '.json';
    const jsonStr = JSON.stringify(appData, null, 2);

    // Современный API браузера: открывает окно «Сохранить как...» с точным именем файла
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: fileName,
          types: [{
            description: 'JSON Backup',
            accept: { 'application/json': ['.json'] }
          }]
        });
        const writable = await handle.createWritable();
        await writable.write(jsonStr);
        await writable.close();
        return;
      } catch (err) {
        // Если пользователь сам нажал «Отмена» в окне выбора папки — ничего не делаем
        if (err.name === 'AbortError') return;
      }
    }

    // Запасной вариант, если showSaveFilePicker недоступен
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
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

  // Запускаем фоновую проверку раз в 24 часа
  checkUpdatesInBackground();

  const checkBtn = document.getElementById('check-update-btn');
  if (!checkBtn) return;

  checkBtn.onclick = async () => {
    const lang = getLang();
    const statusBox = document.getElementById('update-status-box');

    statusBox.classList.remove('hidden', 'has-update');
    checkBtn.disabled = true;
    statusBox.textContent = t('checkingUpdates', lang);

    try {
      const release = await fetchLatestRelease();
      const latestVer = String(release.tag_name || '').replace(/^v/i, '');

            if (latestVer && isNewerVersion(latestVer, currentVer)) {
        statusBox.classList.add('has-update');
        const notes = release.body ? ' — ' + release.body.split('\n')[0] : '';
        statusBox.textContent = t('updateAvailable', lang, { ver: latestVer }) + notes;

        await chrome.storage.local.set({
          jm_update_state: { lastCheck: Date.now(), latestVer }
        });
        toggleUpdateBadge(true);

        // Ищем прикреплённый .exe (или .msi) файл в релизе GitHub
        const exeAsset = Array.isArray(release.assets)
          ? release.assets.find(a => /\.(exe|msi)$/i.test(a.name))
          : null;

        if (exeAsset && exeAsset.browser_download_url) {
          // Скачиваем .exe через chrome.downloads или ссылку
          if (chrome.downloads && chrome.downloads.download) {
            chrome.downloads.download({
              url: exeAsset.browser_download_url,
              filename: exeAsset.name,
              saveAs: true // спросить папку сохранения (или false для автозагрузки)
            });
          } else {
            const a = document.createElement('a');
            a.href = exeAsset.browser_download_url;
            a.download = exeAsset.name;
            document.body.appendChild(a);
            a.click();
            a.remove();
          }
        } else if (release.html_url) {
          // Если .exe ещё не прикреплён к релизу — открываем страницу релиза на GitHub
          window.open(release.html_url, '_blank');
        }
      }

    } catch {
      statusBox.textContent = t('updateError', lang);
    } finally {
      checkBtn.disabled = false;
    }
  };
  
    // Мгновенно обновляем зелёную точку, если фоновая проверка завершилась
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.jm_update_state) {
      const state = changes.jm_update_state.newValue;
      const hasUpdate = Boolean(state?.latestVer && isNewerVersion(state.latestVer, currentVer));
      toggleUpdateBadge(hasUpdate);
    }
  });

}
