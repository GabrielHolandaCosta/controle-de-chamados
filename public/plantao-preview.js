(() => {
  const isPlantao = document.documentElement.dataset.area === 'plantao';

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
  let periods = [];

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
    const shown = select.value === 'all' ? periods : periods.filter(item => String(item.id) === select.value);
    if (!isPlantao) { window.officialCalls.preview(sheet,shown); return; }
    for (const week of shown) renderWeek(week);
  }
  function renderWeek(week) {
    const heading = document.createElement('h3');
    heading.textContent = `PLANTÃO MEDRADIUS - PERÍODO: ${shortDate(week.startDate)} A ${shortDate(week.endDate)} - ${week.displayName || week.username}`;
    sheet.append(heading);
    const table = document.createElement('table');
    const columns = document.createElement('colgroup');
    for (const column of ['day','service','requester','department','opened','start','end','os','total']) {
      const col = document.createElement('col');
      col.className = `preview-col-${column}`;
      columns.append(col);
    }
    table.append(columns);
    const head = table.createTHead().insertRow();
    for (const label of ['DIA DA SEMANA','ATENDIMENTO REALIZADO','SOLICITANTE','SETOR SOLICITANTE','CHAMADO ABERTO','INÍCIO','FINAL','OS','TOTAL']) {
      const th = document.createElement('th'); th.scope='col'; th.textContent=label; head.append(th);
    }
    const body = table.createTBody();
    let day = new Date(`${week.startDate}T12:00:00Z`), end = new Date(`${week.endDate}T12:00:00Z`), index = 0, total = 0;
    while (day <= end) {
      const iso = day.toISOString().slice(0,10);
      const rows = (week.entries || []).filter(row => row.date === iso).sort((a,b) => String(a.start || '').localeCompare(String(b.start || '')));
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
  async function refresh() {
    const selected = select.value || 'all';
    if (isPlantao) {
      const data = await getJson('/api/plantao/preview');
      periods = [...(data.weeks || [])].sort((a,b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate) || String(a.displayName || a.username).localeCompare(String(b.displayName || b.username),'pt-BR'));
    } else {
      const [data,session] = await Promise.all([getJson('/api/calls'),getJson('/api/session')]);
      const entries=Object.entries(data.records || {}).flatMap(([date,rows]) => Array.isArray(rows) ? rows.map(row=>({...row,date,userId:session.user.id,displayName:session.user.displayName||session.user.username})) : []);
      periods=window.officialCalls.groupCalls(entries);
    }
    select.replaceChildren(new Option('Todos os períodos', 'all'));
    for (const week of periods) select.add(new Option(isPlantao ? `${shortDate(week.startDate)} até ${shortDate(week.endDate)} / ${week.startDate.slice(0,4)} · ${week.displayName || week.username}` : new Date(week.month+'-01T12:00:00Z').toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}),week.id));
    if ([...select.options].some(option => option.value === selected)) select.value = selected;
    if (!periods.length) { status.textContent=isPlantao?'Nenhum período registrado na escala.':'Nenhum chamado registrado ainda.'; sheet.replaceChildren(); return; }
    status.textContent='Prévia dos dados salvos.';
    render();
  }
  window.addEventListener('calls:saved', async () => {
    if (!dialog.open) return;
    try {
      await refresh();
    } catch { status.textContent='Não foi possível atualizar a prévia. Feche e abra novamente.'; }
  });
  const close = () => dialog.close();
  dialog.querySelector('.preview-close').onclick=close;
  dialog.querySelector('.preview-done').onclick=close;
  dialog.addEventListener('close', () => open.focus());
  open.onclick = async () => {
    dialog.showModal(); status.textContent='Carregando dados salvos…'; sheet.replaceChildren(); select.replaceChildren();
    try {
      await refresh();
    } catch (error) { status.textContent=error.message || 'Não foi possível carregar a prévia.'; }
  };
})();
