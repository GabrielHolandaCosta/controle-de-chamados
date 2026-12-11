'use strict';
function reportTimes(row) {
  const validTime = value => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!validTime(row.start) || !validTime(row.end) || row.end >= row.start) {
    return [row.start, row.end];
  }
  const startDate = new Date(`${row.date}T00:00:00Z`);
  if (Number.isNaN(startDate.getTime())) return [row.start, row.end];
  const nextDate = new Date(startDate);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  const formatDate = value => `${String(value.getUTCDate()).padStart(2, '0')}/${String(value.getUTCMonth() + 1).padStart(2, '0')}/${value.getUTCFullYear()}`;
  return [`${formatDate(startDate)} ${row.start}`, `${formatDate(nextDate)} ${row.end}`];
}
const $=id=>document.getElementById(id);let entries=[],users=[],activeFilters=null;const now=new Date(),pad=n=>String(n).padStart(2,'0');$('single').value=`${now.getFullYear()}-${pad(now.getMonth()+1)}`;
function duration(row){if(!/^\d{2}:\d{2}$/.test(row.start)||!/^\d{2}:\d{2}$/.test(row.end))return 0;const [h,m]=row.start.split(':').map(Number),[eh,em]=row.end.split(':').map(Number);if(h>23||eh>23||m>59||em>59)return 0;return (eh*60+em-h*60-m+1440)%1440-(row._continuationGapMinutes===1?1:0)}function time(n){return `${Math.floor(n/60)}h ${pad(n%60)}min`}function date(d){return d.split('-').reverse().join('/')}function cell(tr,text,label){const td=document.createElement('td');td.dataset.label=label;if(label==='OS'&&text){const number=String(text).trim(),wrap=document.createElement('span'),value=document.createElement('span'),link=document.createElement('a');wrap.className='report-os';value.className='report-os-number';value.textContent=number;link.className='report-os-open';link.title='Abrir chamado no Verdana';link.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 5h6v6M19 5l-9 9"/><path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4"/></svg>';if(/^\d{10}$/.test(number)){link.href='https://medradius.verdanadesk.com/front/ticket.form.php?id='+number;link.target='_blank';link.rel='noopener noreferrer';link.addEventListener('click',event=>{if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();window.openOsOnOtherScreen(link.href)});link.setAttribute('aria-label',`Abrir OS ${number} no Verdana, em outra janela`)}else{link.href='#';link.setAttribute('aria-label',`OS ${number} inválida; clique para ver a orientação`);link.addEventListener('click',event=>{event.preventDefault();$('reportOsError').showModal()})}wrap.append(value,link);td.append(wrap)}else td.textContent=text||'—';tr.append(td)}
function filters(){const mode=$('mode').value,value=$('single').value;let from='',to='';if(mode==='day'){from=to=value}else if(mode==='month'&&/^\d{4}-\d{2}$/.test(value)){const [y,m]=value.split('-').map(Number);from=`${value}-01`;to=`${value}-${pad(new Date(y,m,0).getDate())}`}else if(mode==='year'&&/^\d{4}$/.test(value)){from=`${value}-01-01`;to=`${value}-12-31`}else if(mode==='range'){from=$('from').value;to=$('to').value}if((mode!=='all'&&(!from||!to))||from>to)throw Error('Escolha um período válido para consultar.');return {from,to,user:$('user').value,type:$('reportType').value}}
$('mode').onchange=()=>{const mode=$('mode').value;$('singleLabel').hidden=['range','all'].includes(mode);$('fromLabel').hidden=$('toLabel').hidden=mode!=='range';$('singleText').textContent=mode==='day'?'Data':mode==='year'?'Ano':'Mês';$('single').type=mode==='day'?'date':mode==='year'?'number':'month';$('single').value=mode==='day'?`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`:mode==='year'?String(now.getFullYear()):`${now.getFullYear()}-${pad(now.getMonth()+1)}`;if(mode==='year'){$('single').min='1900';$('single').max='9999'}else{$('single').removeAttribute('min');$('single').removeAttribute('max')}};
function render(){
  const minutes=entries.reduce((sum,row)=>sum+duration(row),0);
  $('count').textContent=entries.length;$('time').textContent=time(minutes);$('count').previousElementSibling.textContent=activeFilters.type==='plantao'?'ATENDIMENTOS DE PLANTÃO':'CHAMADOS REGISTRADOS';
  const selected=users.find(user=>String(user.id)===activeFilters.user);
  $('resultsTitle').textContent=activeFilters.user?`${activeFilters.type==='plantao'?'Plantões':'Chamados'} de ${selected?.displayName||selected?.username||'usuário'}`:`${activeFilters.type==='plantao'?'Plantões':'Chamados'} de todos os usuários`;
  const period=activeFilters;let label='Todas as datas';if(period.mode==='day')label=`Dia ${date(period.from)}`;else if(period.mode==='month')label=`Mês de ${new Date(period.from+'T12:00:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}`;else if(period.mode==='year')label=`Ano de ${period.from.slice(0,4)}`;else if(period.mode==='range')label=`De ${date(period.from)} até ${date(period.to)}`;$('resultsPeriod').textContent=label;
  $('rows').replaceChildren();const grouped=new Map();for(const row of entries){if(!grouped.has(row.date))grouped.set(row.date,[]);grouped.get(row.date).push(row)}
  for(const [day,rows] of grouped){const divider=document.createElement('tr'),heading=document.createElement('th');divider.className='date-divider';heading.colSpan=6;heading.scope='rowgroup';heading.textContent=`${new Date(day+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})} · ${rows.length} ${rows.length===1?'chamado':'chamados'} · ${time(rows.reduce((n,item)=>n+duration(item),0))}`;divider.append(heading);$('rows').append(divider);
    for (const r of rows) {
      const tr = document.createElement('tr');
      [r.service, [r.requester,r.department].filter(Boolean).join(' · '), r.os, r.start, r.end, time(duration(r))]
        .forEach((value,index) => cell(tr,value,['Atendimento','Solicitante / setor','OS','Início','Final','Tempo'][index]));
      if(!activeFilters.user){const person=document.createElement('small');person.className='report-person';person.textContent=r.displayName||r.username;tr.firstElementChild.append(person)}
      const formatted = reportTimes(r);
      if (formatted[1] !== r.end) {
        const detail = document.createElement('small');
        detail.className = 'report-next-day';
        detail.textContent = `dia seguinte · ${formatted[1].split(' ')[0]}`;
        tr.children[4].append(detail);
      }
      $('rows').append(tr);
    }
  }
  $('empty').textContent=activeFilters.type==='plantao'?'Nenhum atendimento de plantão encontrado para estes filtros.':'Nenhum chamado encontrado para estes filtros.';$('empty').hidden=entries.length>0;$('results').hidden=false;
}
async function loadUsers(){try{const response=await fetch('/api/admin/users',{cache:'no-store'});if(response.status===401){location.href='/loginadm';return}if(response.status===403){location.href='/';return}if(!response.ok)throw Error('Não foi possível carregar os usuários.');users=(await response.json()).users.filter(user=>user.role!=='admin');$('user').replaceChildren(new Option('Todos os usuários',''));for(const user of users){const option=new Option(user.displayName || user.username,user.id);option.dataset.username=user.username;$('user').add(option)}document.dispatchEvent(new Event('report-users-ready'));scheduleReport()}catch(error){$('message').textContent=error.message}}
let filterTimer=null,filterRevision=0,filterController=null;
function scheduleReport(){
  clearTimeout(filterTimer);filterRevision++;if(filterController){filterController.abort();filterController=null}activeFilters=null;
  let selected;try{selected=filters();if($('mode').value==='year'&&(+$('single').value<1900||+$('single').value>9999))throw Error('Informe um ano válido.')}catch(error){$('results').hidden=true;$('results').removeAttribute('aria-busy');$('message').textContent=$('mode').value==='range'?'Escolha as datas de início e fim para consultar.':'Escolha um período válido para consultar.';return}
  $('message').textContent='Atualizando relatório…';$('results').setAttribute('aria-busy','true');const revision=filterRevision,selectedMode=$('mode').value;
  filterTimer=setTimeout(()=>load(selected,selectedMode,revision),300);
}
async function load(selected,selectedMode,revision){
  const controller=new AbortController();filterController=controller;
  try{const response=await fetch(`/api/admin/report?${new URLSearchParams(selected)}`,{cache:'no-store',signal:controller.signal});if(revision!==filterRevision)return;if(response.status===401){location.href='/loginadm';return}if(response.status===403){location.href='/';return}const data=await response.json();if(!response.ok)throw Error(data.error||'Não foi possível carregar o relatório.');entries=data.entries;activeFilters={...selected,mode:selectedMode};render();$('message').textContent='Relatório atualizado.'}catch(error){if(error.name==='AbortError'||revision!==filterRevision)return;$('results').hidden=true;$('message').textContent=error.message||'Não foi possível carregar o relatório.'}finally{if(revision===filterRevision){$('results').removeAttribute('aria-busy');filterController=null}}
}
async function excel(exportEntries, exportFilters, format){
  if(!exportEntries.length){$('exportMessage').textContent='Não há atendimentos neste período.';return}
  try{
    $('confirmExport').disabled=true;$('exportMessage').textContent='Preparando Excel…';
    if(!window.ExcelJS)await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';script.onload=resolve;script.onerror=reject;document.head.append(script)});
    const book=new ExcelJS.Workbook(),sheet=format==='detailed'?book.addWorksheet(exportFilters.type==='plantao'?'Plantão':'Chamados realizados'):null,summary=book.addWorksheet('Resumo');
    const user=users.find(u=>String(u.id)===exportFilters.user),period=exportFilters.from?`${date(exportFilters.from)} a ${date(exportFilters.to)}`:'Todas as datas';
    const paint=(row,color,text='FF18241C')=>row.eachCell({includeEmpty:true},cell=>{cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:color}};cell.font={name:'Arial',size:10,bold:true,color:{argb:text}};cell.alignment={vertical:'middle',wrapText:true}});
    const title=(ws,text,width)=>{const row=ws.addRow([text]);ws.mergeCells(row.number,1,row.number,width);row.height=30;paint(row,'FF202A23','FFFFFFFF');return row};
    summary.columns=[{width:32},{width:20},{width:25},{width:30}];
    title(summary,exportFilters.type==='plantao'?'RELATÓRIO DE PLANTÃO':'RELATÓRIO DE CHAMADOS',4);
    for(const [label,value] of [['USUÁRIO',user?.displayName||user?.username||'Todos os usuários'],['PERÍODO',period]]){const row=summary.addRow([label,value]);summary.mergeCells(row.number,2,row.number,4);row.height=27;paint(row,'FFF1F4F2');row.getCell(1).font={name:'Arial',size:10,bold:true,color:{argb:'FF506259'}};row.getCell(2).font={name:'Arial',size:11,bold:true,color:{argb:'FF18241C'}};row.getCell(2).alignment={vertical:'middle',horizontal:'left',wrapText:true}}summary.addRow([]);
    const head=summary.addRow(['USUÁRIO',exportFilters.type==='plantao'?'ATENDIMENTOS':'CHAMADOS','TEMPO REGISTRADO']);head.height=25;paint(head,'FFE8EEEA');
    const people=new Map();for(const row of exportEntries){const person=people.get(row.userId)||{name:row.displayName||row.username,count:0,minutes:0};person.count++;person.minutes+=duration(row);people.set(row.userId,person)}
    for(const person of people.values()){const row=summary.addRow([person.name,person.count,time(person.minutes)]);row.height=23;paint(row,'FFE0F5E5');row.getCell(2).alignment={horizontal:'right',vertical:'middle'}}
    const totalRow=summary.addRow(['TOTAL',exportEntries.length,time(exportEntries.reduce((n,r)=>n+duration(r),0))]);totalRow.height=25;paint(totalRow,'FF5147AD','FFFFFFFF');
    if(sheet){
    sheet.columns=[{width:36},{width:20},{width:28},{width:17},{width:20},{width:20},{width:16},{width:12}];
    title(sheet,exportFilters.type==='plantao'?'ATENDIMENTOS DE PLANTÃO':'CHAMADOS REALIZADOS',8);const info=sheet.addRow([`USUÁRIO: ${user?.displayName||user?.username||'Todos os usuários'}  |  PERÍODO: ${period}`]);sheet.mergeCells(info.number,1,info.number,8);info.height=23;paint(info,'FFF1F4F2');sheet.addRow([]);
    const days=new Map();for(const row of exportEntries){if(!days.has(row.date))days.set(row.date,[]);days.get(row.date).push(row)}
    for(const [day,rows] of days){const dayTitle=sheet.addRow([`ATENDIMENTOS DO DIA — ${date(day)}  ·  ${rows.length} ${rows.length===1?'CHAMADO':'CHAMADOS'}`]);sheet.mergeCells(dayTitle.number,1,dayTitle.number,8);dayTitle.height=25;paint(dayTitle,'FF202A23','FFFFFFFF');const heading=sheet.addRow([exportFilters.user?'ATENDIMENTO REALIZADOS':'ATENDIMENTO / USUÁRIO','SOLICITANTE','SETOR SOLICITANTE','CHAMADO ABERTO','INÍCIO','FINAL','OS','TOTAL']);heading.height=24;paint(heading,'FFE8EEEA');
      for(const r of rows){const row=sheet.addRow([exportFilters.user?r.service:`${r.displayName||r.username} — ${r.service}`,r.requester,r.department,r.opened,...reportTimes(r),r.os,time(duration(r))]);const osNumber=String(r.os||'').trim();if(/^\d{10}$/.test(osNumber))row.getCell(7).value={text:osNumber,hyperlink:'https://medradius.verdanadesk.com/front/ticket.form.php?id='+osNumber,tooltip:'Abrir chamado no Verdana'};row.height=Math.min(400,Math.max(32,15*Math.max(Math.ceil(String(r.service||'').length/40),Math.ceil(String(r.requester||'').length/21),Math.ceil(String(r.department||'').length/22))));row.eachCell({includeEmpty:true},(c,i)=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF35E840'}};c.font={name:'Arial',size:10,bold:i===8,underline:i===7&&/^\d{10}$/.test(osNumber),color:{argb:i===7&&/^\d{10}$/.test(osNumber)?'FF173FA6':'FF18241C'}};c.alignment={vertical:'middle',horizontal:i>=4?'center':'left',wrapText:true};c.border={bottom:{style:'hair',color:{argb:'FFBBDAC2'}}}})}
      const foot=sheet.addRow(['','','','','','','TOTAL DO DIA',time(rows.reduce((n,r)=>n+duration(r),0))]);foot.height=24;paint(foot,'FF202A23','FFFFFFFF');sheet.addRow([]);
    }
    const grand=sheet.addRow(['','','','','','','TOTAL GERAL',time(exportEntries.reduce((n,r)=>n+duration(r),0))]);grand.height=26;paint(grand,'FF5147AD','FFFFFFFF');sheet.views=[{state:'frozen',ySplit:3}];}
    summary.views=[{state:'frozen',ySplit:5}];
    const buf=await book.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=document.createElement('a');a.href=url;a.download=exportFilters.type==='plantao'?'relatorio-plantao.xlsx':'relatorio-chamados.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('exportDialog').close();$('message').textContent='Excel exportado.';
  }catch(error){console.error(error);$('exportMessage').textContent='Não foi possível exportar. Confira sua conexão e tente novamente.'}finally{$('confirmExport').disabled=false}
}

for(const id of ['user','reportType','mode','single','from','to']){const control=$(id);control.addEventListener('change',scheduleReport);if(control.tagName==='INPUT')control.addEventListener('input',scheduleReport)}$('export').onclick=openExport;loadUsers();
function openExport(){
  $('exportMessage').textContent='';$('exportUser').replaceChildren(new Option('Todos os usuários','__all__'));for(const user of users)$('exportUser').add(new Option(user.displayName || user.username,user.id));$('exportUser').value=$('user').value||'__all__';$('exportType').value=$('reportType').value;document.querySelector(`input[name="exportFormat"][value="${$('exportType').value==='plantao'?'official':'official-calls'}"]`).checked=true;$('exportMode').value='month';updateExportMode();const currentDate=new Date();$('exportSingle').value=`${currentDate.getFullYear()}-${pad(currentDate.getMonth()+1)}`;$('exportDialog').showModal();
  updateExportFormats();
}
function updateExportFormats() {
  const isPlantao = $('exportType').value === 'plantao';
  const options = [...document.querySelectorAll('input[name="exportFormat"]')];
  for (const option of options) {
    const available = isPlantao ? option.value === 'official' : option.value !== 'official';
    option.disabled = !available;
    option.closest('label').hidden = !available;
  }
  const selected = options.find(option => option.checked && !option.disabled);
  if (!selected) options.find(option => option.value === (isPlantao ? 'official' : 'official-calls')).checked = true;
  updateExportUsers();
}
$('exportType').addEventListener('change', updateExportFormats);
function updateExportUsers() {
  // Todos os usuários podem ser exportados em qualquer formato.
}
document.querySelectorAll('input[name="exportFormat"]').forEach(option => option.addEventListener('change', updateExportUsers));
function updateExportMode(){const mode=$('exportMode').value;$('exportSingleLabel').hidden=!['day','month','year'].includes(mode);$('exportRange').hidden=mode!=='range';$('exportSingleText').textContent=mode==='day'?'Data':mode==='year'?'Ano':'Mês';$('exportSingle').type=mode==='day'?'date':mode==='year'?'number':'month';$('exportSingle').value=mode==='day'?`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`:mode==='year'?String(now.getFullYear()):`${now.getFullYear()}-${pad(now.getMonth()+1)}`;if(mode==='year'){$('exportSingle').min='1900';$('exportSingle').max='9999'}else{$('exportSingle').removeAttribute('min');$('exportSingle').removeAttribute('max')}}
$('exportMode').onchange=updateExportMode;
$('exportForm').onsubmit=async event=>{event.preventDefault();try{const user=$('exportUser').value,mode=$('exportMode').value,value=$('exportSingle').value;let from='',to='';if(!user)throw Error('Selecione um usuário.');if(mode==='current'){if(!activeFilters)throw Error('Escolha outro período ou selecione um usuário na tela.');({from,to}=activeFilters)}else if(mode==='day'){from=to=value}else if(mode==='month'&&/^\d{4}-\d{2}$/.test(value)){const[y,m]=value.split('-').map(Number);from=`${value}-01`;to=`${value}-${pad(new Date(y,m,0).getDate())}`}else if(mode==='year'&&/^\d{4}$/.test(value)){from=`${value}-01-01`;to=`${value}-12-31`}else if(mode==='range'){from=$('exportFrom').value;to=$('exportTo').value}if(mode!=='all'&&mode!=='current'&&(!from||!to)||from>to)throw Error('Informe um período válido.');$('confirmExport').disabled=true;$('exportMessage').textContent='Buscando chamados…';const format=document.querySelector('input[name="exportFormat"]:checked').value;
if(format==='official'){
  if($('exportType').value!=='plantao')throw Error('Selecione Plantão para exportar a planilha oficial.');
  await exportOfficialPlantao({user:user==='__all__'?'':user,from,to});
  $('exportDialog').close();$('message').textContent='Planilha oficial exportada.';return;
}
const selected={user:user==='__all__'?'':user,from,to,type:$('exportType').value},response=await fetch(`/api/admin/report?${new URLSearchParams(selected)}`,{cache:'no-store'});if(response.status===401){location.href='/loginadm';return}if(response.status===403){location.href='/';return}const data=await response.json();if(!response.ok)throw Error(data.error||'Não foi possível carregar os chamados.');if(format==='official-calls'){await window.officialCalls.download(data.entries,'relatorio-chamados.xlsx');$('exportDialog').close();$('message').textContent='Planilha de chamados exportada.'}else await excel(data.entries,selected,format)}catch(error){$('exportMessage').textContent=error.message}finally{$('confirmExport').disabled=false}};
document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>$(button.dataset.close).close()));
