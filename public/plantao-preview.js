(() => {
  if (document.documentElement.dataset.area !== 'plantao') return;

  const actions = document.querySelector('.plantao-actions');
  if (!actions) return;
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'preview-open';
  open.textContent = 'Conferir planilha';
  actions.append(open);

  const dialog = document.createElement('dialog');
  dialog.className = 'preview-dialog';
  dialog.setAttribute('aria-labelledby', 'preview-title');
  dialog.innerHTML = `<div class="preview-head"><div><p class="preview-kicker">PLANTÃO DE TI</p><h2 id="preview-title">Conferir planilha</h2><p>Confira os dados salvos. Para alterar, feche esta janela e edite o atendimento no site.</p></div><button type="button" class="preview-close" aria-label="Fechar prévia">×</button></div><label class="preview-select">Período<select aria-label="Escolher período da prévia"></select></label><p class="preview-status" role="status" aria-live="polite"></p><div class="preview-scroller"><div class="preview-sheet"></div></div><div class="preview-actions"><button type="button" class="preview-done">Voltar aos atendimentos</button></div>`;
  document.body.append(dialog);
  const select = dialog.querySelector('select');
  const status = dialog.querySelector('.preview-status');
  const sheet = dialog.querySelector('.preview-sheet');
  let periods = [], entries = [], activeUser = null;

  async function getJson(url) {
    const response = await fetch(url, {cache:'no-store'});
    if (!response.ok) throw new Error(response.status === 401 ? 'Sua sessão expirou. Entre novamente.' : 'Não foi possível carregar a prévia. Tente novamente.');
    return response.json();
  }
  const shortDate = value => value.slice(8,10) + '/' + value.slice(5,7);
  function minutes(entry) {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(entry.start || '') || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(entry.end || '')) return null;
    const [a,b] = entry.start.split(':').map(Number), [c,d] = entry.end.split(':').map(Number);
    return (c * 60 + d - a * 60 - b + 1440) % 1440 - (entry._continuationGapMinutes === 1 ? 1 : 0);
  }
  const totalText = value => `${Math.floor(value / 60)}:${String(value % 60).padStart(2,'0')}:00`;
  function render() {
    sheet.replaceChildren();
    const week = periods.find(item => String(item.id) === select.value);
    if (!week) return;
    const heading = document.createElement('h3');
    heading.textContent = `PLANTÃO MEDRADIUS - PERÍODO: ${shortDate(week.startDate)} A ${shortDate(week.endDate)} - ${week.displayName || activeUser.displayName || week.username}`;
    sheet.append(heading);
    const table = document.createElement('table');
    const head = table.createTHead().insertRow();
    for (const label of ['DIA DA SEMANA','ATENDIMENTO REALIZADO','SOLICITANTE','SETOR SOLICITANTE','CHAMADO ABERTO','INÍCIO','FINAL','OS','TOTAL']) {
      const th = document.createElement('th'); th.scope='col'; th.textContent=label; head.append(th);
    }
    const body = table.createTBody();
    let day = new Date(`${week.startDate}T12:00:00Z`), end = new Date(`${week.endDate}T12:00:00Z`), index = 0, total = 0;
    while (day <= end) {
      const iso = day.toISOString().slice(0,10);
      const rows = entries.filter(row => row.date === iso).sort((a,b) => String(a.start || '').localeCompare(String(b.start || '')));
      const group = rows.length ? rows : [null];
      group.forEach((entry, itemIndex) => {
        const tr = body.insertRow(); if (index % 2) tr.className='preview-shaded';
        if (itemIndex === 0) {
          const td = tr.insertCell(); td.rowSpan=group.length;
          td.textContent = `${day.toLocaleDateString('pt-BR',{weekday:'long',timeZone:'UTC'})} ${shortDate(iso)}`;
        }
        const elapsed = entry ? minutes(entry) : null;
        if (elapsed !== null) total += elapsed;
        const values = entry ? [entry.service,entry.requester,entry.department,entry.opened,entry.start,entry.end,entry.os,elapsed === null ? '' : totalText(elapsed)] : ['SEM ATENDIMENTOS','','','','','','',''];
        for (const value of values) tr.insertCell().textContent=String(value || '');
      });
      day.setUTCDate(day.getUTCDate()+1); index++;
    }
    const footer = table.createTFoot().insertRow();
    const spacer = footer.insertCell(); spacer.colSpan=7;
    footer.insertCell().textContent='TOTAL'; footer.insertCell().textContent=totalText(total);
    sheet.append(table);
  }

  select.onchange = render;
  window.addEventListener('calls:saved', async () => {
    if (!dialog.open || !activeUser) return;
    try {
      const data = await getJson('/api/plantao/calls');
      entries = window.mergePlantaoContinuations(Object.entries(data.records || {}).flatMap(([date, rows]) => Array.isArray(rows) ? rows.map(row => ({...row,date})) : []));
      if (dialog.open) render();
    } catch { status.textContent='Não foi possível atualizar a prévia. Feche e abra novamente.'; }
  });
  const close = () => dialog.close();
  dialog.querySelector('.preview-close').onclick=close;
  dialog.querySelector('.preview-done').onclick=close;
  dialog.addEventListener('close', () => open.focus());
  open.onclick = async () => {
    dialog.showModal(); status.textContent='Carregando dados salvos…'; sheet.replaceChildren(); select.replaceChildren();
    try {
      const [session, schedule, data] = await Promise.all([getJson('/api/session'), getJson('/api/plantao/weeks'), getJson('/api/plantao/calls')]);
      activeUser = session.user;
      if (!activeUser) throw new Error('Sua sessão expirou. Entre novamente.');
      periods = schedule.weeks.filter(week => String(week.userId) === String(activeUser.id)).sort((a,b)=>b.startDate.localeCompare(a.startDate));
      entries = window.mergePlantaoContinuations(Object.entries(data.records || {}).flatMap(([date, rows]) => Array.isArray(rows) ? rows.map(row => ({...row,date})) : []));
      if (!periods.length) { status.textContent='Você ainda não tem um período na escala. Escolha suas datas em Minha escala.'; return; }
      for (const week of periods) select.add(new Option(`${shortDate(week.startDate)} até ${shortDate(week.endDate)} / ${week.startDate.slice(0,4)}`,week.id));
      const today = new Date(), local = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
      const current = periods.find(week => week.startDate <= local && week.endDate >= local);
      if (current) select.value = String(current.id);
      status.textContent='Prévia dos dados salvos.';
      render();
    } catch (error) { status.textContent=error.message || 'Não foi possível carregar a prévia.'; }
  };
})();
