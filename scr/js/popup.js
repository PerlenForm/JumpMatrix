let appData = { pages: new Array(), settings: { lang: 'ru' } };

function getLang() { return appData.settings?.lang || 'ru'; }

function normalizeUrl(rawUrl) {
  let clean = rawUrl.trim();
  if (clean && !/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(clean)) clean = 'https://' + clean;
  return clean;
}

async function initPopup() {
  const res = await chrome.storage.local.get(['speed_dial_data']);
  if (res.speed_dial_data && Array.isArray(res.speed_dial_data.pages)) appData = res.speed_dial_data;
  else appData = { pages: [{ id: 'home', title: 'Главная', tiles: new Array() }], settings: { lang: 'ru' } };

  await applyStaticTranslations(getLang());
  renderSelect();

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    document.getElementById('site-title').value = tab.title || '';
    document.getElementById('site-url').value = tab.url || '';
  }
}

function renderSelect(selectedId = null) {
  const select = document.getElementById('category-select');
  select.innerHTML = '';
  appData.pages.forEach(page => {
    const opt = document.createElement('option');
    opt.value = page.id;
    opt.textContent = page.title;
    if (selectedId && page.id === selectedId) opt.selected = true;
    select.appendChild(opt);
  });
}

document.getElementById('popup-add-site').onsubmit = (e) => {
  e.preventDefault();
  const lang = getLang();
  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = t('popupCreatingThumb', lang);

  const payload = {
    title: document.getElementById('site-title').value.trim(),
    url: normalizeUrl(document.getElementById('site-url').value),
    pageId: document.getElementById('category-select').value
  };

  chrome.runtime.sendMessage({ action: 'addFromPopup', payload }, () => {
    document.getElementById('status-msg').textContent = t('popupSaved', lang);
    setTimeout(() => window.close(), 700);
  });
};

document.getElementById('popup-add-page').onsubmit = async (e) => {
  e.preventDefault();
  const input = document.getElementById('new-page-title');
  const newPage = { id: 'page_' + Date.now(), title: input.value.trim(), tiles: new Array() };
  appData.pages.push(newPage);
  await chrome.storage.local.set({ speed_dial_data: appData });

  input.value = '';
  document.getElementById('popup-new-page-details').removeAttribute('open');
  renderSelect(newPage.id);
  document.getElementById('status-msg').textContent = t('popupCatCreated', getLang());
};

initPopup();
