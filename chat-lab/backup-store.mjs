import {encode,decode} from "./backup.mjs";

// A database replacement and its previous versions share one atomic storage write.
export function createBackupStore(storage, key = "otkos31.chatlab.v1") {
  let loaded;
  function read() {
    const raw = storage.getItem(key);
    if (raw === null) return {raw, current: null, history: []};
    const db = JSON.parse(raw);
    if (!db || !Array.isArray(db.history) || db.history.length > 10 ||
        !(db.current === null || typeof db.current === "string")) throw Error("Повреждено локальное хранилище");
    if (db.current !== null) decode(db.current);
    for (const backup of db.history) decode(backup);
    return {...db, raw};
  }

  function commit(next, intermediate) {
    const old = read();
    if (loaded !== undefined && loaded !== old.raw) {
      throw Error("База изменилась в другой вкладке. Скачайте черновик и откройте страницу заново");
    }
    const previous = [...new Set([intermediate, old.current, ...old.history])]
      .filter(raw => raw != null && raw !== next);
    const history = [];
    let characters = 0;
    for (const backup of previous.slice(0,10)) {
      if (history.length > 0 && characters + backup.length > 1000000) break;
      history.push(backup);
      characters += backup.length;
    }
    const raw = JSON.stringify({current: next, history});
    if (raw !== old.raw) storage.setItem(key, raw);
    loaded = raw;
    return next;
  }

  return {
    load() {
      const db = read();
      loaded = db.raw;
      return db.current === null ? null : decode(db.current);
    },
    save(state) {
      return commit(encode(state,0));
    },
    preview(raw) {
      const s = decode(raw);
      return {projects: s.projects.length, transactions: s.journal.length, catalog: s.catalog.length};
    },
    restore(raw, confirmed = false, current) {
      const s = decode(raw);
      if (confirmed !== true) throw Error("Требуется подтверждение");
      let intermediate;
      if (current) {
        try {
          intermediate = encode(current,0);
        } catch {
          // A partially edited form must not block recovery of the saved database.
        }
      }
      return commit(encode(s,0), intermediate);
    },
    history() {
      return read().history.map((raw, index) => ({index, raw}));
    },
    rollback(index, confirmed = false) {
      const backup = read().history[index];
      if (typeof backup !== "string") throw Error("Копия не найдена");
      return this.restore(backup, confirmed);
    }
  };
}
