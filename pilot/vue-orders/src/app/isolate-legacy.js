(() => {
  const databaseKey = 'otkos31_orders_alzex_one_journal_v1';
  function memoryStorage(initial) {
    const values = new Map(initial);
    return {
      getItem: key => values.get(String(key)) ?? null,
      setItem: (key, value) => values.set(String(key), String(value)),
      removeItem: key => values.delete(String(key))
    };
  }
  Object.defineProperties(window, {
    localStorage: { value: memoryStorage([[databaseKey, JSON.stringify(window.otOrdersPilotFixture)]]) },
    sessionStorage: { value: memoryStorage([]) }
  });
  delete window.otOrdersPilotFixture;

  const blocked = '#orders-tree [data-archive-order], #orders-tree .az-preview [data-edit], #orders-tree .az-preview [data-check]';
  for (const event of ['click', 'change']) {
    document.addEventListener(event, e => {
      if (!e.target.closest?.(blocked)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);
  }
})();
