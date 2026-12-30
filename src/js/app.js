const defaultData = {
  settings: { lang: 'ru', columns: 'auto', cardWidth: 240, thumbHeight: 150, gridGap: 20, fontScale: 100, theme: 'light', bgImage: '' },
  pages: [
    {
      id: 'home',
      title: 'Главная',
      tiles: [
        { title: 'Google', url: 'https://www.google.com', thumb: '' },
        { title: 'YouTube', url: 'https://www.youtube.com', thumb: '' },
        { title: 'GitHub', url: 'https://github.com', thumb: '' }
      ]
    }
  ]
};

let appData = defaultData;
let activePageId = 'home';
let searchQuery = '';
let dragType = null;
let dragSourceIndex = null;
let editingContext = null;
let editingGroupId = null;
let isBulkUpdating = false;

const categoriesNav = document.getElementById('categories-nav');
const tilesGrid = document.getElementById('tiles-grid');
const dialView = document.getElementById('dial-view');
const settingsView = document.getElementById('settings-view');
const statusBar = document.getElementById('status-bar');
const searchInput = document.getElementById('search-input');
const searchHeader = document.getElementById('search-header');
const dialToolbar = document.getElementById('dial-toolbar');
const editModal = document.getElementById('edit-modal');

function getLang() { return appData.settings.lang || 'ru'; }

function normalizeUrl(rawUrl) {
  let clean = rawUrl.trim();
  if (clean && !/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(clean)) clean = 'https://' + clean;
  return clean;
}

//async function saveData() { await chrome.storage.local.set({ speed_dial_data: appData }); }

//async function loadData() {
//  const result = await chrome.storage.local.get(['speed_dial_data', 'jm_last_active_page']);
//  if (result.speed_dial_data && Array.isArray(result.speed_dial_data.pages)) {
//    appData = {
//      settings: { ...defaultData.settings, ...(result.speed_dial_data.settings || {}) },
//      pages: result.speed_dial_data.pages
//    };
//  } else {
//    await saveData();
//  }

  // Восстанавливаем последнюю открытую категорию, если она ещё существует
//  if (result.jm_last_active_page && appData.pages.some(p => p.id === result.jm_last_active_page)) {
//    activePageId = result.jm_last_active_page;
//  } else if (!appData.pages.some(p => p.id === activePageId)) {
//    activePageId = appData.pages.at(0).id;
//  }

//  await applyStaticTranslations(getLang());
//  applySettingsToDOM();
//  showDialView();
//}

async function saveData() {
  await chrome.storage.local.set({ speed_dial_data: appData });
}

async function loadData() {
  const result = await chrome.storage.local.get(['speed_dial_data', 'jm_last_active_page']);

  if (result.speed_dial_data && Array.isArray(result.speed_dial_data.pages)) {
    appData = {
      settings: { ...defaultData.settings, ...(result.speed_dial_data.settings || {}) },
      pages: result.speed_dial_data.pages
    };
  } else {
    await saveData();
  }

  // Восстанавливаем последнюю открытую категорию
  if (result.jm_last_active_page && appData.pages.some(p => p.id === result.jm_last_active_page)) {
    activePageId = result.jm_last_active_page;
  } else if (!appData.pages.some(p => p.id === activePageId)) {
    activePageId = appData.pages.at(0).id;
  }

  await applyStaticTranslations(getLang());
  applySettingsToDOM();
  showDialView();
}


async function updateSingleThumbnail(tile) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ action: 'captureThumbnail', url: tile.url }, async (res) => {
      if (res && res.success && res.dataUrl) { tile.thumb = res.dataUrl; await saveData(); resolve(true); }
      else resolve(false);
    });
  });
}

