(function(root, factory) {
 const api = factory();
 if (typeof module === 'object' && module.exports) module.exports = api;
 else root.OtAIProviders = api;
})(globalThis, function() {
 'use strict';
 const STORAGE_KEY = 'otkos31-ai-providers-v1';
 const defaultProvider = Object.freeze({id:'chatgpt', name:'ChatGPT', url:'https://chatgpt.com/'});

 function providerName(raw) {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (!name || name.length > 100 || /[\u0000-\u001f\u007f]/.test(name)) {
   throw Error('Введите название ИИ длиной от 1 до 100 символов.');
  }
  return name;
 }

 function localHost(host) {
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
  if (host.startsWith('[')) return host === '[::1]' || /^\[(?:f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):/.test(host);
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(host)) return false;
  const [a,b] = host.split('.').map(Number);
  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
 }

 const locale = /^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,3}$/i;
 const chatOptions = new Map([
  ['model', /^[a-z0-9][a-z0-9_.:/-]{0,159}$/i],
  ['lang', locale], ['locale', locale], ['language', locale],
  ['temporary-chat', /^(true|false)$/]
 ]);
 function checkChatOptions(params) {
  const seen = new Set();
  for (const [key, value] of params) {
   if (seen.has(key) || !chatOptions.get(key)?.test(value)) {
    throw Error('В ссылке разрешены только параметры модели, языка и временного чата.');
   }
   seen.add(key);
  }
 }

 function providerUrl(raw) {
  if (typeof raw !== 'string') throw Error('Укажите адрес чата или оставьте поле пустым.');
  const value = raw.trim();
  if (!value) return '';
  if (!/^https?:\/\//i.test(value) || /[\s\\\u0000-\u001f\u007f]/.test(value)) {
   throw Error('Укажите полный адрес чата без пробелов.');
  }
  let url;
  try { url = new URL(value); } catch { throw Error('Проверьте адрес чата.'); }
  if (url.username || url.password) throw Error('Используйте адрес без логина и пароля.');
  if (url.protocol === 'http:' && !localHost(url.hostname)) throw Error('Для внешнего чата требуется HTTPS.');
  checkChatOptions(url.searchParams);
  if (url.hash) {
   const route = /^#\/(?:chat(?:\/new)?|chats|new|home)?\/?(?:\?([^#]*))?$/.exec(url.hash);
   if (!route) throw Error('Используйте ссылку на начальную страницу чата.');
   if (route[1]) checkChatOptions(new URLSearchParams(route[1]));
  }
  return url.href;
 }

 function load(storage) {
  const state = {providers:[defaultProvider], selectedId:defaultProvider.id};
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null) return state;
  const saved = JSON.parse(raw);
  if (saved?.version !== 1 || !Array.isArray(saved.custom)) throw Error();
  const names = new Set([defaultProvider.name.toLowerCase()]), urls = new Set([defaultProvider.url]);
  saved.custom.forEach((row, i) => {
   const name = providerName(row?.name), url = providerUrl(row?.url);
   if (names.has(name.toLowerCase()) || (url && urls.has(url))) throw Error();
   names.add(name.toLowerCase());
   if (url) urls.add(url);
   state.providers.push({id:'custom-' + (i + 1), name, url});
  });
  if (!state.providers.some(p => p.id === saved.selectedId)) throw Error();
  state.selectedId = saved.selectedId;
  return state;
 }

 function read(storage) {
  try { return load(storage); } catch { return {providers:[defaultProvider], selectedId:defaultProvider.id}; }
 }

 function writableState(storage) {
  try { return load(storage); } catch { throw Error('Не удалось прочитать сохранённые настройки ИИ.'); }
 }

 function save(storage, state, selectedId) {
  const custom = state.providers.slice(1).map(({name,url}) => ({name,url}));
  try { storage.setItem(STORAGE_KEY, JSON.stringify({version:1, custom, selectedId})); }
  catch { throw Error('Не удалось сохранить настройки ИИ на устройстве.'); }
  return {providers:state.providers, selectedId};
 }

 function select(storage, id) {
  const state = writableState(storage);
  if (!state.providers.some(p => p.id === id)) throw Error('Выберите ИИ из списка.');
  return id === state.selectedId ? state : save(storage, state, id);
 }

 function add(storage, rawName, rawUrl = '') {
  const name = providerName(rawName), url = providerUrl(rawUrl);
  const state = writableState(storage);
  const sameName = state.providers.find(p => p.name.toLowerCase() === name.toLowerCase());
  if (sameName && sameName.url !== url) throw Error('Это название занято. Укажите другое название ИИ.');
  const existing = sameName || (url && state.providers.find(p => p.url === url));
  if (existing) return existing.id === state.selectedId ? state : save(storage, state, existing.id);
  const id = 'custom-' + state.providers.length;
  state.providers.push({id, name, url});
  return save(storage, state, id);
 }
 return Object.freeze({STORAGE_KEY, read, select, add});
});
