(() => {
  const select = document.getElementById('user');
  const button = document.getElementById('userPickerButton');
  const value = document.getElementById('userPickerValue');
  const panel = document.getElementById('userPickerPanel');
  const search = document.getElementById('userSearch');
  const list = document.getElementById('userPickerList');
  const empty = document.getElementById('userPickerEmpty');
  const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
  function updateValue() { value.textContent = select.selectedOptions[0]?.textContent || 'Todos os usuários'; }
  function draw() {
    const query = normalize(search.value.trim());
    const matching = [...select.options].filter(option => !query || normalize(`${option.textContent} ${option.dataset.username || ''}`).includes(query));
    list.replaceChildren();
    for (const option of matching) {
      const item = document.createElement('button');
      item.type = 'button'; item.className = 'user-picker-option';
      item.textContent = option.textContent;
      if (option.value === select.value) item.setAttribute('aria-current','true');
      item.addEventListener('click', () => { select.value=option.value; updateValue(); close(); select.dispatchEvent(new Event('change',{bubbles:true})); button.focus(); });
      list.append(item);
    }
    empty.hidden = matching.length > 0;
  }
  function close() { panel.hidden=true; button.setAttribute('aria-expanded','false'); }
  button.addEventListener('click', () => { if (!panel.hidden) return close(); panel.hidden=false; button.setAttribute('aria-expanded','true'); search.value=''; draw(); search.focus(); });
  search.addEventListener('input',draw);
  select.addEventListener('change', updateValue);
  document.addEventListener('report-users-ready', updateValue);
  document.addEventListener('pointerdown', event => {if (!event.target.closest('.user-picker')) close()});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){close();button.focus()}});
})();
