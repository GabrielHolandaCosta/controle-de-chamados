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
async function excel(exportEntries, exportFilters){
  if(!exportEntries.length){$('exportMessage').textContent='Não há atendimentos neste período.';return}
  try {
    $('confirmExport').disabled=true;$('exportMessage').textContent='Preparando Excel…';
    if(!window.ExcelJS)await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';script.onload=resolve;script.onerror=reject;document.head.append(script)});
    const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('Resumo');
    sheet.pageSetup={paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0};
    sheet.columns=[{width:9.14},{width:9.14},{width:38},{width:22},{width:28}];
    const border={style:'thin',color:{argb:'FF000000'}};
    const style=(cell,shaded=false)=>{cell.font={name:'Calibri',size:11,color:{argb:'FF000000'}};cell.alignment={horizontal:'center',vertical:'middle',wrapText:true};cell.border={top:border,bottom:border,left:border,right:border};if(shaded)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE5E5E5'}}};
    const user=users.find(u=>String(u.id)===exportFilters.user),name=user?.displayName||user?.username||'Todos os usuários',period=exportFilters.from?`${date(exportFilters.from)} a ${date(exportFilters.to)}`:'Todas as datas';
    sheet.mergeCells('C2:E4');const title=sheet.getCell('C2');title.value=`RESUMO DE CHAMADOS - ${period} - ${name}`;title.font={name:'Calibri',size:18,bold:true,color:{argb:'FF000000'}};title.alignment={horizontal:'center',vertical:'middle',wrapText:true};
    ['USUÁRIO','CHAMADOS','TEMPO REGISTRADO'].forEach((text,i)=>{const cell=sheet.getCell(5,i+3);style(cell);cell.value=text;cell.font={...cell.font,bold:true};});sheet.getRow(5).height=30;
    const people=new Map();for(const row of exportEntries){const person=people.get(row.userId)||{name:row.displayName||row.username,count:0,minutes:0};person.count++;person.minutes+=duration(row);people.set(row.userId,person)}
    let number=6;for(const person of [...people.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))){for(let col=3;col<=5;col++)style(sheet.getCell(number,col),(number-6)%2===1);sheet.getCell(number,3).value=person.name;sheet.getCell(number,4).value=person.count;sheet.getCell(number,5).value=person.minutes/1440;sheet.getCell(number,5).numFmt='[h]:mm';sheet.getRow(number).height=25;number++}
    const sumMinutes=exportEntries.reduce((n,r)=>n+duration(r),0);for(let col=3;col<=5;col++){const cell=sheet.getCell(number,col);style(cell);cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFFF00'}};cell.font={...cell.font,bold:true}}sheet.getCell(number,3).value='TOTAL';sheet.getCell(number,4).value={formula:`SUM(D6:D${number-1})`,result:exportEntries.length};sheet.getCell(number,5).value={formula:`SUM(E6:E${number-1})`,result:sumMinutes/1440};sheet.getCell(number,5).numFmt='[h]:mm';sheet.getRow(number).height=25;
    book.calcProperties.fullCalcOnLoad=true;const buf=await book.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=document.createElement('a');a.href=url;a.download='resumo-chamados.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('exportDialog').close();$('message').textContent='Excel exportado.';
  } catch(error){console.error(error);$('exportMessage').textContent='Não foi possível exportar. Confira sua conexão e tente novamente.'}finally{$('confirmExport').disabled=false}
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
const selected={user:user==='__all__'?'':user,from,to,type:$('exportType').value},response=await fetch(`/api/admin/report?${new URLSearchParams(selected)}`,{cache:'no-store'});if(response.status===401){location.href='/loginadm';return}if(response.status===403){location.href='/';return}const data=await response.json();if(!response.ok)throw Error(data.error||'Não foi possível carregar os chamados.');if(format==='official-calls'){await window.officialCalls.download(data.entries,'relatorio-chamados.xlsx');$('exportDialog').close();$('message').textContent='Planilha de chamados exportada.'}else await excel(data.entries,selected)}catch(error){$('exportMessage').textContent=error.message}finally{$('confirmExport').disabled=false}};
document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>$(button.dataset.close).close()));
