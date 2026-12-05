(function (root) {
 'use strict';

 function open({orders, buildTask, sections, labels, storage, response}) {
  const existing = document.querySelector('dialog.ot-ai-handoff[open]');
  if (existing) { existing.focus(); return; }

  const dialog = document.createElement('dialog');
  dialog.className = 'ot-ai-handoff';
  dialog.setAttribute('aria-label', 'ОТКОС31 AI');
  const body = document.createElement('div');
  body.className = 'ot-ai-body';
  dialog.append(body);

  function add(tag, text, parent = body) {
   const node = document.createElement(tag);
   if (text) node.textContent = text;
   parent.append(node);
   return node;
  }
  function button(text, parent) {
   const node = add('button', text, parent);
   node.type = 'button';
   return node;
  }
  function input(tag, label, parent) {
   return add(tag, '', add('label', label, parent));
  }

  add('h2', 'ОТКОС31 AI');
  const order = input('select', 'Заказ');
  for (const item of orders) order.add(new Option(item.name, String(item.id)));
  const fieldset = add('fieldset');
  add('legend', 'Разделы задания', fieldset);
  const fields = add('div', '', fieldset);
  fields.className = 'ot-ai-checks';
  const checks = sections.map(key => {
   const label = add('label', '', fields), check = add('input', '', label);
   check.type = 'checkbox';
   check.checked = true;
   check.value = key;
   label.append(document.createTextNode(labels[key]));
   return check;
  });
  const generate = button('Подготовить задание', body);
  const output = input('textarea', 'Предпросмотр задания');
  output.readOnly = true;
  output.rows = 7;

  const transfers = add('div');
  transfers.className = 'ot-ai-actions';
  const copy = button('Скопировать задание', transfers);
  const download = button('Скачать JSON', transfers);
  const status = add('p');
  status.setAttribute('role', 'status');
  const providers = root.OtAIProviders;
  const providerSelect = input('select', 'ИИ для передачи');
  const settings = add('details');
  add('summary', 'Добавить ИИ', settings);
  const form = add('form', '', settings);
  form.className = 'ot-ai-provider-form';
  const nameInput = input('input', 'Название ИИ', form);
  nameInput.required = true;
  const urlInput = input('input', 'Адрес чата (необязательно)', form);
  urlInput.type = 'url';
  urlInput.autocomplete = 'off';
  urlInput.placeholder = 'https://…';
  add('small', 'Для локальной модели адрес можно оставить пустым.', form);
  const save = add('button', 'Сохранить ИИ', form);
  save.type = 'submit';
  const targetActions = add('div');
  targetActions.className = 'ot-ai-actions';
  const chat = add('a', 'Открыть чат', targetActions);
  chat.target = '_blank';
  chat.rel = 'noopener noreferrer';
  chat.referrerPolicy = 'no-referrer';
  const note = add('p');
  if (response) root.OtUAResponseUI.mount({body,add,button,input,order,dialog,api:response});
  const close = button('Закрыть', body);

  let reviewed = '';
  let providerState = providers.read(storage);
  let generation = 0;

  function updateActions() {
   const provider = providerState.providers.find(item => item.id === providerState.selectedId);
   generate.disabled = !order.value || !checks.some(check => check.checked);
   copy.disabled = download.disabled = !reviewed;
   chat.hidden = !reviewed || !provider?.url;
   if (chat.hidden) chat.removeAttribute('href');
   else chat.href = provider.url;
   note.textContent = provider?.url
    ? 'После проверки скопируйте задание или скачайте JSON. Вставьте текст или прикрепите файл в выбранном чате.'
    : 'Вставьте скопированное задание в локальную модель или откройте в ней файл JSON.';
  }
  function showProviders(next) {
   providerState = next;
   providerSelect.replaceChildren();
   for (const provider of next.providers) providerSelect.add(new Option(provider.name, provider.id));
   providerSelect.value = next.selectedId;
   updateActions();
  }
  function reset(message = '') {
   generation++;
   reviewed = '';
   output.value = '';
   status.textContent = message;
   updateActions();
  }
  function serialize() {
   const chosen = checks.filter(check => check.checked).map(check => check.value);
   return JSON.stringify(buildTask(order.value, chosen), null, 2);
  }
  function verified() {
   if (!reviewed) return false;
   try {
    if (serialize() === reviewed) return true;
    reset('Данные заказа изменились. Подготовьте задание ещё раз.');
   } catch (error) {
    reset(error.message);
   }
   return false;
  }

  showProviders(providerState);
  order.onchange = () => reset();
  fields.onchange = () => reset();
  if (!orders.length) status.textContent = 'Для задания нужен заказ с доступной карточкой.';
  generate.onclick = () => {
   reset();
   try {
    reviewed = serialize();
    output.value = reviewed;
    status.textContent = 'Проверьте содержимое задания перед передачей.';
    updateActions();
   } catch (error) { reset(error.message); }
  };
  copy.onclick = async () => {
   if (!verified()) return;
   const pending = generation;
   try {
    await navigator.clipboard.writeText(reviewed);
    if (pending === generation) status.textContent = 'Задание скопировано.';
   } catch {
    if (pending !== generation) return;
    output.focus();
    output.select();
    output.setSelectionRange(0, output.value.length);
    status.textContent = 'Выделенный текст можно скопировать вручную.';
   }
  };
  download.onclick = () => {
   if (!verified()) return;
   const href = URL.createObjectURL(new Blob([reviewed], {type:'application/json'}));
   const link = add('a', '', dialog);
   link.href = href;
   link.download = 'otkos31-ai-task.json';
   link.click();
   link.remove();
   setTimeout(() => URL.revokeObjectURL(href), 1000);
  };
  providerSelect.onchange = () => {
   try {
    showProviders(providers.select(storage, providerSelect.value));
    status.textContent = '';
   } catch (error) {
    showProviders(providers.read(storage));
    status.textContent = error.message;
   }
  };
  form.onsubmit = event => {
   event.preventDefault();
   try {
    showProviders(providers.add(storage, nameInput.value, urlInput.value));
    form.reset();
    settings.open = false;
    providerSelect.focus();
    status.textContent = 'ИИ сохранён и выбран.';
   } catch (error) { status.textContent = error.message; }
  };
  chat.onclick = event => {
   if (!verified()) event.preventDefault();
  };
  close.onclick = () => dialog.close();
  dialog.onclose = () => {
   generation++;
   dialog.remove();
  };
  document.body.append(dialog);
  dialog.showModal();
 }
 root.OtAIHandoff = Object.freeze({open});
})(globalThis);
