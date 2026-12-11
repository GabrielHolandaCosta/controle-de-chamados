(() => {
  if (document.documentElement.dataset.area !== 'plantao') return;

  const actions = document.querySelector('.plantao-actions');
  if (!actions) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'week-open';
  button.textContent = 'Minha escala';
  actions.append(button);

  const warning = document.createElement('dialog');
  warning.className = 'week-dialog';
  warning.setAttribute('aria-labelledby', 'weekWarningTitle');
  warning.innerHTML = `<div class="week-head"><div><p class="week-kicker">ESCALA DE PLANTÃO</p><h2 id="weekWarningTitle">Confira sua escala</h2><p class="week-warning-message"></p></div><button type="button" class="week-close" aria-label="Fechar aviso">×</button></div><div class="week-warning-actions"><button type="button" class="week-warning-cancel">Fechar</button><button type="button" class="week-submit week-warning-open">Abrir minha escala</button></div>`;
  document.body.append(warning);
  warning.querySelector('.week-close').onclick = () => warning.close();
  warning.querySelector('.week-warning-cancel').onclick = () => warning.close();
  warning.querySelector('.week-warning-open').onclick = () => { warning.close(); button.click(); };
  window.showPlantaoScheduleWarning = occupied => {
    warning.querySelector('.week-warning-message').textContent = occupied
      ? 'Esta data já pertence à escala de outra pessoa. Escolha uma data do seu período ou consulte a escala.'
      : 'Para adicionar um atendimento, reserve primeiro um período que inclua a data selecionada.';
    if (!warning.open) warning.showModal();
  };

  const dialog = document.createElement('dialog');
  dialog.className = 'week-dialog';
  dialog.setAttribute('aria-labelledby', 'weekTitle');
  dialog.innerHTML = `
    <div class="week-head">
      <div><p class="week-kicker">PLANTÃO DE TI</p><h2 id="weekTitle">Escala de plantão</h2><p>Escolha as datas do seu período e consulte os responsáveis.</p></div>
      <button type="button" class="week-close" aria-label="Fechar escala">×</button>
    </div>
    <form class="week-form">
      <div class="week-dates">
        <label>Primeiro dia<input name="startDate" type="date" required></label>
        <label>Último dia<input name="endDate" type="date" required></label>
      </div>
      <button type="submit" class="week-submit">Reservar período</button>
    </form>
    <p class="week-status" role="status" aria-live="polite"></p>
    <div class="week-list-head"><h3>Períodos registrados</h3></div>
    <div class="week-list"></div>`;
  document.body.append(dialog);

  const form = dialog.querySelector('form');
  const submit = form.querySelector('button');
  const status = dialog.querySelector('.week-status');
  const list = dialog.querySelector('.week-list');
  let user = null;
  let busy = false;
  const format = value => {
    const [year, month, day] = String(value).split('-');
    return `${day}/${month}/${year}`;
  };

  async function request(url, options) {
    const response = await fetch(url, options);
    if (response.status === 401) {
      location.href = '/loginadm';
      throw new Error('Sua sessão expirou.');
    }
    if (response.status === 204) return null;
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Não foi possível concluir. Tente novamente.');
    return data;
  }

  function showWeeks(weeks) {
    list.replaceChildren();
    if (!weeks.length) {
      const empty = document.createElement('p');
      empty.className = 'week-empty';
      empty.textContent = 'Nenhum período registrado ainda.';
      list.append(empty);
      return;
    }
    for (const week of [...weeks].sort((a, b) => b.startDate.localeCompare(a.startDate))) {
      const row = document.createElement('div');
      row.className = 'week-item';
      const info = document.createElement('div');
      const period = document.createElement('strong');
      period.textContent = `${format(week.startDate)} até ${format(week.endDate)}`;
      const name = document.createElement('span');
      name.textContent = String(week.userId) === String(user?.id) ? `${week.displayName || week.username} · Seu período` : (week.displayName || week.username);
      info.append(period, name);
      row.append(info);
      if (String(week.userId) === String(user?.id) || user?.role === 'admin') {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'week-remove';
        remove.textContent = 'Remover';
        remove.setAttribute('aria-label', `Remover período de ${format(week.startDate)} até ${format(week.endDate)}`);
        remove.onclick = () => {
          if (busy) return;
          const confirmation = document.createElement('div');
          confirmation.className = 'week-confirm';
          const question = document.createElement('span');
          question.textContent = 'Remover este período da escala?';
          const cancel = document.createElement('button');
          cancel.type = 'button'; cancel.textContent = 'Cancelar';
          const accept = document.createElement('button');
          accept.type = 'button'; accept.textContent = 'Sim, remover';
          cancel.onclick = () => { confirmation.remove(); remove.hidden = false; remove.focus(); };
          accept.onclick = async () => {
            if (busy) return;
            busy = true; accept.disabled = cancel.disabled = true;
            try {
              await request(`/api/plantao/weeks/${encodeURIComponent(week.id)}`, {method:'DELETE'});
              await loadWeeks();
              status.textContent = 'Período removido da escala.';
            } catch (error) {
              status.textContent = error.message;
              accept.disabled = cancel.disabled = false;
            } finally { busy = false; }
          };
          remove.hidden = true;
          confirmation.append(question, cancel, accept);
          row.append(confirmation);
          cancel.focus();
        };
        row.append(remove);
      }
      list.append(row);
    }
  }

  async function loadWeeks() {
    const data = await request('/api/plantao/weeks', {cache:'no-store'});
    showWeeks(data.weeks || []);
  }

  button.onclick = async () => {
    status.textContent = 'Carregando escala…';
    list.replaceChildren();
    dialog.showModal();
    try {
      const session = await request('/api/session', {cache:'no-store'});
      user = session.user;
      await loadWeeks();
      status.textContent = '';
    } catch (error) { status.textContent = error.message; }
  };
  dialog.querySelector('.week-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => button.focus());
  form.onsubmit = async event => {
    event.preventDefault();
    if (busy) return;
    const startDate = form.elements.startDate.value;
    const endDate = form.elements.endDate.value;
    if (startDate > endDate) {
      status.textContent = 'O último dia deve ser igual ou posterior ao primeiro.';
      return;
    }
    const durationDays = (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000 + 1;
    if (durationDays > 7) {
      status.textContent = 'Escolha no máximo 7 dias, contando o primeiro e o último dia.';
      return;
    }
    busy = true; submit.disabled = true; status.textContent = 'Reservando período…';
    try {
      await request('/api/plantao/weeks', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({startDate,endDate})});
      form.reset();
      await loadWeeks();
      status.textContent = 'Período reservado com sucesso.';
    } catch (error) { status.textContent = error.message; }
    finally { busy = false; submit.disabled = false; }
  };
})();
