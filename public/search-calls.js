(() => {
  const controls = document.querySelector('.controls');
  if (!controls) return;
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'global-search-open';
  button.setAttribute('aria-label', 'Buscar atendimentos'); button.title = 'Buscar atendimentos';
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4 4"/></svg>';
  const areas = document.querySelector('.work-area-switch');
  if (areas) areas.append(button); else controls.before(button);
  const dialog = document.createElement('dialog'); dialog.className = 'global-search-dialog';
  dialog.setAttribute('aria-labelledby', 'globalSearchTitle');
  dialog.innerHTML = '<div class="global-search-head"><div><p class="global-search-kicker">BUSCA GERAL</p><h2 id="globalSearchTitle">Encontrar atendimento</h2><p>Pesquise em todas as datas desta área.</p></div><button type="button" class="global-search-close" aria-label="Fechar busca">×</button></div><label for="globalSearchInput">Descrição, solicitante, setor ou OS</label><input id="globalSearchInput" type="search" autocomplete="off" placeholder="Digite para pesquisar"><p class="global-search-status" role="status" aria-live="polite">Digite para iniciar a busca.</p><div class="global-search-results"></div>';
  document.body.append(dialog);
  const input = dialog.querySelector('input'), status = dialog.querySelector('.global-search-status'), list = dialog.querySelector('.global-search-results');
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
  function search() {
    const query = normalize(input.value); list.replaceChildren();
    if (!query) { status.textContent = 'Digite para iniciar a busca.'; return; }
    if (typeof records === 'undefined') { status.textContent = 'Aguarde o carregamento dos atendimentos.'; return; }
    const matches = [];
    for (const [date, rows] of Object.entries(records)) {
      if (!Array.isArray(rows)) continue;
      rows.forEach((row, index) => {
        if (row && [row.service,row.requester,row.department,row.os].some(value => normalize(value).includes(query))) matches.push({date,row,index});
      });
    }
    matches.sort((a,b) => b.date.localeCompare(a.date) || a.index-b.index);
    status.textContent = matches.length ? `${matches.length} ${matches.length === 1 ? 'atendimento encontrado' : 'atendimentos encontrados'}.` : 'Nenhum atendimento encontrado.';
    for (const match of matches) {
      const result = document.createElement('button'); result.type = 'button'; result.className = 'global-search-result';
      const title=document.createElement('strong'),detail=document.createElement('span'),dateLabel=document.createElement('time');
      title.textContent=match.row.service || 'Atendimento sem descrição';
      detail.textContent=[match.row.requester,match.row.department,match.row.os && `OS ${match.row.os}`].filter(Boolean).join(' · ') || 'Sem informações adicionais';
      dateLabel.dateTime=match.date; dateLabel.textContent=match.date.split('-').reverse().join('/');
      result.append(title,detail,dateLabel);
      result.onclick=()=>{
        dialog.close();
        const clear=document.getElementById('clearFilter'),filter=document.getElementById('filterDate');
        document.dispatchEvent(new CustomEvent('calls:show-date',{detail:{date:match.date}}));
        clear.click(); filter.value=match.date; filter.dispatchEvent(new Event('change',{bubbles:true}));
        requestAnimationFrame(()=>{const card=[...document.querySelectorAll('#days .day-card')].find(el=>el.dataset.date===match.date);if(!card)return;const row=match.row._id?[...card.querySelectorAll('tbody tr')].find(el=>el.dataset.callId===match.row._id):card.querySelectorAll('tbody tr')[match.index];const summary=row?.querySelector('.mobile-call-summary');if(matchMedia('(max-width: 700px)').matches&&summary?.getAttribute('aria-expanded')==='false')summary.click();const target=row||card;target.classList.add('global-search-highlight');target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});setTimeout(()=>target.classList.remove('global-search-highlight'),2500);});
      };
      list.append(result);
    }
  }
  button.onclick=()=>{input.value='';search();dialog.showModal();input.focus()};
  dialog.querySelector('.global-search-close').onclick=()=>dialog.close();
  input.addEventListener('input',search);
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
})();
