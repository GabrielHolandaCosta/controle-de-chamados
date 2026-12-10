(() => {
  const selector = '#days input[data-field="department"]';
  const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let catalog, pending, target;
  const dialog = document.createElement('dialog');
  dialog.id = 'sectorDialog';
  dialog.className = 'sector-dialog';
  dialog.setAttribute('aria-labelledby', 'sectorTitle');
  dialog.innerHTML = `<div class="sector-head"><div><h2 id="sectorTitle">Setor solicitante</h2><p>Pesquise e escolha o setor cadastrado no Verdana.</p></div><button type="button" class="sector-close" aria-label="Fechar seleção de setor">×</button></div><label for="sectorSearch">Buscar setor ou unidade</label><input id="sectorSearch" type="search" placeholder="Ex.: recepção, cardiologia, Gruta…" autocomplete="off" aria-controls="sectorResults"><p class="sector-status" role="status"></p><div id="sectorResults" class="sector-results"></div><footer><button type="button" class="sector-clear">Deixar sem setor</button><button type="button" class="sector-cancel">Cancelar</button></footer>`;
  document.body.append(dialog);
  const search = dialog.querySelector('input'), results = dialog.querySelector('.sector-results'), status = dialog.querySelector('.sector-status');
  const close = () => dialog.close();
  dialog.querySelector('.sector-close').onclick = close;
  dialog.querySelector('.sector-cancel').onclick = close;
  dialog.addEventListener('close', () => { if (target?.isConnected) target.focus({preventScroll:true}); target = null; });
  function select(value) {
    // A remote update, deletion or lock may have happened while the picker was open.
    if (!target?.isConnected || target.disabled || target.closest('tr.is-locked')) { close(); return; }
    target.value = value;
    target.dispatchEvent(new Event('input', {bubbles:true}));
    target.dispatchEvent(new Event('change', {bubbles:true}));
    close();
  }
  dialog.querySelector('.sector-clear').onclick = () => select('');
  function render() {
    if (!catalog) return;
    const words = normalize(search.value).trim().split(/\s+/).filter(Boolean);
    const found = catalog.filter(item => words.every(word => normalize(item.value).includes(word)));
    results.replaceChildren();
    for (const item of found) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'sector-option';
      const name = document.createElement('strong'), unit = document.createElement('small');
      name.textContent = item.name || item.unit; unit.textContent = item.name ? item.unit : 'Unidade';
      button.append(name, unit);
      if (target?.value === item.value) { button.classList.add('selected'); button.setAttribute('aria-current', 'true'); }
      button.onclick = () => select(item.value);
      results.append(button);
    }
    status.textContent = found.length ? `${found.length} opções · selecione para preencher` : 'Nenhum setor encontrado. Tente outro nome ou unidade.';
    results.scrollTop = 0;
  }
  search.oninput = render;
  search.addEventListener('keydown', event => { if (event.key === 'ArrowDown') { event.preventDefault(); results.querySelector('button')?.focus(); } });
  results.addEventListener('keydown', event => {
    if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
    event.preventDefault(); const buttons = [...results.children], index = buttons.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : index + (event.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) search.focus(); else buttons[Math.min(next, buttons.length - 1)]?.focus();
  });
  async function open(input) {
    if (input.disabled || dialog.open) return;
    target = input; search.value = ''; results.replaceChildren(); status.textContent = 'Carregando setores…';
    dialog.showModal(); search.focus();
    try {
      pending ||= fetch('/sectors.json').then(response => { if (!response.ok) throw new Error(); return response.json(); }).then(data => {
        catalog = Object.entries(data.groups).flatMap(([unit, names]) => names.map(name => ({unit, name, value:name ? `${unit} > ${name}` : unit}))).sort((a,b) => a.unit.localeCompare(b.unit,'pt-BR') || a.name.localeCompare(b.name,'pt-BR'));
      }).catch(error => { pending = null; throw error; });
      await pending; if (dialog.open) render();
    } catch { status.textContent = 'Não foi possível carregar os setores. Feche e tente novamente.'; }
  }
  function prepare() {
    document.querySelectorAll(selector).forEach(input => {
      input.readOnly = true; input.classList.add('sector-input'); input.placeholder = 'Escolher setor';
      input.setAttribute('aria-haspopup', 'dialog'); input.setAttribute('aria-controls', 'sectorDialog'); input.title = input.value || 'Pesquisar setor no Verdana';
    });
  }
  document.addEventListener('click', event => { if (event.target.matches(selector)) open(event.target); });
  document.addEventListener('keydown', event => { if (event.target.matches(selector) && ['Enter',' ','ArrowDown'].includes(event.key)) { event.preventDefault(); open(event.target); } });
  new MutationObserver(prepare).observe(document.getElementById('days'), {childList:true,subtree:true});
  prepare();
})();
