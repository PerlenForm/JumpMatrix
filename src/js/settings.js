function applySettingsToDOM() {
  const { lang, columns, cardWidth, thumbHeight, gridGap, fontScale, theme, bgImage } = appData.settings;
  const currentLang = lang || 'ru';
  const root = document.documentElement;

  const colsSelect = document.getElementById('cols-select');
  Array.from(colsSelect.options).forEach(opt => {
    if (opt.value !== 'auto') opt.textContent = t('colsFixed', currentLang, { n: opt.value });
  });

  root.style.setProperty('--grid-columns', columns === 'auto' ? 'repeat(auto-fill, minmax(' + cardWidth + 'px, 1fr))' : 'repeat(' + columns + ', 1fr)');
  root.style.setProperty('--thumb-height', thumbHeight + 'px');
  root.style.setProperty('--grid-gap', gridGap + 'px');
  root.style.setProperty('--font-scale', (fontScale / 100).toFixed(2));

  document.body.classList.toggle('dark-theme', theme === 'dark');
  document.body.style.backgroundImage = bgImage ? 'url("' + bgImage + '")' : 'none';

  document.getElementById('lang-select').value = currentLang;
  document.getElementById('theme-select').value = theme;
  colsSelect.value = columns;

  const widthRange = document.getElementById('card-width-range');
  widthRange.value = cardWidth;
  widthRange.disabled = columns !== 'auto';
  document.getElementById('card-width-val').textContent = cardWidth;
  document.getElementById('card-height-range').value = thumbHeight;
  document.getElementById('card-height-val').textContent = thumbHeight;
  document.getElementById('grid-gap-range').value = gridGap;
  document.getElementById('grid-gap-val').textContent = gridGap;
  document.getElementById('font-scale-range').value = fontScale;
  document.getElementById('font-scale-val').textContent = fontScale;
  document.getElementById('bg-url-input').value = (bgImage && bgImage.startsWith('http')) ? bgImage : '';
}

function renderSettingsGroups() {
  const listEl = document.getElementById('settings-groups-list');
  if (!listEl) return;
  listEl.innerHTML = '';
  const lang = getLang();

  appData.pages.forEach((page, index) => {
    const li = document.createElement('li');
    li.className = 'group-item';
    li.draggable = editingGroupId !== page.id;

    li.ondragstart = (e) => { dragType = 'settings-group'; dragSourceIndex = index; e.dataTransfer.effectAllowed = 'move'; };
    li.ondragover = (e) => { e.preventDefault(); };
    li.ondrop = async (e) => {
      e.preventDefault();
      if (dragType === 'settings-group' && dragSourceIndex !== null && dragSourceIndex !== index) {
        const moved = appData.pages.splice(dragSourceIndex, 1);
        appData.pages.splice(index, 0, moved.at(0));
        await saveData();
        renderCategories();
        renderSettingsGroups();
      }
      dragType = null;
    };

    const handle = document.createElement('span');
    handle.className = 'group-drag-handle';
    handle.textContent = '☰';

    if (editingGroupId === page.id) {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'group-edit-input';
      input.value = page.title;

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'btn primary small';
      saveBtn.textContent = '✓';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn small';
      cancelBtn.textContent = '✕';

      const controls = document.createElement('div');
      controls.className = 'group-controls';
      controls.append(saveBtn, cancelBtn);
      li.append(handle, input, controls);

      const saveRename = async () => {
        if (input.value.trim()) { page.title = input.value.trim(); await saveData(); }
        editingGroupId = null;
        renderCategories();
        renderSettingsGroups();
      };
      saveBtn.onclick = saveRename;
      cancelBtn.onclick = () => { editingGroupId = null; renderSettingsGroups(); };
      input.onkeydown = (e) => { if (e.key === 'Enter') saveRename(); };
    } else {
      const info = document.createElement('div');
      info.className = 'group-info';
      info.innerHTML = '<span class="group-name"></span><span class="group-count"></span>';
      info.querySelector('.group-name').textContent = page.title;
      info.querySelector('.group-count').textContent = t('itemsCount', lang, { n: page.tiles.length });

      const controls = document.createElement('div');
      controls.className = 'group-controls';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'btn small';
      upBtn.textContent = '↑';
      upBtn.disabled = index === 0;
      upBtn.onclick = async () => {
        const moved = appData.pages.splice(index, 1);
        appData.pages.splice(index - 1, 0, moved.at(0));
        await saveData();
        renderCategories();
        renderSettingsGroups();
      };

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'btn small';
      downBtn.textContent = '↓';
      downBtn.disabled = index === appData.pages.length - 1;
      downBtn.onclick = async () => {
        const moved = appData.pages.splice(index, 1);
        appData.pages.splice(index + 1, 0, moved.at(0));
        await saveData();
        renderCategories();
        renderSettingsGroups();
      };

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn small';
      editBtn.textContent = '✏️';
      editBtn.onclick = () => { editingGroupId = page.id; renderSettingsGroups(); };

      controls.append(upBtn, downBtn, editBtn);

      if (appData.pages.length > 1) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn danger small';
        delBtn.textContent = '🗑️';
        delBtn.onclick = async () => {
          if (confirm(t('confirmDeleteCategory', lang, { title: page.title }))) {
            appData.pages = appData.pages.filter(p => p.id !== page.id);
            if (activePageId === page.id) { activePageId = appData.pages.at(0).id; renderTiles(); }
            await saveData();
            renderCategories();
            renderSettingsGroups();
          }
        };
        controls.appendChild(delBtn);
      }
      li.append(handle, info, controls);
    }
    listEl.appendChild(li);
  });
}

