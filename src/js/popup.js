let appData = { pages: [], settings: { lang: 'ru' } };

function getLang() {
  return appData.settings?.lang || 'ru';
}

function normalizeUrl(rawUrl) {
  let clean = rawUrl.trim();
  if (clean && !/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(clean)) clean = 'https://' + clean;
  return clean;
}

function getCategorySelect() {
  return document.getElementById('category-select') || document.querySelector('select');
}

function renderSelect(selectedId = null) {
  const select = getCategorySelect();
  if (!select) return;

  select.innerHTML = '';
  appData.pages.forEach(page => {
    const opt = document.createElement('option');
    opt.value = page.id;
    opt.textContent = page.title;
    if (selectedId && page.id === selectedId) opt.selected = true;
    select.appendChild(opt);
  });
}

async function initPopup() {
  try {
    const res = await chrome.storage.local.get(['speed_dial_data', 'jm_last_active_page']);
    if (res.speed_dial_data && Array.isArray(res.speed_dial_data.pages) && res.speed_dial_data.pages.length > 0) {
      appData = res.speed_dial_data;
    } else {
      appData = {
        pages: [{ id: 'home', title: 'Главная', tiles: [] }],
        settings: res.speed_dial_data?.settings || { lang: 'ru' }
      };
      await chrome.storage.local.set({ speed_dial_data: appData });
    }

    // Выбираем текущую активную категорию из новой вкладки по умолчанию
    const defaultSelected = res.jm_last_active_page || appData.pages[0].id;
    renderSelect(defaultSelected);

    if (typeof applyStaticTranslations === 'function') {
      await applyStaticTranslations(getLang());
      renderSelect(defaultSelected); // повторно на случай сброса при переводе
    }

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      const inputs = document.querySelectorAll('input[type="text"], input[type="url"], input:not([type])');
      const titleInput = document.getElementById('site-title') || inputs[0];
      const urlInput = document.getElementById('site-url') || inputs[1];
      if (titleInput) titleInput.value = tab.title || '';
      if (urlInput) urlInput.value = tab.url || '';
    }
  } catch (err) {
    const statusEl = document.getElementById('status-msg');
    if (statusEl) statusEl.textContent = 'Ошибка: ' + err.message;
  }
}

function setupPopup() {
  initPopup();

  const forms = document.querySelectorAll('form');
  const addSiteForm = document.getElementById('popup-add-site') || forms[0];
  if (addSiteForm) {
    addSiteForm.onsubmit = (e) => {
      e.preventDefault();
      const lang = getLang();
      const btn = addSiteForm.querySelector('button[type="submit"], button');
      if (btn) {
        btn.disabled = true;
        btn.textContent = typeof t === 'function' ? t('popupCreatingThumb', lang) : 'Создание миниатюры...';
      }

      const inputs = addSiteForm.querySelectorAll('input[type="text"], input[type="url"], input:not([type])');
      const titleInput = document.getElementById('site-title') || inputs[0];
      const urlInput = document.getElementById('site-url') || inputs[1];
      const select = getCategorySelect();
      const faviconCheckbox = document.getElementById('use-favicon-mode') || addSiteForm.querySelector('input[type="checkbox"]');

      const payload = {
        title: titleInput ? titleInput.value.trim() : '',
        url: normalizeUrl(urlInput ? urlInput.value : ''),
        pageId: select ? select.value : 'home',
        useFavicon: faviconCheckbox ? faviconCheckbox.checked : false
      };

      chrome.runtime.sendMessage({ action: 'addFromPopup', payload }, () => {
        const statusEl = document.getElementById('status-msg');
        if (statusEl) {
          statusEl.textContent = typeof t === 'function' ? t('popupSaved', lang) : 'Сохранено!';
        }
        setTimeout(() => window.close(), 700);
      });
    };
  }

  const addPageForm = document.getElementById('popup-add-page') || forms[1];
  if (addPageForm) {
    addPageForm.onsubmit = async (e) => {
      e.preventDefault();
      const input = document.getElementById('new-page-title') || addPageForm.querySelector('input');
      const title = input ? input.value.trim() : '';
      if (!title) return;

      const newPage = { id: 'page_' + Date.now(), title, tiles: [] };
      appData.pages.push(newPage);
      await chrome.storage.local.set({ speed_dial_data: appData });

      if (input) input.value = '';
      const details = document.getElementById('popup-new-page-details') || document.querySelector('details');
      if (details) details.removeAttribute('open');

      renderSelect(newPage.id);

      const statusEl = document.getElementById('status-msg');
      if (statusEl) {
        statusEl.textContent = typeof t === 'function' ? t('popupCatCreated', getLang()) : 'Категория создана!';
      }
    };
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setupPopup);
} else {
  setupPopup();
}