function renderCategories() {
  categoriesNav.innerHTML = '';
  appData.pages.forEach((page, index) => {
    const btn = document.createElement('button');
    btn.className = 'category-btn';
    btn.textContent = page.title;
    btn.draggable = true;
    if (page.id === activePageId && !searchQuery) btn.classList.add('active');

        btn.onclick = async () => {
      searchQuery = '';
      searchInput.value = '';
      activePageId = page.id;
      await chrome.storage.local.set({ jm_last_active_page: activePageId });
      showDialView();
    };

	btn.ondragstart = (e) => { dragType = 'category'; dragSourceIndex = index; e.dataTransfer.effectAllowed = 'move'; };
    btn.ondragover = (e) => { e.preventDefault(); btn.classList.add('drag-over'); };
    btn.ondragleave = () => btn.classList.remove('drag-over');
    btn.ondrop = async (e) => {
      e.preventDefault();
      btn.classList.remove('drag-over');
      if (dragType === 'category' && dragSourceIndex !== null && dragSourceIndex !== index) {
        const moved = appData.pages.splice(dragSourceIndex, 1);
        appData.pages.splice(index, 0, moved.at(0));
        await saveData();
        renderCategories();
        renderSettingsGroups();
      }
      if (dragType === 'tile' && dragSourceIndex !== null && page.id !== activePageId && !searchQuery) {
        const curPage = appData.pages.find(p => p.id === activePageId);
        if (curPage) {
          const moved = curPage.tiles.splice(dragSourceIndex, 1);
          page.tiles.push(moved.at(0));
          await saveData();
          renderTiles();
        }
      }
      dragType = null;
    };
    categoriesNav.appendChild(btn);
  });
}

function showDialView() {
  editingGroupId = null;
  settingsView.classList.add('hidden');
  dialView.classList.remove('hidden');
  renderCategories();
  renderTiles();
}

function createTileElement(tile, tileIndex, pageObj, isSearchResult = false) {
  const lang = getLang();
  const faviconUrl = chrome.runtime.getURL('/_favicon/?pageUrl=' + encodeURIComponent(tile.url) + '&size=32');

  const card = document.createElement('a');
  card.className = 'tile';
  card.href = tile.url;
  card.draggable = !isSearchResult;

  const actionsDiv = document.createElement('div');
  actionsDiv.className = 'tile-actions';

  const editBtn = document.createElement('button');
  editBtn.className = 'tile-icon-btn';
  editBtn.textContent = '✏️';

  const refreshBtn = document.createElement('button');
  refreshBtn.className = 'tile-icon-btn';
  refreshBtn.textContent = '🔄';

  const delBtn = document.createElement('button');
  delBtn.className = 'tile-icon-btn del';
  delBtn.textContent = '✕';

  actionsDiv.append(editBtn, refreshBtn, delBtn);

  const thumbWrapper = document.createElement('div');
  thumbWrapper.className = 'tile-thumb-wrapper';

  if (tile.thumb) {
    const img = document.createElement('img');
    img.className = 'tile-thumb';
    img.src = tile.thumb;
    thumbWrapper.appendChild(img);
  } else {
    const ph = document.createElement('div');
    ph.className = 'tile-placeholder';
    ph.innerHTML = t('noThumb', lang) + '<br><small>' + t('noThumbHint', lang) + '</small>';
    thumbWrapper.appendChild(ph);
  }

  const footerDiv = document.createElement('div');
  footerDiv.className = 'tile-footer';
  footerDiv.innerHTML = '<img class="tile-favicon" src="' + faviconUrl + '"><span class="tile-title"></span>';
  footerDiv.querySelector('.tile-title').textContent = tile.title;

  if (isSearchResult) {
    const badge = document.createElement('span');
    badge.className = 'tile-badge';
    badge.textContent = pageObj.title;
    footerDiv.appendChild(badge);
  }

  card.append(actionsDiv, thumbWrapper, footerDiv);

  if (!isSearchResult) {
    card.ondragstart = (e) => { dragType = 'tile'; dragSourceIndex = tileIndex; card.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; };
    card.ondragend = () => { card.classList.remove('dragging'); document.querySelectorAll('.tile').forEach(el => el.classList.remove('drag-over')); };
    card.ondragover = (e) => { e.preventDefault(); if (dragType === 'tile' && dragSourceIndex !== tileIndex) card.classList.add('drag-over'); };
    card.ondragleave = () => card.classList.remove('drag-over');
    card.ondrop = async (e) => {
      e.preventDefault();
      card.classList.remove('drag-over');
      if (dragType === 'tile' && dragSourceIndex !== null && dragSourceIndex !== tileIndex) {
        const moved = pageObj.tiles.splice(dragSourceIndex, 1);
        pageObj.tiles.splice(tileIndex, 0, moved.at(0));
        await saveData();
        renderTiles();
      }
      dragType = null;
    };
  }

  editBtn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    editingContext = { pageId: pageObj.id, tileIndex };
    document.getElementById('edit-tile-title').value = tile.title;
    document.getElementById('edit-tile-url').value = tile.url;
    editModal.showModal();
  };

  refreshBtn.onclick = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    showStatus(t('creatingThumb', lang, { title: tile.title }));
    const ok = await updateSingleThumbnail(tile);
    if (!ok) { showStatus(t('thumbError', lang, { title: tile.title })); setTimeout(hideStatus, 4000); }
    else hideStatus();
    renderTiles();
  };

  delBtn.onclick = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (confirm(t('confirmDeleteTile', lang, { title: tile.title }))) {
      pageObj.tiles.splice(tileIndex, 1);
      await saveData();
      renderTiles();
    }
  };

  return card;
}

