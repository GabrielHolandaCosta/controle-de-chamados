(() => {
  const button = document.createElement('button');
  const isPlantao = document.documentElement.dataset.area === 'plantao';
  button.type = 'button'; button.className = 'plantao-export'; button.textContent = isPlantao ? 'Exportar plantão' : 'Exportar chamados';
  const access = document.querySelector('.verdana-access');
  const actions = document.createElement('div');
  actions.className = 'plantao-actions';
  access.before(actions);
  actions.append(access, button);
  const dialog = document.createElement('dialog'); dialog.className = 'plantao-dialog';
  dialog.setAttribute('aria-labelledby', 'plantaoExportTitle');
  dialog.innerHTML = '<p class="eyebrow">EXPORTAR EXCEL</p><h2 id="plantaoExportTitle">Exportar plantão</h2><p>Escolha o período dos atendimentos que deseja baixar.</p><label>Período<select id="plantaoPeriod"><option value="month">Mês</option><option value="day">Dia</option><option value="range">Intervalo</option><option value="all">Todas as datas</option></select></label><label class="plantao-month">Mês<input type="month" id="plantaoMonth"></label><label class="plantao-day" hidden>Dia<input type="date" id="plantaoDay"></label><div class="plantao-range" hidden><label>De<input type="date" id="plantaoFrom"></label><label>Até<input type="date" id="plantaoTo"></label></div><p class="status" role="status" aria-live="polite"></p><div class="plantao-dialog-actions"><button type="button" class="cancel">Cancelar</button><button type="button" class="confirm">Baixar Excel</button></div>';
  dialog.querySelector('#plantaoExportTitle').textContent = isPlantao ? 'Exportar plantão' : 'Exportar chamados';
  document.body.append(dialog);
  const period=dialog.querySelector('#plantaoPeriod'), status=dialog.querySelector('.status');
  const field=name=>dialog.querySelector('#plantao'+name);
  const update=()=>{dialog.querySelector('.plantao-month').hidden=period.value!=='month';dialog.querySelector('.plantao-day').hidden=period.value!=='day';dialog.querySelector('.plantao-range').hidden=period.value!=='range';status.textContent=''};
  period.onchange=update;
  button.onclick=()=>{const now=new Date(), local=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;period.value='month';field('Month').value=local.slice(0,7);field('Day').value=local;field('From').value='';field('To').value='';update();dialog.showModal()};
  dialog.querySelector('.cancel').onclick=()=>dialog.close();
  if(isPlantao){const official=dialog.querySelector('.confirm');official.onclick=async()=>{
    let from='',to='';if(period.value==='month'){const month=field('Month').value;if(!month){status.textContent='Escolha um mês.';return}const [y,m]=month.split('-').map(Number);from=month+'-01';to=month+'-'+String(new Date(y,m,0).getDate()).padStart(2,'0')}
    if(period.value==='day'){from=to=field('Day').value;if(!from){status.textContent='Escolha um dia.';return}}
    if(period.value==='range'){from=field('From').value;to=field('To').value;if(!from||!to||from>to){status.textContent='Escolha as datas de início e fim em ordem.';return}}
    official.disabled=true;status.textContent='Preparando planilha oficial…';try{
      await exportPersonalOfficialPlantao(from,to);status.textContent='Planilha oficial exportada.';
    }catch(error){status.textContent=error.message||'Não foi possível exportar a planilha oficial.'}finally{official.disabled=false}
  };}

  function exportGroups() {
    const dayGroups = Object.entries(records).filter(([, rows]) => Array.isArray(rows) && rows.length);
    if (!isPlantao) return dayGroups;

    const entries = dayGroups.flatMap(([date, rows]) => rows.map(row => ({ ...row, date })));
    const mergedGroups = new Map();
    for (const entry of window.mergePlantaoContinuations(entries)) {
      if (!mergedGroups.has(entry.date)) mergedGroups.set(entry.date, []);
      mergedGroups.get(entry.date).push(entry);
    }
    return [...mergedGroups];
  }

  if(!isPlantao) dialog.querySelector('.confirm').onclick=async()=>{
    let from='',to='';
    if(period.value==='month'){const month=field('Month').value;if(!month){status.textContent='Escolha um mês.';return}from=month+'-01';const [y,m]=month.split('-').map(Number);to=month+'-'+String(new Date(y,m,0).getDate()).padStart(2,'0')}
    if(period.value==='day'){from=to=field('Day').value;if(!from){status.textContent='Escolha um dia.';return}}
    if(period.value==='range'){from=field('From').value;to=field('To').value;if(!from||!to||from>to){status.textContent='Escolha as datas de início e fim em ordem.';return}}
    const confirm=dialog.querySelector('.confirm');confirm.disabled=true;status.textContent='Preparando planilha…';
    try {
      const groups = exportGroups().filter(([date]) => (!from || date >= from) && (!to || date <= to));
      if (!groups.length) {
        status.textContent = isPlantao ? 'Não há atendimentos de plantão nesse período.' : 'Não há chamados nesse período.';
        return;
      }
      if (isPlantao) {
        await exportExcel(`plantao-${from || 'todos'}${to && to !== from ? '-a-' + to : ''}.xlsx`, groups);
        status.textContent = document.getElementById('saveStatus').textContent === 'Excel exportado ✓' ? 'Planilha exportada.' : 'Não foi possível exportar. Tente novamente.';
      } else {
        const session=await (await fetch('/api/session',{cache:'no-store'})).json();
        const entries=groups.flatMap(([date,rows])=>rows.map(row=>({...row,date,userId:session.user.id,displayName:session.user.displayName||session.user.username})));
        await window.officialCalls.download(entries,`chamados-${from || 'todos'}${to && to !== from ? '-a-' + to : ''}.xlsx`);
        status.textContent='Planilha exportada.';
      }
    } catch {
      status.textContent = 'Não foi possível exportar. Tente novamente.';
    } finally {
      confirm.disabled = false;
    }
  };
})();
