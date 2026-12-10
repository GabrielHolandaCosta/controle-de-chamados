(() => {
  const days = document.getElementById('days');
  if (!days) return;

  const fields = ['requester', 'department'];
  const lists = new Map();
  for (const field of fields) {
    const list = document.createElement('datalist');
    list.id = 'suggestions-' + field;
    document.body.append(list);
    lists.set(field, list);
  }

  function refresh() {
    if (typeof records === 'undefined') return;
    for (const field of fields) {
      const values = new Map();
      for (const rows of Object.values(records)) {
        if (!Array.isArray(rows)) continue;
        for (const row of rows) {
          const value = String(row?.[field] || '').trim();
          if (value) values.set(value.toLocaleLowerCase('pt-BR'), value);
        }
      }
      const options = [...values.values()]
        .sort((a, b) => a.localeCompare(b, 'pt-BR'))
        .map(value => {
          const option = document.createElement('option');
          option.value = value;
          return option;
        });
      lists.get(field).replaceChildren(...options);
      for (const input of days.querySelectorAll('input[data-field="' + field + '"]')) {
        input.setAttribute('list', lists.get(field).id);
        input.setAttribute('autocomplete', 'off');
      }
    }
  }

  new MutationObserver(refresh).observe(days, { childList: true });
  days.addEventListener('focusin', event => {
    if (fields.includes(event.target.dataset.field)) refresh();
  });
  window.addEventListener('calls:saved', refresh);
  refresh();
})();