function renderTiles() {
  tilesGrid.innerHTML = '';
  const lang = getLang();
  const addTilePanel = document.getElementById('add-tile-panel');

  if (searchQuery) {
    if (addTilePanel) addTilePanel.classList.add('hidden');
    searchHeader.classList.remove('hidden');
    const q = searchQuery.toLowerCase();
    let count = 0;

    appData.pages.forEach(page => {
      page.tiles.forEach((tile, idx) => {
        if (tile.title.toLowerCase().includes(q) || tile.url.toLowerCase().includes(q)) {
          tilesGrid.appendChild(createTileElement(tile, idx, page, true));
          count++;
        }
      });
    });

    searchHeader.textContent = count > 0
      ? t('searchFound', lang, { q: searchQuery, n: count })
      : t('searchEmpty', lang, { q: searchQuery });
    return;
  }

  if (addTilePanel) addTilePanel.classList.remove('hidden');
  searchHeader.classList.add('hidden');
  const page = appData.pages.find(p => p.id === activePageId);
  if (page) page.tiles.forEach((tile, idx) => tilesGrid.appendChild(createTileElement(tile, idx, page, false)));
}


function showStatus(text) { statusBar.textContent = text; statusBar.classList.remove('hidden'); }
function hideStatus() { statusBar.classList.add('hidden'); }

