/* Shared work orders. The owner opens this view explicitly. No background
 * sync, persistent credentials, edits to the local journal or bulk upload. */
(function () {
  'use strict';
  let active;
  const labels = {
    pending: 'Замер', working: 'В работе', waiting: 'Приостановлено',
    ready: 'Ждёт приёмки', accepted: 'Выполнено'
  };
  const allowedId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(id);
  const title = status => Object.hasOwn(labels, status) ? labels[status] : 'Уточните статус';
  const sourceName = value => /^(ai|chat|mcp|assistant|chatgpt)$/i.test(value) ? 'Из чата' :
    /^(app|ui|web|site|pwa|owner|dashboard)$/i.test(value) ? 'Руководитель' : value || 'Предложение';
  const date = value => new Date(value).toLocaleString('ru-RU', {day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'});
  const dimensions = row => [row.height, row.width, row.depth, row.qty].join(' × ');
  function readSizes(input) {
    if (!input.trim()) return [];
    const lines = input.trim().split(/\r?\n/);
    if (lines.length > 100) throw Error('Можно добавить до 100 строк замеров.');
    return lines.map((line, i) => {
      const fields = line.trim().split(/\s*[xх×*]\s*/i);
      if (fields.length !== 4 || fields.some((s,j) => !/^\d+$/.test(s) || +s < 1 || +s > (j === 3 ? 500 : 30000))) {
        throw Error('Проверьте строку ' + (i+1) + '. Нужны три целых размера от 1 до 30 000 мм и количество от 1 до 500.');
      }
      const [height,width,depth,qty] = fields.map(Number);
      return {height,width,depth,qty};
    });
  }
  // Accept only whole sets representable by the four dimensions on screen.
  // Never silently flatten individual depths, segmented or custom shapes.
  function localSizes(db, id) {
    const rows = window.projectMeasurementRows(db, id);
    if (!rows.length) throw Error('Нет замеров для этого заказа.');
    const text = rows.map(r => {
      const parts = r.parts || [];
      if (r.geometry !== 'rectangle' || r.mode === 'custom' || r.measurementKind === 'parts' ||
          parts.length !== 3 || !['Левая','Правая','Верхняя'].every(side =>
            parts.some(p => p.side === side && p.enabled !== false && (!p.geometry || p.geometry === 'straight') &&
              !p.pieces?.length && !p.segments?.length && p.depth === r.depth &&
              p.length === (side === 'Верхняя' ? r.width : r.height)))) {
        throw Error('Есть сложные проёмы или разные глубины. Ничего не перенесено. Уточните задание вручную.');
      }
      return dimensions({height:r.height, width:r.width, depth:r.depth, qty:r.count});
    }).join('\n');
    readSizes(text);
    return text;
  }
  const styles = `
    :host{--bg:#141617;--panel:#222526;--line:#393e40;--fg:#f4f4f4;--muted:#b4bdc1;--gold:#e5b767;--good:#8bd5b4;--warn:#ffa99e;color-scheme:dark}
    :host([light]){--bg:#f4f6f7;--panel:white;--line:#d6dce1;--fg:#18242f;--muted:#556474;--gold:#895500;--good:#126846;--warn:#ab2924;color-scheme:light}
    *{box-sizing:border-box;min-width:0}dialog{border:none;background:var(--bg);color:var(--fg);border-radius:20px;padding:0;width:min(680px,100%);max-width:100%;height:min(92dvh,900px);max-height:100%;font:15px/1.45 system-ui,sans-serif;overflow:hidden;overflow-wrap:anywhere}
    dialog[open]{display:flex;flex-direction:column}dialog::backdrop{background:#08090bc7}
    header{padding:14px 18px 10px;background:var(--panel);border-bottom:1px solid var(--line)}
    main{padding:18px 18px calc(28px + env(safe-area-inset-bottom));overflow:auto;overscroll-behavior:contain}
    .row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.grow{flex:1}
    h1,h2,h3,p{margin:0}h1{font-size:19px}h2{font-size:21px}h3{font-size:16px}
    p,small{display:block;color:var(--muted);font-size:13px;white-space:pre-line}
    .box{display:grid;gap:10px;padding:15px;border-radius:15px;border:1px solid var(--line);background:var(--panel)}
    main>*+*{margin-top:12px}.positive{color:var(--good)}.alert{color:var(--warn)}.gold{color:var(--gold)}
    button,input,select,textarea{padding:11px 13px;font:inherit;min-height:48px;color:inherit;background:var(--panel);border-radius:11px;border:1px solid var(--line)}
    button{cursor:pointer;font-size:14px;font-weight:600;touch-action:manipulation}
    button.primary{background:#e5b767;color:#1c1710;border-color:transparent}
    button.item{width:100%;display:grid;gap:4px;text-align:left;padding:14px;font-size:16px}
    button:hover{border-color:var(--gold)}button:disabled{opacity:.55;cursor:default}
    button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid var(--gold);outline-offset:1px}
    label{display:grid;gap:5px;font-weight:600;font-size:14px}
    input,textarea,select{width:100%;font-weight:400;font-size:16px;background:var(--bg)}
    textarea{resize:vertical;min-height:88px} .body{white-space:pre-wrap}
    #message:empty{display:none}#message{margin-top:5px}
    @media(max-width:520px){dialog{height:100dvh;border-radius:0}header{padding:calc(8px + env(safe-area-inset-top)) 12px 10px}main{padding:12px 12px calc(20px + env(safe-area-inset-bottom))}h1{font-size:17px}header button{padding:8px 10px}.box{padding:12px}}
  `;
  function open() {
    if (active?.open) {active.focus();return;}
    const host = document.createElement('div');
    host.toggleAttribute('light',document.documentElement.dataset.otTheme === 'light');
    const root = host.attachShadow({mode:'open'});
    function add(parent,tag,text='',cls='') {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      el.textContent = text;
      parent.append(el);
      return el;
    }
    function button(parent,text,run,cls='') {
      const el = add(parent,'button',text,cls);
      el.type = 'button';
      el.onclick = () => {try { run(); } catch(e) {message(e.message,true);} };
      return el;
    }
    function field(parent,label,tag='input',limit=1200) {
      const el = add(add(parent,'label',label),tag);
      if (tag !== 'select') el.maxLength = limit;
      return el;
    }
    add(root,'style',styles);
    const dialog = active = add(root,'dialog');
    dialog.setAttribute('aria-labelledby','title');
    const header = add(dialog,'header'), bar = add(header,'div','','row');
    add(bar,'h1','Общие заказы','grow').id = 'title';
    const refresh = button(bar,'Обновить',() => sync(true));
    button(bar,'×',() => dialog.close()).setAttribute('aria-label','Закрыть');
    bar.lastChild.style.minWidth = '48px';
    const status = add(header,'small','Подключение…'), info = add(header,'p');
    info.id = 'message';
    info.setAttribute('role','status');
    const main = add(dialog,'main');
    let snapshot, page = 'list', focusId, timer, reading, writing = false, previous, preview;
    const controller = new AbortController();
    const enabled = !/(^|\.)github\.io\.?$/i.test(location.hostname) &&
      (location.protocol==='https:' || location.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(location.hostname));
    dialog.onclose = () => {
      clearInterval(timer);
      controller.abort();
      host.remove();
      if (active === dialog) active = null;
    };
    document.body.append(host);
    dialog.showModal();
    function message(text,warning=false) {
      info.textContent = text;
      info.className = warning ? 'alert' : 'positive';
    }
    function unavailable(reason) {
      snapshot = previous = preview = null;
      clearInterval(timer);
      timer = null;
      page = 'list';
      main.replaceChildren();
      add(main,'p',reason,'box');
      status.textContent = 'Общий доступ закрыт';
      message('');
    }
    if (!enabled) {
      refresh.disabled = true;
      unavailable('Эта версия программы не подключена к общей базе. Заказы на устройстве остаются без изменений.');
      return;
    }
    async function request(path,body) {
      const options = {credentials:'same-origin',cache:'no-store',redirect:'error',
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])};
      if (body) Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const response = await fetch('/api/otkos/v1/'+path,options);
      if ([401,403].includes(response.status)) {
        unavailable('Войдите как руководитель и обновите список.');
        throw Error('Доступ ограничен.');
      }
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        const err = Error(data?.error || 'Общий сервер не ответил. Проверьте подключение.');
        err.code = response.status;
        throw err;
      }
      return data;
    }
    function sync(manual=false) {
      if (reading || writing || !dialog.open || document.hidden && !manual) return;
      refresh.disabled = true;
      if (manual) message('');
      reading = request('orders').then(data => {
        if (!dialog.open) return;
        if (data.role !== 'owner' || !Array.isArray(data.orders) || !Array.isArray(data.pending)) {
          unavailable('Общие заказы доступны руководителю.');
          return;
        }
        const changed = !snapshot || JSON.stringify(data.orders)!==JSON.stringify(snapshot.orders) ||
          JSON.stringify(data.pending)!==JSON.stringify(snapshot.pending);
        snapshot = data;
        status.textContent = 'Руководитель · Обновлено в ' + new Date().toLocaleTimeString('ru-RU');
        if (changed || manual || page === 'preview') renderSync();
        if (!timer) timer = setInterval(() => sync(),8000);
      }).catch(() => {
        if (!dialog.open) return;
        if (!snapshot && !main.childElementCount) add(main,'p','Не удалось получить общие заказы. Проверьте подключение и нажмите «Обновить».','box');
        if (snapshot || status.textContent !== 'Общий доступ закрыт') status.textContent = 'Нет связи · Последние изменения могут быть не видны';
      }).finally(() => { reading = null; refresh.disabled = writing; });
      return reading;
    }
    function screen(next,id) {
      page = next;
      focusId = id;
      main.replaceChildren();
      main.scrollTop = 0;
      if (next !== 'list') button(main,'‹ Все заказы',() => { message(''); list(); });
    }
    function renderSync() {
      if (page === 'new') return;
      if (page === 'preview') { checkProposal(); return; }
      const top = main.scrollTop;
      if (page === 'detail') {
        const note = main.querySelector('textarea');
        if (note?.value || root.activeElement === note) {
          const order = findOrder(focusId);
          if (!order) list();
          else if (order.revision !== Number(note.dataset.revision)) {
            message('Заказ изменился. Сохраните текст и снова откройте заказ перед отправкой.',true);
          }
          return;
        }
        detail(focusId);
      } else list();
      main.scrollTop = top;
    }
    const findOrder = id => snapshot.orders.find(o => o.id === id);
    const summary = op => op.kind==='create' ? 'Новый заказ' : op.kind==='note' ? 'Сообщение бригаде' : 'Статус · '+ title(op.payload.status);
    function list() {
      screen('list');
      const row = add(main,'div','','row');
      add(row,'h2','Заказы · '+snapshot.orders.length,'grow');
      button(row,'+ Новый заказ',create,'primary');
      if (snapshot.pending.length) {
        const inbox = add(main,'section','','box');
        add(inbox,'h3','На согласовании · '+snapshot.pending.length,'gold');
        snapshot.pending.forEach(p => {
          const op = p.operation;
          const el = button(inbox,summary(op),() => showProposal(p),'item');
          add(el,'small',(findOrder(op.orderId)?.name || op.payload.name || op.orderId)+' · '+sourceName(p.source));
        });
      }
      if (!snapshot.orders.length) add(main,'p','Здесь появятся общие заказы. Создайте первый или выберите заказ с устройства.','box');
      snapshot.orders.forEach(o => {
        const el = button(main,o.name,() => detail(o.id),'item');
        add(el,'span',title(o.status),o.status==='ready'?'gold':'positive');
        add(el,'small','№ '+o.id);
      });
    }
    function sizes(parent,rows) {
      if (!rows?.length) return;
      add(parent,'small','Высота × ширина × глубина, мм × количество');
      add(parent,'div',rows.map(dimensions).join('\n'),'body');
    }
    function detail(id) {
      const o = findOrder(id);
      if (!o) return list();
      screen('detail',id);
      const box = add(main,'section','','box');
      add(box,'small','№ '+o.id);
      add(box,'h2',o.name);
      add(box,'strong',title(o.status),'gold');
      add(box,'div',o.scope,'body');
      sizes(box,o.windows);
      const actions = {pending:['working','Начать работу'],waiting:['working','Возобновить работу'],
        working:['ready','Сообщить о готовности'],ready:['accepted','Принять весь объём']};
      const submit = (kind,payload) => propose({kind,payload,orderId:o.id,expectedRevision:o.revision});
      if (Object.hasOwn(actions,o.status)) {
        const [target,text] = actions[o.status];
        button(box,text,() => submit('status',{status:target}),'primary');
      }
      const comments = add(main,'section','','box');
      const note = field(comments,'Сообщение бригаде','textarea');
      note.dataset.revision = o.revision;
      button(comments,'Предпросмотр сообщения',() => {
        if (!note.value.trim()) throw Error('Введите сообщение.');
        submit('note',{text:note.value.trim()});
      });
      const events = add(main,'section','','box');
      add(events,'h3','История');
      if (!o.events?.length) add(events,'p','Пока нет записей.');
      for (const e of [...(o.events || [])].reverse()) {
        const row = add(events,'div');
        add(row,'small',date(e.time));
        add(row,'div',e.kind==='status'?title(e.text):e.text || e.kind,'body');
      }
    }
    function create() {
      screen('new');
      const box = add(main,'section','','box');
      add(box,'h2','Новый общий заказ');
      add(box,'p','Бригада увидит задание и размеры после назначения. Цены, контакты и внутренние заметки сюда не вносите.');
      const source = add(box,'div');
      const key = add(box,'small');
      let id = crypto.randomUUID();
      key.textContent = '№ '+id;
      const name = field(box,'Название','input',120);
      const scope = field(box,'Задание бригаде','textarea');
      const rows = field(box,'Замеры по строкам, если есть','textarea',4000);
      rows.placeholder = '1500 × 1200 × 250 × 2';
      add(box,'small','Высота × ширина × глубина в мм × количество. Только прямые проёмы с одной глубиной. Без припусков.');
      button(source,'Выбрать заказ с устройства',() => {
        const db = window.otDatabaseSnapshot();
        const available = db.orders.filter(o => !o.archived && o.id != null && allowedId(String(o.id)) && !findOrder(String(o.id)));
        if (!available.length) throw Error('Нет подходящих заказов. Уже добавленные и архивные заказы скрыты.');
        source.replaceChildren();
        const select = field(source,'Заказ на устройстве','select');
        add(select,'option','Без привязки').value = '';
        for (const o of available) add(select,'option',o.name+' · № '+o.id).value = String(o.id);
        const tools = add(source,'div','','row');
        let lastSelection = '';
        select.onchange = () => {
          if ((name.value || scope.value || rows.value) &&
              !window.confirm('Сменить заказ и очистить поля незавершённого задания?')) {
            select.value = lastSelection;
            return;
          }
          lastSelection = select.value;
          tools.replaceChildren();
          message('');
          const chosen = available.find(o => String(o.id)===select.value);
          id = chosen ? select.value : crypto.randomUUID();
          key.textContent = '№ '+id;
          name.value = scope.value = rows.value = '';
          if (!chosen) return;
          button(tools,'Взять название',() => { name.value = chosen.name; });
          button(tools,'Взять размеры',() => { rows.value = localSizes(db,chosen.id); message('Проверьте размеры перед отправкой.'); });
        };
      });
      button(box,'Предпросмотр задания',() => {
        if (!name.value.trim() || name.value.trim().length > 120 || !scope.value.trim()) throw Error('Укажите название до 120 символов и задание бригаде.');
        if (findOrder(id)) throw Error('Заказ с этим номером уже есть. Откройте его в списке.');
        propose({kind:'create',orderId:id,expectedRevision:0,payload:{
          name:name.value.trim(),scope:scope.value.trim(),windows:readSizes(rows.value)
        }});
      },'primary');
    }
    function checkProposal() {
      const confirm = main.querySelector('[data-confirm]');
      if (!confirm || !preview) return;
      const op = preview.operation, o = findOrder(op.orderId);
      const expired = !(Date.parse(preview.expiresAt)>Date.now());
      const stale = op.kind==='create' ? !!o : !o || o.revision !== op.expectedRevision;
      const missing = !snapshot.pending.some(p => p.id===preview.id);
      confirm.disabled = expired || stale || missing;
      if (confirm.disabled) message(expired?'Срок подтверждения истёк. Нужен новый предпросмотр.':
        stale?'Заказ изменился. Откройте его заново.':'Предложение уже рассмотрено. Обновите список.',true);
    }
    function showProposal(p) {
      preview = p;
      const op = p.operation, payload = op.payload, o = findOrder(op.orderId);
      screen('preview',p.id);
      const box = add(main,'section','','box');
      add(box,'small','Предпросмотр · '+sourceName(p.source));
      add(box,'h2',summary(op));
      add(box,'small','№ '+op.orderId);
      if (op.kind === 'create') {
        add(box,'strong',payload.name);
        add(box,'div',payload.scope,'body');
        sizes(box,payload.windows);
      } else {
        add(box,'strong',o?.name || 'Заказ не найден');
        if (op.kind === 'note') add(box,'div',payload.text,'body');
        else if (op.kind === 'status') {
          add(box,'div',title(o?.status)+' → '+title(payload.status),'gold');
          if (payload.status==='accepted') add(box,'p','Подтверждайте только после проверки всего согласованного объёма.','alert');
        } else throw Error('Это действие не поддерживается.');
      }
      add(box,'p','Действие изменит общий заказ. Начислений, оплат и списаний не будет.');
      add(box,'small','Действует до '+date(p.expiresAt));
      const confirm = button(box,op.kind==='status' && payload.status==='accepted' ? 'Подтверждаю полную приёмку' : 'Подтвердить',() => decide(p,true),'primary');
      confirm.dataset.confirm = '';
      button(box,'Отклонить',() => decide(p,false));
      checkProposal();
    }
    async function mutate(task) {
      if (writing || !snapshot || !dialog.open) return;
      writing = true;
      main.inert = true;
      refresh.disabled = true;
      message('Проверяем…');
      let update = false;
      try {
        await reading;
        if (dialog.open && snapshot) update = await task();
      } catch(e) {
        if (dialog.open && snapshot) {
          message(e.code ? e.message : 'Ответ не получен. Перед повтором обновите список и проверьте историю.',true);
          update = e.code===409 || e.code===410;
        }
      } finally {
        writing = false;
        main.inert = false;
        refresh.disabled = false;
        if (update && snapshot) sync();
      }
    }
    function propose(op) {
      const signature = JSON.stringify(op);
      if (previous?.signature !== signature) previous = {signature,clientId:crypto.randomUUID()};
      const clientId = previous.clientId;
      return mutate(async() => {
        if (op.kind !== 'create' && findOrder(op.orderId)?.revision !== op.expectedRevision) {
          message('Заказ изменился. Откройте его заново.',true);
          return false;
        }
        const p = await request('operations/preview',{...op,clientId});
        if (p.ok && p.orderId === op.orderId) {
          list();
          previous = null;
          message('Уже сохранено в общей базе · № '+p.orderId+' · версия '+p.revision);
          return true;
        }
        if (!p.operation || !p.id) throw Error('Предпросмотр недоступен.');
        snapshot.pending = [p,...snapshot.pending.filter(x => x.id!==p.id)];
        message('');
        showProposal(p);
        return false;
      });
    }
    function decide(p,yes) {
      if (yes) {
        checkProposal();
        if (main.querySelector('[data-confirm]').disabled) return;
      }
      return mutate(async() => {
        if (yes && (!snapshot.pending.some(x => x.id===p.id) || !(Date.parse(p.expiresAt)>Date.now()))) {
          message('Обновите список предложений.',true);
          return true;
        }
        let reply;
        try {
          reply = await request(yes?'operations/confirm':'operations/reject',yes?{id:p.id,confirm:true}:{id:p.id});
        } catch(e) {
          if (!yes || !snapshot || (e.code && e.code < 500)) throw e;
          reply = await request('operations/'+encodeURIComponent(p.id));
        }
        if (!reply.ok) throw Error('Нет подтверждения.');
        snapshot.pending = snapshot.pending.filter(x => x.id !== p.id);
        previous = preview = null;
        list();
        message(yes?'Сохранено в общей базе · № '+reply.orderId+' · версия '+reply.revision:'Предложение отклонено.');
        return true;
      });
    }
    sync(true);
  }
  window.OtSharedOrders = Object.freeze({open});
})();
