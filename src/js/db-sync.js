const IDB_NAME = 'JumpMatrixFileDB';
const IDB_STORE = 'handles';
const HANDLE_KEY = 'dataFileHandle';

function openHandleDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getSavedFileHandle() {
  try {
    const db = await openHandleDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(HANDLE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function setSavedFileHandle(handle) {
  try {
    const db = await openHandleDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      if (handle) tx.objectStore(IDB_STORE).put(handle, HANDLE_KEY);
      else tx.objectStore(IDB_STORE).delete(HANDLE_KEY);
      tx.oncomplete = () => resolve();
    });
  } catch {}
}

async function writeDataToLinkedFile(dataObj) {
  const handle = await getSavedFileHandle();
  if (!handle) return false;

  try {
    const perm = await handle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') return false;

    const writable = await handle.createWritable();
    await writable.write(JSON.stringify(dataObj, null, 2));
    await writable.close();
    return true;
  } catch (err) {
    console.warn('Ошибка автозаписи в файл:', err.message);
    return false;
  }
}

async function readDataFromLinkedFile() {
  const handle = await getSavedFileHandle();
  if (!handle) return null;

  try {
    // Проверяем разрешение без requestPermission (оно разрешено только по клику)
    const perm = await handle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') return null;

    const file = await handle.getFile();
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (parsed && Array.isArray(parsed.pages)) {
      return parsed;
    }
    return null;
  } catch (err) {
    console.warn('Ошибка чтения файла базы данных:', err.message);
    return null;
  }
}

async function linkLocalDatabaseFile() {
  if (!window.showSaveFilePicker) {
    alert('Ваш браузер не поддерживает прямую привязку файлов.');
    return null;
  }

  try {
    const handle = await window.showSaveFilePicker({
      suggestedName: 'jumpmatrix-data.json',
      types: [{
        description: 'JumpMatrix Database (JSON)',
        accept: { 'application/json': ['.json'] }
      }]
    });

    await setSavedFileHandle(handle);

    const existingFile = await handle.getFile();
    if (existingFile.size > 10) {
      try {
        const parsed = JSON.parse(await existingFile.text());
        if (parsed && Array.isArray(parsed.pages)) {
          appData = { settings: { ...defaultData.settings, ...(parsed.settings || {}) }, pages: parsed.pages };
          await chrome.storage.local.set({ speed_dial_data: appData });
          return handle.name;
        }
      } catch {}
    }

    await writeDataToLinkedFile(appData);
    return handle.name;
  } catch (err) {
    if (err.name !== 'AbortError') console.error(err);
    return null;
  }
}