searchInput.oninput = (e) => {
  searchQuery = e.target.value.trim();
  if (!settingsView.
classList.contains('hidden')) showDialView();
else { renderCategories(); renderTiles(); }
};
document.getElementById('cancel-edit-btn').onclick = () => editModal.close();
document.getElementById('edit-tile-form').onsubmit = async (e) => {
e.preventDefault();
if (!editingContext) return;
const page = appData.pages.find(p => p.id === editingContext.pageId);
const tile = page ? page.tiles.at(editingContext.tileIndex) : null;
if (tile) {
const newTitle = document.getElementById('edit-tile-title').value.trim();
const newUrl = normalizeUrl(document.getElementById('edit-tile-url').value);
const urlChanged = tile.url !== newUrl;
tile.title = newTitle;
tile.url = newUrl;
await saveData();
editModal.close();
renderTiles();
if (urlChanged) {
showStatus(t('updatingThumb', getLang(), { title: newTitle }));
await updateSingleThumbnail(tile);
hideStatus();
renderTiles();
}
}
};
document.getElementById('refresh-all-thumbs-btn').onclick = async function () {
const initialPage = appData.pages.find(p => p.id === activePageId);
if (!initialPage || initialPage.tiles.length === 0) return;
const total = initialPage.tiles.length;
this.disabled = true;
isBulkUpdating = true;
try {
for (let i = 0; i < total; i++) {
const curPage = appData.pages.find(p => p.id === activePageId);
if (!curPage || !curPage.tiles.at(i)) break;
const tile = curPage.tiles.at(i);
showStatus(t('bulkProgress', getLang(), { cur: i + 1, total, title: tile.title }));
await updateSingleThumbnail(tile);
renderTiles();
if (i < total - 1) await new Promise(r => setTimeout(r, 1500));
}
} finally {
isBulkUpdating = false;
hideStatus();
this.disabled = false;
}
};
const addPagePanel = document.getElementById('add-page-panel');
document.getElementById('toggle-add-page-btn').onclick = () => addPagePanel.classList.toggle('hidden');
document.getElementById('cancel-page-btn').onclick = () => addPagePanel.classList.add('hidden');
document.getElementById('add-page-form').onsubmit = async (e) => {
e.preventDefault();
const input = document.getElementById('page-title');
const newPage = { id: 'page_' + Date.now(), title: input.value.trim(), tiles: new Array() };
  appData.pages.push(newPage);
  activePageId = newPage.id;
  await chrome.storage.local.set({ jm_last_active_page: activePageId });
  searchQuery = '';

searchInput.value = '';
await saveData();
input.value = '';
addPagePanel.classList.add('hidden');
showDialView();
};

document.getElementById('add-tile-form').onsubmit = async (e) => {
e.preventDefault();
const title = document.getElementById('tile-title').value.trim();
const url = normalizeUrl(document.getElementById('tile-url').value);
const page = appData.pages.find(p => p.id === activePageId);
if (page && url) {
isBulkUpdating = true;
try {
const newTile = { title, url, thumb: '' };
page.tiles.push(newTile);
await saveData();
renderTiles();
e.target.reset();
showStatus(t('creatingThumb', getLang(), { title }));
const ok = await updateSingleThumbnail(newTile);
if (!ok) { showStatus(t('addThumbError', getLang())); setTimeout(hideStatus, 4000); }
else hideStatus();
renderTiles();
} finally {
isBulkUpdating = false;
}
}
};
document.getElementById('open-settings-btn').onclick = () => {
if (settingsView.classList.contains('hidden')) {
settingsView.classList.remove('hidden');
renderCategories();
renderSettingsGroups();
} else {
showDialView();
}
};
settingsView.onclick = (e) => { if (e.target === settingsView) showDialView(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !settingsView.classList.contains('hidden') && !editModal.open) showDialView(); });
document.getElementById('back-to-dial-btn').onclick = showDialView;

//chrome.storage.onChanged.addListener(async (changes, area) => {
//	if (isBulkUpdating) return;
//		if (area === 'local' && changes.speed_dial_data) {
//			appData = changes.speed_dial_data.newValue;
//			await applyStaticTranslations(getLang());
//			applySettingsToDOM();
//			renderCategories();
//			renderTiles();
//			if (!settingsView.classList.contains('hidden')) renderSettingsGroups();
//		}
//	});
//

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (isBulkUpdating) return;
  if (area === 'local' && changes.speed_dial_data) {
    appData = changes.speed_dial_data.newValue;
    await applyStaticTranslations(getLang());
    applySettingsToDOM();
    renderCategories();
    renderTiles();
    if (!settingsView.classList.contains('hidden')) renderSettingsGroups();
  }
});

const footerVer = document.getElementById('footer-version');
if (footerVer) footerVer.textContent = 'v' + chrome.runtime.getManifest().version;

initSettingsListeners();
loadData();