function initSettingsListeners() {
  document.querySelectorAll('.settings-nav-btn').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('.settings-nav-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.settings-tab-panel').forEach(p => p.classList.add('hidden'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.remove('hidden');
      if (btn.dataset.tab === 'tab-groups') renderSettingsGroups();
    };
	
	  // Список файлов из папки image/ вашего расширения
  const PRESET_IMAGES = [
    'image/background/bg01.jpg',
    'image/background/bg02.jpg',
    'image/background/bg03.jpg',
    'image/background/bg04.jpg',
    'image/background/bg05.jpg',
    'image/background/bg06.jpg',
    'image/background/bg07.jpg',
    'image/background/bg08.jpg',
    'image/background/bg09.jpg',
    'image/background/bg10.jpg',
    'image/background/bg11.jpg',
    'image/background/bg12.jpg',
    'image/background/bg13.jpg',
    'image/background/bg14.jpg',
    'image/background/bg15.jpg'
  ];

  const presetContainer = document.getElementById('preset-bg-list');
  if (presetContainer) {
    presetContainer.innerHTML = '';
    PRESET_IMAGES.forEach(relPath => {
      const fullUrl = chrome.runtime.getURL(relPath);
      const item = document.createElement('div');
      item.className = 'preset-bg-item';
      item.style.backgroundImage = 'url("' + fullUrl + '")';
      if (appData.settings.bgImage === fullUrl) {
        item.classList.add('active');
      }

      item.onclick = async () => {
        appData.settings.bgImage = fullUrl;
        applySettingsToDOM();
        await saveData();
        presetContainer.querySelectorAll('.preset-bg-item').forEach(el => el.classList.remove('active'));
        item.classList.add('active');
      };

      presetContainer.appendChild(item);
    });
  }

  });

  document.querySelectorAll('.settings-nav-btn').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('.settings-nav-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.settings-tab-panel').forEach(p => p.classList.add('hidden'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.remove('hidden');
      if (btn.dataset.tab === 'tab-groups') renderSettingsGroups();
    };
  });

  // Вынесено из цикла кнопок навигации, чтобы не выполняться 5 раз подряд
  const PRESET_IMAGES = [
    'image/background/bg01.jpg', 'image/background/bg02.jpg', 'image/background/bg03.jpg',
    'image/background/bg04.jpg', 'image/background/bg05.jpg', 'image/background/bg06.jpg',
    'image/background/bg07.jpg', 'image/background/bg08.jpg', 'image/background/bg09.jpg',
    'image/background/bg10.jpg', 'image/background/bg11.jpg', 'image/background/bg12.jpg',
    'image/background/bg13.jpg', 'image/background/bg14.jpg', 'image/background/bg15.jpg'
  ];

  const presetContainer = document.getElementById('preset-bg-list');
  if (presetContainer) {
    presetContainer.innerHTML = '';
    PRESET_IMAGES.forEach(relPath => {
      const fullUrl = chrome.runtime.getURL(relPath);
      const item = document.createElement('div');
      item.className = 'preset-bg-item';
      item.style.backgroundImage = 'url("' + fullUrl + '")';
      if (appData.settings.bgImage === fullUrl) {
        item.classList.add('active');
      }

      item.onclick = async () => {
        appData.settings.bgImage = fullUrl;
        applySettingsToDOM();
        await saveData();
        presetContainer.querySelectorAll('.preset-bg-item').forEach(el => el.classList.remove('active'));
        item.classList.add('active');
      };

      presetContainer.appendChild(item);
    });
  }

  document.getElementById('settings-add-group-form').onsubmit = async (e) => {
    e.preventDefault();
    const input = document.getElementById('settings-new-group-title');
    if (!input.value.trim()) return;
    appData.pages.push({ id: 'page_' + Date.now(), title: input.value.trim(), tiles: new Array() });
    await saveData();
    input.value = '';
    renderCategories();
    renderSettingsGroups();
  };

  document.getElementById('lang-select').onchange = async (e) => {
    appData.settings.lang = e.target.value;
    await applyStaticTranslations(appData.settings.lang);
    applySettingsToDOM();
    renderTiles();
    renderSettingsGroups();
    await saveData();
  };

  document.getElementById('cols-select').onchange = async (e) => { appData.settings.columns = e.target.value; applySettingsToDOM(); await saveData(); };
  document.getElementById('card-width-range').oninput = async (e) => { appData.settings.cardWidth = Number(e.target.value); applySettingsToDOM(); await saveData(); };
  document.getElementById('card-height-range').oninput = async (e) => { appData.settings.thumbHeight = Number(e.target.value); applySettingsToDOM(); await saveData(); };
  document.getElementById('grid-gap-range').oninput = async (e) => { appData.settings.gridGap = Number(e.target.value); applySettingsToDOM(); await saveData(); };
  document.getElementById('theme-select').onchange = async (e) => { appData.settings.theme = e.target.value; applySettingsToDOM(); await saveData(); };
  document.getElementById('font-scale-range').oninput = async (e) => { appData.settings.fontScale = Number(e.target.value); applySettingsToDOM(); await saveData(); };

  const bgFileInput = document.getElementById('bg-file-input');
  document.getElementById('upload-bg-btn').onclick = () => bgFileInput.click();
  bgFileInput.onchange = (e) => {
    const file = e.target.files.item(0);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = async () => {
        const scale = img.width > 1920 ? 1920 / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        appData.settings.bgImage = canvas.toDataURL('image/jpeg', 0.82);
        applySettingsToDOM();
        await saveData();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    bgFileInput.value = '';
  };

  document.getElementById('bg-url-input').onchange = async (e) => { 
	appData.settings.bgImage = e.target.value.trim(); 
	applySettingsToDOM(); 
	await saveData(); 
	};

 document.getElementById('clear-bg-btn').onclick = async () => {
    if (confirm(t('confirmClearBg', getLang()))) {
      appData.settings.bgImage = '';
      applySettingsToDOM();
      await saveData();
    }
  };


  if (typeof initBackupAndUpdater === 'function') initBackupAndUpdater();
}
