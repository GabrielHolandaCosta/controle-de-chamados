const $=id=>document.getElementById(id),fields=['service','requester','department','opened','start','end','os'],heads=['ATENDIMENTO REALIZADOS','SOLICITANTE','SETOR SOLICITANTE','CHAMADO ABERTO','INÍCIO','FINAL','OS','TOTAL'];let records={},currentUser;const pad=n=>String(n).padStart(2,'0'),localDate=(now=new Date())=>`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`,displayDate=v=>new Date(v+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric'});
async function api(route,options={}){const response=await fetch(route,{headers:{'Content-Type':'application/json',...(options.headers||{})},...options});if(response.status===401){location.href='/loginadm';throw new Error('Sessão encerrada')}if(response.status===204)return{};const data=await response.json();if(!response.ok)throw new Error(data.error||'Não foi possível concluir a operação.');return data}function mins(r){if(!r.start||!r.end)return 0;let[a,b]=r.start.split(':').map(Number),[c,d]=r.end.split(':').map(Number),v=c*60+d-a*60-b;return (v<0?v+1440:v)-(r._continuationGapMinutes===1?1:0)}function duration(r){const v=mins(r);return`${pad(Math.floor(v/60))}:${pad(v%60)}`}function total(list){const v=list.reduce((s,r)=>s+mins(r),0);return`${pad(Math.floor(v/60))}:${pad(v%60)}`}function updateGrandTotal(){const value=total(Object.values(records).flat());const [hours,minutes]=value.split(':').map(Number);const output=$( 'grandTotal' );output.textContent=`${hours}h ${pad(minutes)}min`;output.setAttribute('aria-label',`${hours} ${hours===1?'hora':'horas'} e ${minutes} ${minutes===1?'minuto':'minutos'}`)}const pendingChangedCallIds=new Set();let persistTimer,deferredReconciliation=null,interactionUntil=0,deferredTimer;
function callsInteractionActive(){const active=document.activeElement;return Date.now()<interactionUntil||Boolean(active?.closest('#days')&&active.matches('input,select,textarea'))||Boolean(document.querySelector('.call-link-dialog[open],.call-link-confirm-dialog[open],.call-row.dragging'))}
function markCallsInteraction(){interactionUntil=Date.now()+1200;clearTimeout(deferredTimer);deferredTimer=setTimeout(applyDeferredCalls,1250)}
function applyDeferredCalls(){if(!deferredReconciliation||callsInteractionActive())return;const next=deferredReconciliation;deferredReconciliation=null;const scrollPosition=window.scrollY;records=next.records||records;render();requestAnimationFrame(()=>window.scrollTo({top:scrollPosition,behavior:'auto'}));$('saveStatus').textContent='Atualização compartilhada recebida ✓';window.dispatchEvent(new CustomEvent('calls:interaction-ended'))}
document.addEventListener('input',event=>{if(event.target.matches('#days input,#days select,#days textarea'))markCallsInteraction()},true);document.addEventListener('focusin',event=>{if(event.target.matches('#days input,#days select,#days textarea'))markCallsInteraction()});document.addEventListener('focusout',event=>{if(event.target.matches('#days input,#days select,#days textarea')){interactionUntil=Date.now()+700;clearTimeout(deferredTimer);deferredTimer=setTimeout(applyDeferredCalls,750)}});
let editRevision=0, saveQueue=Promise.resolve();
async function persist(changedCallIds=[]){changedCallIds.filter(Boolean).forEach(id=>pendingChangedCallIds.add(id));const task=saveQueue.catch(()=>{}).then(async()=>{const changes=[...pendingChangedCallIds];const revision=editRevision;const snapshot=JSON.stringify(records);const result=await api('/api/calls',{method:'PUT',body:JSON.stringify({records:JSON.parse(snapshot),changedCallIds:changes})});if(revision===editRevision)changes.forEach(id=>pendingChangedCallIds.delete(id));const reconciled=result.records&&JSON.stringify(result.records)!==snapshot;if(reconciled&&revision===editRevision){if(callsInteractionActive())deferredReconciliation={...result,revision};else{const scrollPosition=window.scrollY;records=result.records;render();requestAnimationFrame(()=>window.scrollTo({top:scrollPosition,behavior:'auto'}))}}if(revision===editRevision)$('saveStatus').textContent='Salvo na conta ✓';window.dispatchEvent(new CustomEvent('calls:saved',{detail:result}));return result});saveQueue=task;return task}function schedulePersist(callId){editRevision++;deferredReconciliation=null;if(callId)pendingChangedCallIds.add(callId);clearTimeout(persistTimer);markCallsInteraction();$('saveStatus').textContent='Salvando...';persistTimer=setTimeout(()=>persist().catch(()=>{$('saveStatus').textContent='Não foi possível salvar agora'}),650)}function days(){const filter=$('filterDate').value;return Object.keys(records).filter(d=>!filter||d===filter).sort()}
function render(){const root=$('days');root.innerHTML='';const shown=days();$('emptyState').hidden=shown.length>0;updateGrandTotal();shown.forEach(date=>{const data=records[date],f=$('dayTemplate').content.cloneNode(true),body=f.querySelector('tbody');f.querySelector('.day-title').textContent=displayDate(date);f.querySelector('.day-count').textContent=`${data.length} chamados`;f.querySelector('.day-total').textContent=total(data);f.querySelector('.footer-total').textContent=total(data);f.querySelector('.clear-day').onclick=async()=>{if(confirm(`Apagar os chamados de ${displayDate(date)}?`)){delete records[date];await persist();render()}};const exp=f.querySelector('.export-button');exp.textContent='Exportar Excel ↓';exp.onclick=()=>exportExcel(`chamados-${date}.xlsx`,[[date,data]]);data.forEach((row,index)=>{const q=$('rowTemplate').content.cloneNode(true),durationCell=q.querySelector('.duration');fields.forEach(field=>{const input=q.querySelector(`[data-field="${field}"]`);input.value=row[field]||'';input.oninput=async()=>{records[date][index][field]=input.value;durationCell.textContent=duration(records[date][index]);const card=input.closest('.day-card'),sum=total(records[date]);card.querySelector('.day-total').textContent=sum;card.querySelector('.footer-total').textContent=sum;updateGrandTotal();await persist()}});durationCell.textContent=duration(row);q.querySelector('.delete-row').onclick=async()=>{if(!confirm(`Tem certeza que deseja excluir o chamado “${row.service||'Sem descrição'}”?`))return;records[date].splice(index,1);if(!records[date].length)delete records[date];await persist();render()};body.append(q)});root.append(f)})}
function exportOvernightTimes(day, row) {
  const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (document.documentElement.dataset.area !== 'plantao' ||
      !validTime.test(row.start || '') || !validTime.test(row.end || '') ||
      row.end >= row.start || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    return [row.start || '', row.end || ''];
  }
  const start = new Date(day + 'T00:00:00Z');
  if (Number.isNaN(start.getTime()) || start.toISOString().slice(0, 10) !== day) {
    return [row.start, row.end];
  }
  const startDate = day.split('-').reverse().join('/');
  start.setUTCDate(start.getUTCDate() + 1);
  const endDate = start.toISOString().slice(0, 10).split('-').reverse().join('/');
  return [startDate + ' ' + row.start, endDate + ' ' + row.end];
}

function importTime(value) {
  const text = String(value || '').trim();
  const match = text.match(/^\d{2}\/\d{2}\/\d{4} (\d{2}:\d{2})$/);
  return match ? match[1] : text;
}

function loadExcel(){return new Promise((ok,no)=>{if(window.ExcelJS)return ok();const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';s.onload=ok;s.onerror=no;document.head.append(s)})}async function exportExcel(filename,groups){try{$('saveStatus').textContent='Preparando Excel...';await loadExcel();const book=new ExcelJS.Workbook(),sheet=book.addWorksheet(document.documentElement.dataset.area==='plantao'?'Plantão':'Chamados realizados');sheet.columns=[{width:36},{width:20},{width:28},{width:17},{width:document.documentElement.dataset.area==='plantao'?20:11},{width:document.documentElement.dataset.area==='plantao'?20:11},{width:16},{width:12}];groups.sort((a,b)=>a[0].localeCompare(b)).forEach(([date,data],index)=>{const title=sheet.addRow([`${document.documentElement.dataset.area==='plantao'?'PLANTÃO DO DIA':'ATENDIMENTOS DO DIA'} — ${displayDate(date).toUpperCase()}`]);sheet.mergeCells(`A${title.number}:H${title.number}`);title.height=25;title.getCell(1).font={bold:true,size:13,color:{argb:'FFFFFFFF'}};title.getCell(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF202A23'}};const header=sheet.addRow(heads);header.eachCell(c=>{c.font={bold:true,size:10};c.alignment={horizontal:'center'};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF3F5F4'}}});data.forEach(r=>{const [start, end]=exportOvernightTimes(date,r);const row=sheet.addRow([r.service||'',r.requester||'',r.department||'',r.opened||'SIM',start,end,r.os||'',duration(r)]);row.eachCell((c,i)=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF35E840'}};c.font={size:10,bold:i===8};c.alignment={horizontal:i<=3?'left':'center'}})});const foot=sheet.addRow(['','','','','','','TOTAL DO DIA',total(data)]);foot.eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF202A23'}};c.font={bold:true,color:{argb:'FFFFFFFF'}}});if(index<groups.length-1)sheet.addRow([])});const all=groups.flatMap(g=>g[1]),summary=sheet.addRow(['','','','','','','TOTAL GERAL',total(all)]);summary.eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF6257DB'}};c.font={bold:true,color:{argb:'FFFFFFFF'}}});const buffer=await book.xlsx.writeBuffer(),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));a.download=filename;a.click();URL.revokeObjectURL(a.href);$('saveStatus').textContent='Excel exportado ✓'}catch{$('saveStatus').textContent='Não foi possível criar o Excel'}}
function addAccountControls(){const logout=document.createElement('button');logout.textContent=`Sair (${currentUser.username})`;logout.className='quiet-button';logout.onclick=async()=>{await api('/api/logout',{method:'POST'});location.href='/loginadm'};$('saveStatus').after(logout);if(currentUser.role==='admin'){const create=document.createElement('button');create.textContent='Criar usuário';create.className='quiet-button';create.onclick=async()=>{const username=prompt('Nome de usuário:');if(!username)return;const password=prompt('Senha inicial:');if(!password)return;try{await api('/api/admin/users',{method:'POST',body:JSON.stringify({username,password})});alert('Usuário criado com sucesso.')}catch(error){alert(error.message)}};$('clearFilter').after(create)}}
async function start(){try{const session=await api('/api/session');if(!session.user){location.href='/loginadm';return}currentUser=session.user;const data=await api('/api/calls');records=data.records||{};$('newDate').value=localDate();$('addRowButton').onclick=async()=>{const date=$('newDate').value;if(!date)return;
if (document.documentElement.dataset.area === 'plantao') {
  try {
    const { weeks } = await api(`/api/plantao/weeks?from=${date}&to=${date}`);
    if (!weeks.some(week => String(week.userId) === String(currentUser.id))) {
      window.showPlantaoScheduleWarning(date, weeks[0] || null);
      return;
    }
  } catch (error) { $('saveStatus').textContent = error.message || 'Não foi possível consultar sua escala.'; return; }
}
records[date]??=[];const row = { opened: 'NÃO' };
records[date].push(row);
if (document.documentElement.dataset.area === 'plantao' && $('filterDate').value) $('filterDate').value = date;
if (mobileLayout.matches) {
  expandedCalls.add(row);
  if ($('filterDate').value) $('filterDate').value = date;
  render();
  $('days').querySelector(`[data-date="${date}"] tbody tr:last-child .mobile-call-summary`)?.scrollIntoView({ block: 'nearest' });
  schedulePersist();
} else {
  await persist();
  render();
}};$('filterDate').onchange=render;$('clearFilter').onclick=()=>{$('filterDate').value='';render()};const all=document.createElement('button');all.textContent='Exportar tudo em Excel ↓';all.className='export-button';all.hidden=true;all.style.height='32px';all.onclick=()=>exportExcel('todos-os-chamados.xlsx',Object.entries(records));$('clearFilter').after(all);addAccountControls();$('saveStatus').textContent='Histórico carregado ✓';render()}catch(error){$('saveStatus').textContent=error.message}}
start();
api('/api/session').then(session=>{if(session.user?.role==='admin')location.href='/admin'});

