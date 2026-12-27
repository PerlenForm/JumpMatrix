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
