const LOCALE_CACHE = {};

async function loadLocale(lang = 'ru') {
  if (LOCALE_CACHE[lang]) return LOCALE_CACHE[lang];
  try {
    const url = chrome.runtime.getURL('locales/' + lang + '.json');
    const res = await fetch(url);
    if (!res.ok) throw new Error('Locale not found');
    LOCALE_CACHE[lang] = await res.json();
    return LOCALE_CACHE[lang];
  } catch (err) {
    console.warn('Locale load error:', err);
    if (lang !== 'ru') return loadLocale('ru');
    return {};
  }
}

function t(key, lang = 'ru', params = {}) {
  const dict = LOCALE_CACHE[lang] || LOCALE_CACHE.ru || {};
  let str = dict[key] || (LOCALE_CACHE.ru && LOCALE_CACHE.ru[key]) || key;
  for (const [k, v] of Object.entries(params)) {
    str = str.replace('{' + k + '}', v);
  }
  return str;
}

/*async function applyStaticTranslations(lang = 'ru') {
  await loadLocale('ru');
  await loadLocale(lang);

  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n, lang);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.dataset.i18nPlaceholder, lang);
  });
}
*/
async function applyStaticTranslations(lang = 'ru') {
  await loadLocale('ru');
  await loadLocale(lang);

  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n, lang);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.dataset.i18nPlaceholder, lang);
  });
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    el.title = t(el.dataset.i18nTitle, lang);
  });
}