const idlePanels=new Set();
const todayFilterButton=document.createElement('button');
todayFilterButton.type='button';
todayFilterButton.className='quiet-button';
todayFilterButton.textContent='Hoje';
todayFilterButton.onclick=()=>{const now=new Date();$('filterDate').value=`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;render()};
$('filterDate').closest('.control-block').before(todayFilterButton);
const mobileLayout = matchMedia('(max-width: 700px)');
const expandedCalls = new WeakSet();

function mountMobileSummary(fragment, row) {
  const element = fragment.querySelector('tr');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'mobile-call-summary';
  button.innerHTML = '<strong></strong><small></small><span class="mobile-call-chevron" aria-hidden="true"></span>';
  const update = () => {
    button.firstElementChild.textContent = row.service?.trim() || 'Novo chamado';
    const time = [row.start, row.end].filter(Boolean).join(' – ');
    button.querySelector('small').textContent = [row.requester, time, row.os && 'OS ' + row.os]
      .filter(Boolean).join(' · ') || 'Toque para editar';
    const expanded = expandedCalls.has(row);
    button.setAttribute('aria-expanded', String(expanded));
    element.classList.toggle('mobile-expanded', expanded);
  };
  button.onclick = () => {
    if (expandedCalls.has(row)) expandedCalls.delete(row);
    else expandedCalls.add(row);
    update();
  };
  element.firstElementChild.prepend(button);
  update();
  return update;
}

const clockMinutes=value=>{if(!value||!/^\d{2}:\d{2}$/.test(value))return null;const[hour,minute]=value.split(':').map(Number);return hour*60+minute};
const minuteLabel=value=>`${pad(Math.floor(value/60))}:${pad(value%60)}`;
function idleData(rows){const chronological=rows.map(row=>({row,start:clockMinutes(row.start),end:clockMinutes(row.end)})).filter(item=>item.start!==null&&item.end!==null).sort((a,b)=>a.start-b.start);const gaps=new Map();let totalIdle=0;for(let index=0;index<chronological.length-1;index++){const gap=Math.max(0,chronological[index+1].start-chronological[index].end);gaps.set(chronological[index].row,gap);totalIdle+=gap}return{gaps,totalIdle}}
function refreshIdle(card,data){const idle=idleData(data);card.querySelectorAll('.idle-cell').forEach((cell,index)=>{const gap=idle.gaps.get(data[index]);cell.textContent=gap===undefined?'—':minuteLabel(gap)});card.querySelector('.idle-footer').textContent=`PARADO: ${minuteLabel(idle.totalIdle)}`}
const osChecks=new WeakMap();
function checkOsForOpened(row,field){
  clearTimeout(osChecks.get(row)?.timer);const token={};osChecks.set(row,token);
  const cell=field.closest('td'),message=cell.querySelector('.os-auto-status')||document.createElement('small');message.className='os-auto-status';message.setAttribute('role','status');if(!message.isConnected)cell.append(message);message.textContent='';
  const number=field.value.trim();if(!/^\d{10}$/.test(number))return;
  token.timer=setTimeout(async()=>{
    const duplicateHere=()=>Object.values(records).some(rows=>Array.isArray(rows)&&rows.some(other=>other!==row&&String(other?.os||'').trim()===number));
    try {const area=document.documentElement.dataset.area==='plantao'?'plantao':'calls';const result=await api('/api/os/check?'+new URLSearchParams({number,area}));
      if(osChecks.get(row)!==token||String(row.os||'').trim()!==number||!Object.values(records).some(rows=>rows.includes(row))||row._locked)return;
      if(duplicateHere()||result.duplicate){message.textContent='OS já registrada na sua conta.';return;}
      if(row.opened==='NÃO'){row.opened='SIM';const opened=field.closest('tr')?.querySelector('[data-field=opened]');if(opened)opened.value='SIM';schedulePersist(row._id);message.textContent='Chamado marcado como aberto.';}
    } catch {if(osChecks.get(row)===token)message.textContent='Não foi possível verificar a OS. Tente novamente.';}
  },350);
}
render=()=>{const root=$('days');root.innerHTML='';const shown=days();$('emptyState').hidden=shown.length>0;updateGrandTotal();shown.forEach(date=>{const data=records[date],expanded=idlePanels.has(date),fragment=$('dayTemplate').content.cloneNode(true),card=fragment.querySelector('.day-card'),body=fragment.querySelector('tbody');card.dataset.date=date;fragment.querySelector('.day-title').textContent=displayDate(date);fragment.querySelector('.day-count').textContent=`${data.length} ${data.length === 1 ? 'chamado' : 'chamados'}`;fragment.querySelector('.day-total').textContent=total(data);fragment.querySelector('.footer-total').textContent=total(data);const idleHead=fragment.querySelector('.idle-head'),idleFooter=fragment.querySelector('.idle-footer'),toggle=fragment.querySelector('.idle-toggle');idleHead.hidden=!expanded;idleFooter.hidden=!expanded;toggle.textContent=expanded?'⌃':'⌄';toggle.title=expanded?'Ocultar tempo parado':'Mostrar tempo parado';toggle.setAttribute('aria-label',toggle.title);toggle.onclick=()=>{expanded?idlePanels.delete(date):idlePanels.add(date);render()};fragment.querySelector('.clear-day').onclick=async()=>{if(confirm(`Apagar os chamados de ${displayDate(date)}?`)){const callIds=records[date].map(row=>row._id).filter(Boolean);delete records[date];await persist(callIds);render()}};const exportDay=fragment.querySelector('.export-button');exportDay.textContent='Exportar Excel ↓';exportDay.onclick=()=>exportExcel(`chamados-${date}.xlsx`,[[date,data]]);data.forEach((row,index)=>{const rowFragment=$('rowTemplate').content.cloneNode(true),durationCell=rowFragment.querySelector('.duration'),idleCell=rowFragment.querySelector('.idle-cell');idleCell.hidden=!expanded;const updateSummary=mountMobileSummary(rowFragment,row);fields.forEach(field=>{const input=rowFragment.querySelector(`[data-field="${field}"]`);input.value=row[field]||'';input.oninput=()=>{records[date][index][field]=input.value;if(field==='os')checkOsForOpened(row,input);else if(field==='opened'){const pending=osChecks.get(row);if(pending){clearTimeout(pending.timer);osChecks.delete(row)}}updateSummary();durationCell.textContent=duration(records[date][index]);const sum=total(records[date]);card.querySelector('.day-total').textContent=sum;card.querySelector('.footer-total').textContent=sum;updateGrandTotal();refreshIdle(card,records[date]);schedulePersist(row._id)}});durationCell.textContent=duration(row);rowFragment.querySelector('.delete-row').onclick=async()=>{if(!confirm(`Tem certeza que deseja excluir o chamado “${row.service||'Sem descrição'}”?`))return;records[date].splice(index,1);if(!records[date].length)delete records[date];await persist([row._id]);render()};body.append(rowFragment)});root.append(fragment);refreshIdle(card,data)})};
function toISODate(value,fallback){if(!value)return fallback;if(value instanceof Date&&!isNaN(value))return `${value.getFullYear()}-${pad(value.getMonth()+1)}-${pad(value.getDate())}`;const text=String(value).trim();if(/^\d{4}-\d{2}-\d{2}$/.test(text))return text;const match=text.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);return match?`${match[3]}-${pad(match[2])}-${pad(match[1])}`:fallback}function dateFromTitle(text,fallback){const months={janeiro:0,fevereiro:1,março:2,marco:2,abril:3,maio:4,junho:5,julho:6,agosto:7,setembro:8,outubro:9,novembro:10,dezembro:11},match=String(text).toLowerCase().match(/(\d{1,2})\s+de\s+([a-zç]+)\s+de\s+(\d{4})/);return match&&months[match[2]]!==undefined?`${match[3]}-${pad(months[match[2]]+1)}-${pad(match[1])}`:fallback}async function importExcel(file){try{$('saveStatus').textContent='Lendo planilha...';await loadExcel();const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(await file.arrayBuffer());let imported=0;workbook.worksheets.forEach(sheet=>{let columns=null,currentDate=$('newDate').value;sheet.eachRow(row=>{const values=row.values.slice(1).map(value=>value&&typeof value==='object'?(value.text??value.result??''):String(value??''));const joined=values.join(' ');if((joined.includes('ATENDIMENTOS DO DIA')||joined.includes('PLANTÃO DO DIA'))){currentDate=dateFromTitle(joined,currentDate);columns=null;return}if(values.some(value=>String(value).toUpperCase().includes('ATENDIMENTO REALIZADOS'))){columns={};values.forEach((value,index)=>{const key=String(value).toUpperCase().trim();if(key.includes('ATENDIMENTO'))columns.service=index;if(key==='SOLICITANTE')columns.requester=index;if(key.includes('SETOR SOLICITANTE'))columns.department=index;if(key.includes('CHAMADO ABERTO'))columns.opened=index;if(key==='INÍCIO'||key==='INICIO')columns.start=index;if(key==='FINAL')columns.end=index;if(key==='OS')columns.os=index;if(key==='DATA')columns.date=index});return}if(!columns||!values.some(value=>String(value).trim()))return;if(joined.toUpperCase().includes('TOTAL DO DIA')||joined.toUpperCase().includes('TOTAL GERAL'))return;const service=values[columns.service]||'';if(!String(service).trim())return;const date=toISODate(columns.date!==undefined?values[columns.date]:null,currentDate);records[date]??=[];records[date].push({service:String(service),requester:String(values[columns.requester]||''),department:String(values[columns.department]||''),opened:String(values[columns.opened]||'SIM').toUpperCase()==='NÃO'?'NÃO':'SIM',start:importTime(values[columns.start]),end:importTime(values[columns.end]),os:String(values[columns.os]||'')});imported++})});if(!imported){$('saveStatus').textContent='Nenhum chamado encontrado na planilha.';return}await persist();render();$('saveStatus').textContent=`${imported} chamados importados ✓`}catch(error){$('saveStatus').textContent='Não foi possível importar a planilha.';console.error(error)}}const importInput=document.createElement('input');importInput.type='file';importInput.accept='.xlsx,.xls';importInput.hidden=true;importInput.onchange=()=>{const file=importInput.files[0];if(file)importExcel(file);importInput.value=''};document.body.append(importInput);const importButton=document.createElement('button');importButton.textContent='Importar Excel ↑';importButton.className='export-button';importButton.style.height='32px';importButton.onclick=()=>importInput.click();$('clearFilter').after(importButton);
