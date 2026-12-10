(() => {
  const areas=document.querySelector('.work-area-switch');
  if(!areas)return;
  const button=document.createElement('button');button.type='button';button.className='pending-open';button.setAttribute('aria-haspopup','dialog');
  button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8M8 3h8v3H8zM7 5H5v16h14V5h-2M8 11h8M8 15h8"/></svg><span>Pendências</span><b class="pending-count" hidden></b>';
  areas.append(button);
  const dialog=document.createElement('dialog');dialog.className='pending-dialog';dialog.setAttribute('aria-labelledby','pendingTitle');
  dialog.innerHTML='<div class="pending-head"><div><p class="pending-kicker">PARA CONFERIR</p><h2 id="pendingTitle">Pendências</h2><p>Itens que podem precisar de atenção nesta área. Preencher é opcional.</p></div><button type="button" class="pending-close" aria-label="Fechar pendências">×</button></div><p class="pending-status" role="status" aria-live="polite"></p><div class="pending-list"></div>';
  document.body.append(dialog);
  const list=dialog.querySelector('.pending-list'),status=dialog.querySelector('.pending-status'),badge=button.querySelector('.pending-count');
  const has=value=>String(value??'').trim().length>0;
  function collect(){
    if(typeof records==='undefined')return [];
    const result=[];
    for(const [date,rows] of Object.entries(records))if(Array.isArray(rows))rows.forEach((row,index)=>{
      if(!row||![row.service,row.requester,row.department,row.start,row.end,row.os].some(has))return;
      const missing=[];
      if(!has(row.service))missing.push('Descrição');
      if(!has(row.start))missing.push('Início');
      if(!has(row.end))missing.push('Final');
      if(String(row.opened||'').toUpperCase()==='SIM'&&!has(row.os))missing.push('OS');
      if(missing.length)result.push({date,row,index,missing});
    });
    return result.sort((a,b)=>b.date.localeCompare(a.date)||a.index-b.index);
  }
  function updateBadge(){const count=collect().length;badge.hidden=count===0;badge.textContent=count>99?'99+':String(count);button.setAttribute('aria-label',count?`Pendências: ${count} ${count===1?'atendimento para conferir':'atendimentos para conferir'}`:'Pendências');}
  function render(){const items=collect();list.replaceChildren();status.textContent=items.length?`${items.length} ${items.length===1?'atendimento para conferir':'atendimentos para conferir'}, em todas as datas.`:'Tudo em dia! Nenhum atendimento para conferir.';
    for(const item of items){const card=document.createElement('button');card.type='button';card.className='pending-item';const title=document.createElement('strong'),detail=document.createElement('span'),date=document.createElement('time');title.textContent=item.row.service||'Sem descrição';detail.textContent=`Conferir: ${item.missing.join(', ')}`;date.dateTime=item.date;date.textContent=item.date.split('-').reverse().join('/');card.append(title,detail,date);
      card.onclick=()=>{dialog.close();document.dispatchEvent(new CustomEvent('calls:show-date',{detail:{date:item.date}}));document.getElementById('clearFilter').click();const filter=document.getElementById('filterDate');filter.value=item.date;filter.dispatchEvent(new Event('change',{bubbles:true}));requestAnimationFrame(()=>{const day=[...document.querySelectorAll('#days .day-card')].find(el=>el.dataset.date===item.date);if(!day)return;const row=item.row._id?[...day.querySelectorAll('tbody tr')].find(el=>el.dataset.callId===item.row._id):day.querySelectorAll('tbody tr')[item.index];const summary=row?.querySelector('.mobile-call-summary');if(matchMedia('(max-width: 700px)').matches&&summary?.getAttribute('aria-expanded')==='false')summary.click();const target=row||day;target.classList.add('global-search-highlight');target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});setTimeout(()=>target.classList.remove('global-search-highlight'),2500)});};list.append(card);
    }
  }
  button.onclick=()=>{updateBadge();render();dialog.showModal()};dialog.querySelector('.pending-close').onclick=()=>dialog.close();dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
  let timer;const queue=()=>{clearTimeout(timer);timer=setTimeout(updateBadge,100)};
  new MutationObserver(queue).observe(document.getElementById('days'),{childList:true,subtree:true});document.addEventListener('input',event=>{if(event.target.closest('#days'))queue()});window.addEventListener('calls:saved',queue);queue();
})();
