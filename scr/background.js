const GITHUB_REPO = 'PerlenForm/JumpMatrix'; // Замените на свой репозиторий

// Проверка при установке/запуске и создание таймера на 24 часа
chrome.runtime.onInstalled.addListener(() => {
  checkUpdates();
  chrome.alarms.create('dailyUpdateCheck', { periodInMinutes: 1440 });
});

chrome.runtime.onStartup.addListener(checkUpdates);

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'dailyUpdateCheck') checkUpdates();
});

async function checkUpdates() {
  try {
    const response = await fetch(`https://github.com{GITHUB_REPO}/releases/latest`);
    if (!response.ok) return;

    const data = await response.json();
    const latestVersion = data.tag_name.replace(/^v/, ''); // Убираем букву 'v' из тега v1.0.1
    const currentVersion = chrome.runtime.getManifest().version;

    if (isNewerVersion(latestVersion, currentVersion)) {
      // Сохраняем ссылку на скачивание .zip архива (или страницу релиза)
      const zipAsset = data.assets.find(asset => asset.name.endsWith('.zip'));
      const downloadUrl = zipAsset ? zipAsset.browser_download_url : data.html_url;

      await chrome.storage.local.set({
        updateAvailable: true,
        latestVersion: latestVersion,
        downloadUrl: downloadUrl
      });

      chrome.action.setBadgeText({ text: 'UPD' });
      chrome.action.setBadgeBackgroundColor({ color: '#E53935' });
    } else {
      await chrome.storage.local.set({ updateAvailable: false });
      chrome.action.setBadgeText({ text: '' });
    }
  } catch (error) {
    console.error('Ошибка проверки обновлений JumpMatrix:', error);
  }
}

// Корректное сравнение версий (например, 1.0.10 > 1.0.2)
function isNewerVersion(latest, current) {
  const lParts = latest.split('.').map(Number);
  const cParts = current.split('.').map(Number);
  for (let i = 0; i < Math.max(lParts.length, cParts.length); i++) {
    const l = lParts[i] || 0;
    const c = cParts[i] || 0;
    if (l > c) return true;
    if (l < c) return false;
  }
  return false;
}
