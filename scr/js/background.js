// --- Контекстное меню Chrome для быстрого сохранения в категории ---

const CONTEXT_MENU_ROOT_ID = 'jumpmatrix_root';
const CONTEXT_MENU_PREFIX = 'jm_cat_';

const MENU_LABELS = {
  ru: 'Добавить в JumpMatrix',
  en: 'Add to JumpMatrix',
  de: 'Zu JumpMatrix hinzufügen'
};

async function rebuildContextMenus() {
  try {
    await chrome.contextMenus.removeAll();
    const res = await chrome.storage.local.get(['speed_dial_data']);
    const appData = res.speed_dial_data || {
      pages: [{ id: 'home', title: 'Главная', tiles: new Array() }],
      settings: { lang: 'ru' }
    };

    const lang = appData.settings?.lang || 'ru';
    const rootTitle = MENU_LABELS[lang] || MENU_LABELS.ru;

    chrome.contextMenus.create({
      id: CONTEXT_MENU_ROOT_ID,
      title: rootTitle,
      contexts: ['page', 'link']
    });

    const pages = Array.isArray(appData.pages) ? appData.pages : new Array();
    pages.forEach(page => {
      chrome.contextMenus.create({
        id: CONTEXT_MENU_PREFIX + page.id,
        parentId: CONTEXT_MENU_ROOT_ID,
        title: page.title,
        contexts: ['page', 'link']
      });
    });
  } catch (err) {
    console.warn('Ошибка построения контекстного меню:', err.message);
  }
}

// Перестраиваем меню при установке, запуске браузера и при любом изменении категорий/языка
chrome.runtime.onInstalled.addListener(rebuildContextMenus);
chrome.runtime.onStartup.addListener(rebuildContextMenus);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.speed_dial_data) {
    rebuildContextMenus();
  }
});

// Обработка выбора категории в контекстном меню
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!String(info.menuItemId).startsWith(CONTEXT_MENU_PREFIX)) return;

  const pageId = String(info.menuItemId).slice(CONTEXT_MENU_PREFIX.length);
  // Если кликнули по ссылке — берём адрес ссылки, иначе — адрес открытой вкладки
  const targetUrl = info.linkUrl || info.pageUrl || (tab ? tab.url : '');
  if (!targetUrl || !targetUrl.startsWith('http')) return;

  let title = '';
  if (info.linkUrl) {
    try {
      title = (info.selectionText && info.selectionText.trim()) || new URL(targetUrl).hostname;
    } catch {
      title = targetUrl;
    }
  } else {
    title = (tab && tab.title) ? tab.title.trim() : targetUrl;
  }

  await handleAddFromPopup({ title, url: targetUrl, pageId });
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'captureThumbnail') {
    getThumbnailWithFallback(request.url)
      .then(dataUrl => sendResponse({ success: true, dataUrl }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === 'addFromPopup') {
    handleAddFromPopup(request.payload)
      .then(() => sendResponse({ success: true }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }
});

// Масштабирование скриншота целиком по ширине 800px без обрезки
async function compressBlobToDataUrl(blob, targetW = 800) {
  const bitmap = await createImageBitmap(blob);
  const scale = targetW / bitmap.width;
  const targetH = Math.round(bitmap.height * scale);

  const canvas = new OffscreenCanvas(targetW, targetH);
  const ctx = canvas.getContext('2d');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);

  const outBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.90 });
  const buffer = await outBlob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return 'data:image/jpeg;base64,' + btoa(binary);
}

