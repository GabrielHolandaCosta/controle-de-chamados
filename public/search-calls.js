(() => {
  const controls = document.querySelector('.controls');
  if (!controls) return;

  const launcherLabel = 'Buscar atendimentos e conferir pendências';
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'global-search-open';
  button.setAttribute('aria-label', launcherLabel);
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-controls', 'globalSearchDialog');
  button.title = launcherLabel;
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4 4"/></svg><span class="pending-count" aria-hidden="true" hidden></span>';
  controls.prepend(button);

  const dialog = document.createElement('dialog'); dialog.className = 'global-search-dialog';
  dialog.id = 'globalSearchDialog';
  dialog.setAttribute('aria-labelledby', 'globalSearchTitle');
  dialog.innerHTML = `
    <div class="global-search-head">
      <h2 id="globalSearchTitle">Atendimentos</h2>
      <button type="button" class="global-search-close" aria-label="Fechar janela">×</button>
    </div>
    <div class="global-search-tabs" role="tablist" aria-label="Consulta de atendimentos">
      <button type="button" role="tab" id="globalSearchTab" aria-selected="true" aria-controls="globalSearchPanel">Buscar</button>
      <button type="button" role="tab" id="pendingTab" aria-selected="false" aria-controls="pendingPanel" tabindex="-1">Pendências</button>
    </div>
    <div id="globalSearchPanel" role="tabpanel" aria-labelledby="globalSearchTab">
      <label for="globalSearchInput">Descrição, solicitante, setor ou OS</label>
      <input id="globalSearchInput" type="search" autocomplete="off" placeholder="Digite para pesquisar em todas as datas">
      <p class="global-search-status" role="status"></p>
      <div class="global-search-results"></div>
    </div>
    <div id="pendingPanel" role="tabpanel" aria-labelledby="pendingTab" tabindex="0" hidden>
      <p class="global-search-hint">Preencher os campos é opcional.</p>
      <p class="pending-status global-search-status" role="status"></p>
      <div class="pending-list global-search-results"></div>
    </div>`;
  document.body.append(dialog);

  const input = dialog.querySelector('#globalSearchInput');
  const searchStatus = dialog.querySelector('#globalSearchPanel .global-search-status');
  const searchList = dialog.querySelector('#globalSearchPanel .global-search-results');
  const pendingPanel = dialog.querySelector('#pendingPanel');
  const pendingList = pendingPanel.querySelector('.pending-list');
  const pendingStatus = pendingPanel.querySelector('.pending-status');
  const badge = button.querySelector('.pending-count');
  const tabs = [...dialog.querySelectorAll('[role="tab"]')];
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();

  function findRows(matchRow) {
    if (typeof records === 'undefined') return [];
    const results = [];
    for (const [date, rows] of Object.entries(records)) {
      if (!Array.isArray(rows)) continue;
      rows.forEach((row, index) => {
        if (!row) return;
        const detail = matchRow(row);
        if (detail) results.push({ date, row, index, detail });
      });
    }
    return results;
  }

  function openResult(match) {
    dialog.close();
    const filter = document.getElementById('filterDate');
    document.dispatchEvent(new CustomEvent('calls:show-date', { detail: { date: match.date } }));
    filter.value = match.date;
    filter.dispatchEvent(new Event('change', { bubbles: true }));
    requestAnimationFrame(() => {
      const card = [...document.querySelectorAll('#days .day-card')].find(el => el.dataset.date === match.date);
      if (!card) return;
      const rows = [...card.querySelectorAll('tbody tr')];
      const row = match.row._id ? rows.find(el => el.dataset.callId === match.row._id) : rows[match.index];
      const summary = row?.querySelector('.mobile-call-summary');
      if (matchMedia('(max-width: 700px)').matches && summary?.getAttribute('aria-expanded') === 'false') summary.click();
      const target = row || card;
      target.classList.add('global-search-highlight');
      target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
      setTimeout(() => target.classList.remove('global-search-highlight'), 2500);
    });
  }

  function renderResults(list, matches) {
    matches.sort((a, b) => b.date.localeCompare(a.date) || a.index - b.index);
    const items = matches.map(match => {
      const result = document.createElement('button');
      result.type = 'button';
      result.className = 'global-search-result';
      if (list === pendingList) result.classList.add('pending-item');
      const title = document.createElement('strong');
      const detail = document.createElement('span');
      const dateLabel = document.createElement('time');
      title.textContent = match.row.service || 'Atendimento sem descrição';
      detail.textContent = match.detail;
      dateLabel.dateTime = match.date;
      dateLabel.textContent = match.date.split('-').reverse().join('/');
      result.append(title, detail, dateLabel);
      result.addEventListener('click', () => openResult(match));
      return result;
    });
    list.replaceChildren(...items);
  }

  function search() {
    const query = normalize(input.value);
    searchList.replaceChildren();
    if (!query) {
      searchStatus.textContent = 'Digite para iniciar a busca.';
      return;
    }
    if (typeof records === 'undefined') {
      searchStatus.textContent = 'Aguarde o carregamento dos atendimentos.';
      return;
    }
    const matches = findRows(row => {
      if (![row.service, row.requester, row.department, row.os].some(value => normalize(value).includes(query))) return;
      return [row.requester, row.department, row.os && `OS ${row.os}`].filter(Boolean).join(' · ') || 'Sem informações adicionais';
    });
    searchStatus.textContent = matches.length ? `${matches.length} ${matches.length === 1 ? 'atendimento encontrado' : 'atendimentos encontrados'}.` : 'Nenhum atendimento encontrado.';
    renderResults(searchList, matches);
  }

  const hasValue = value => String(value ?? '').trim().length > 0;
  function pendingRows() {
    return findRows(row => {
      if (![row.service, row.requester, row.department, row.start, row.end, row.os].some(hasValue)) return;
      const missing = [];
      if (!hasValue(row.service)) missing.push('Descrição');
      if (!hasValue(row.start)) missing.push('Início');
      if (!hasValue(row.end)) missing.push('Final');
      if (String(row.opened || '').toUpperCase() === 'SIM' && !hasValue(row.os)) missing.push('OS');
      if (missing.length) return `Conferir: ${missing.join(', ')}`;
    });
  }

  function updatePending(showList = false) {
    const matches = pendingRows();
    const count = matches.length;
    const text = `${count} ${count === 1 ? 'atendimento para conferir' : 'atendimentos para conferir'}`;
    badge.hidden = count === 0;
    badge.textContent = count > 99 ? '99+' : String(count);
    button.setAttribute('aria-label', count ? `${launcherLabel}. ${text}` : launcherLabel);
    if (!showList) return;
    pendingStatus.textContent = count ? `${text}, em todas as datas.` : 'Nenhum atendimento para conferir.';
    renderResults(pendingList, matches);
  }

  function selectTab(selected) {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    }
    if (selected.id === 'pendingTab') updatePending(true);
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', event => {
      const nextIndex = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
      if (nextIndex === undefined) return;
      event.preventDefault();
      selectTab(tabs[nextIndex]);
      tabs[nextIndex].focus();
    });
  });
  button.addEventListener('click', () => {
    selectTab(tabs[0]);
    input.value = '';
    search();
    dialog.showModal();
    input.focus();
  });
  dialog.querySelector('.global-search-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => button.focus({ preventScroll: true }));
  input.addEventListener('input', search);
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });

  let pendingTimer;
  function schedulePendingUpdate() {
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(updatePending, 100);
  }
  new MutationObserver(schedulePendingUpdate).observe(document.getElementById('days'), { childList: true, subtree: true });
  document.addEventListener('input', event => { if (event.target.closest('#days')) schedulePendingUpdate(); });
  window.addEventListener('calls:saved', schedulePendingUpdate);
  schedulePendingUpdate();
})();