async function fetchImageBlob(imageUrl, timeoutMs = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(imageUrl, { signal: controller.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const blob = await res.blob();
    if (!blob.type.startsWith('image/') || blob.size < 200) {
      throw new Error('Invalid image');
    }
    return blob;
  } finally {
    clearTimeout(timer);
  }
}

// Источник 1: image.thum.io (правильный синтаксис без несуществующих параметров)
async function tryThumIo(siteUrl) {
  const host = 'image.' + 'thum.io';
  const apiUrl = 'https://' + host + '/get/width/1280/crop/800/wait/4/noanimate/' + siteUrl;
  const blob = await fetchImageBlob(apiUrl, 15000);
  return await compressBlobToDataUrl(blob);
}

// Источник 2: api.microlink.io
async function tryMicrolink(siteUrl) {
  const host = 'api.' + 'microlink.io';
  const apiUrl = 'https://' + host + '/?url=' + encodeURIComponent(siteUrl) + '&screenshot=true&viewport.width=1280&viewport.height=800&waitFor=4000&meta=false&embed=screenshot.url';
  const blob = await fetchImageBlob(apiUrl, 15000);
  return await compressBlobToDataUrl(blob);
}

// Источник 3: Крупный логотип по центру (если оба сервиса недоступны)
async function createBrandCardFallback(siteUrl) {
  const domain = new URL(siteUrl).hostname;
  const host = 'www.' + 'google.com';
  const iconUrl = 'https://' + host + '/s2/favicons?domain=' + encodeURIComponent(domain) + '&sz=128';
  const blob = await fetchImageBlob(iconUrl, 6000);
  const bitmap = await createImageBitmap(blob);

  const canvas = new OffscreenCanvas(800, 500);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e9ecef';
  ctx.fillRect(0, 0, 800, 500);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 336, 186, 128, 128);

  const outBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
  const buffer = await outBlob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return 'data:image/jpeg;base64,' + btoa(binary);
}

async function getThumbnailWithFallback(siteUrl) {
  try {
    return await tryThumIo(siteUrl);
  } catch (e1) {
    console.warn('thum.io fallback:', e1.message);
    try {
      return await tryMicrolink(siteUrl);
    } catch (e2) {
      console.warn('microlink fallback:', e2.message);
      return await createBrandCardFallback(siteUrl);
    }
  }
}

async function handleAddFromPopup({ title, url, pageId }) {
  let thumb = '';
  try {
    thumb = await getThumbnailWithFallback(url);
  } catch (e) {
    console.warn('Popup thumb error:', e.message);
  }

  const res = await chrome.storage.local.get(['speed_dial_data']);
  const appData = res.speed_dial_data || {
    pages: new Array({ id: 'home', title: 'Главная', tiles: new Array() }),
    settings: {}
  };
  const page = appData.pages.find(p => p.id === pageId);

  if (page) {
    page.tiles.push({ title, url, thumb });
    await chrome.storage.local.set({ speed_dial_data: appData });
  }
}

const GITHUB_OWNER = 'ВАШ_ЛОГИН';
const GITHUB_REPO = 'JumpMatrix';

function isNewerVer(remoteVer, localVer) {
  const r = String(remoteVer).replace(/^v/i, '').split('.').map(Number);
  const l = String(localVer).replace(/^v/i, '').split('.').map(Number);
  for (let i = 0; i < Math.max(r.length, l.length); i++) {
    if ((r[i] || 0) > (l[i] || 0)) return true;
    if ((r[i] || 0) < (l[i] || 0)) return false;
  }
  return false;
}

async function checkUpdatesOnStartup() {
  if (!GITHUB_OWNER || GITHUB_OWNER === 'PerlenForm') return;
  try {
    const currentVer = chrome.runtime.getManifest().version;
    const apiHost = 'api.' + 'github.com';
    let latestVer = '';

    const res = await fetch('https://' + apiHost + '/repos/' + GITHUB_OWNER + '/' + GITHUB_REPO + '/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' }
    });

    if (res.ok) {
      const release = await res.json();
      latestVer = String(release.tag_name || '').replace(/^v/i, '');
    } else {
      const rawHost = 'raw.' + 'githubusercontent.com';
      const rawRes = await fetch('https://' + rawHost + '/' + GITHUB_OWNER + '/' + GITHUB_REPO + '/main/manifest.json?t=' + Date.now());
      if (rawRes.ok) {
        const m = await rawRes.json();
        latestVer = String(m.version || '').replace(/^v/i, '');
      }
    }

    const hasUpdate = Boolean(latestVer && isNewerVer(latestVer, currentVer));
    await chrome.storage.local.set({
      jm_update_state: { lastCheck: Date.now(), latestVer: hasUpdate ? latestVer : '' }
    });
  } catch {}
}

