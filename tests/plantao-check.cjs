const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const assert = require('node:assert/strict');
const root=path.resolve(__dirname,'..'), tmp=fs.mkdtempSync(path.join(os.tmpdir(),'plantao-test-'));
fs.mkdirSync(path.join(tmp,'data'));fs.cpSync(path.join(root,'public'),path.join(tmp,'public'),{recursive:true});fs.copyFileSync(path.join(root,'server.js'),path.join(tmp,'server.js'));
const db=new DatabaseSync(path.join(tmp,'data','chamados.db'));
db.exec('CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL,created_at TEXT NOT NULL)');
for (const [id,name] of [[1,'teste1'],[2,'teste2']]) db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(id,name,crypto.createHash('sha256').update('senha123').digest('hex'),'user',new Date().toISOString());db.close();
const port=41839, origin=`http://127.0.0.1:${port}`, child=spawn(process.execPath,[path.join(tmp,'server.js')],{env:{...process.env,PORT:String(port)},stdio:'pipe'});
const request=async(route,cookie,method='GET',body)=>{const r=await fetch(origin+route,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}};
(async()=>{try{
 for(let i=0;i<80;i++){try{await fetch(origin);break}catch{await new Promise(r=>setTimeout(r,100))}}
 const a=(await request('/api/login',null,'POST',{username:'teste1',password:'senha123'})).cookie,b=(await request('/api/login',null,'POST',{username:'teste2',password:'senha123'})).cookie;assert(a&&b);
 assert.equal((await request('/api/plantao/calls')).status,401);
 const ordinary={'2026-12-01':[{_id:'normal',service:'Chamado comum',_locked:true}]}, duty={'2026-12-02':[{_id:'plantao1',service:'Plantão',start:'23:00',end:'00:40'}]};
 assert.equal((await request('/api/calls',a,'PUT',{records:ordinary})).status,200);
 assert.equal((await request('/api/plantao/calls',a,'PUT',{records:duty})).status,200);
 assert.deepEqual((await request('/api/calls',a)).data.records,ordinary);assert.deepEqual((await request('/api/plantao/calls',a)).data.records,duty);
 assert.equal((await request('/api/plantao/call-links',a,'POST',{callId:'plantao1',targetUserId:2})).status,200);
 assert.equal((await request('/api/plantao/calls',b)).data.records['2026-12-02'][0].service,'Plantão');assert.deepEqual((await request('/api/calls',b)).data.records,{});
 duty['2026-12-02'][0].service='Plantão atualizado';await request('/api/plantao/calls',a,'PUT',{records:duty,changedCallIds:['plantao1']});assert.equal((await request('/api/plantao/calls',b)).data.records['2026-12-02'][0].service,'Plantão atualizado');
 await request('/api/plantao/date-filter',a,'PUT',{from:'2026-12-01',to:'2026-12-31'});assert.equal((await request('/api/date-filter',a)).data.pinned,null);
 assert.equal((await request('/api/plantao/weeks',a,'POST',{startDate:'2026-12-01',endDate:'2026-12-07'})).status,201);
 await request('/api/help/seen',a,'PUT');
 const { chromium }=require('C:/Users/gabrielcosta/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
 const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 await request('/api/help/seen',b,'PUT');await request('/api/calls',b,'PUT',{records:{'2026-12-09':[{_id:'yesterday',service:'Ontem'}],'2026-12-10':[{_id:'today',service:'Hoje'}]}});
 {const context=await browser.newContext({timezoneId:'America/Sao_Paulo',viewport:{width:390,height:850}});await context.addCookies([{name:'session',value:b.split('=')[1],url:origin}]);const page=await context.newPage();await page.clock.install({time:new Date('2026-12-11T01:30:00Z')});await page.goto(origin+'/',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelector('#filterDate').value==='2026-12-10');await page.waitForSelector('[data-date="2026-12-10"]');assert.equal(await page.locator('[data-date="2026-12-09"]').count(),0);await page.getByRole('button',{name:'Ver todas as datas'}).click();assert.equal(await page.locator('[data-date="2026-12-09"]').count(),1);await context.close()}
 const nightContext=await browser.newContext({timezoneId:'America/Sao_Paulo',viewport:{width:390,height:850}});await nightContext.addCookies([{name:'session',value:a.split('=')[1],url:origin}]);const nightPage=await nightContext.newPage();await nightPage.clock.install({time:new Date('2026-12-11T01:30:00Z')});await nightPage.goto(origin+'/plantao',{waitUntil:'domcontentloaded'});await nightPage.waitForFunction(()=>document.querySelector('#newDate').value);assert.equal(await nightPage.locator('#newDate').inputValue(),'2026-12-10');await nightPage.waitForFunction(()=>document.querySelector('#filterDate').value==='2026-12-01');assert.equal(await nightPage.locator('#plantaoDateHint').count(),0);assert.equal(await nightPage.evaluate(()=>duration({start:'23:00',end:'00:40'})),'01:40');await nightContext.close();
 for(const width of [390,1366]){const page=await browser.newPage({viewport:{width,height:850}});await page.route('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',route=>route.fulfill({path:'C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs/dist/exceljs.min.js'}));await page.context().addCookies([{name:'session',value:a.split('=')[1],url:origin}]);await page.goto(origin+'/plantao');await page.waitForSelector('.plantao-export');await page.waitForTimeout(1200);assert.equal(await page.title(),'Plantão de TI · Chamados');assert.equal(await page.locator('.area-plantao').getAttribute('aria-current'),'page');await page.locator('.plantao-export').click();assert(await page.locator('.plantao-month').isVisible());assert(!(await page.locator('.plantao-day').isVisible()));await page.locator('#plantaoMonth').fill('2026-12');if(width===1366){const downloading=page.waitForEvent('download');await page.locator('.plantao-dialog .confirm').click();const download=await downloading;assert(download.suggestedFilename().startsWith('sobreaviso-'));const workbook=new (require('C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs')).Workbook();await workbook.xlsx.readFile(await download.path());assert.equal(workbook.worksheets[0].name,'Dezembro de 2026');assert.match(String(workbook.worksheets[0].getCell('C2').value),/PLANTÃO MEDRADIUS/);assert.match(JSON.stringify(workbook.worksheets[0].getSheetValues()),/Plantão atualizado/);assert.doesNotMatch(JSON.stringify(workbook.worksheets[0].getSheetValues()),/Chamado comum/)}await page.locator('#plantaoPeriod').selectOption('range');assert(await page.locator('.plantao-range').isVisible());assert(!(await page.locator('.plantao-month').isVisible()));const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false,`overflow at ${width}`);await page.close()}
 const check=await browser.newPage({viewport:{width:1366,height:850}});await check.context().addCookies([{name:'session',value:a.split('=')[1],url:origin}]);await check.goto(origin+'/plantao',{waitUntil:'domcontentloaded'});await check.waitForSelector('.plantao-export');await check.waitForTimeout(1200);assert.equal(await check.locator('.plantao-export:visible').count(),1);assert.equal(await check.getByText('Exportar tudo em Excel ↓',{exact:true}).count(),1);assert.equal(await check.getByText('Exportar tudo em Excel ↓',{exact:true}).isVisible(),false);assert.equal(await check.locator('.day-card .export-button:visible').count(),0);await check.close();
 const ExcelJS=require('C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs'),workbook=new ExcelJS.Workbook(),sheet=workbook.addWorksheet('Chamados');sheet.addRow(['ATENDIMENTOS DO DIA — 01 de dezembro de 2026']);sheet.addRow(['ATENDIMENTO REALIZADOS','SOLICITANTE','SETOR SOLICITANTE','CHAMADO ABERTO','INÍCIO','FINAL','OS']);sheet.addRow(['Importado','Teste','TI','NÃO','10:00','11:00','']);const file=path.join(tmp,'import.xlsx');await workbook.xlsx.writeFile(file);
 const importing=await browser.newPage({viewport:{width:1366,height:850}});await importing.route('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',route=>route.fulfill({path:'C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs/dist/exceljs.min.js'}));await importing.context().addCookies([{name:'session',value:a.split('=')[1],url:origin}]);await importing.goto(origin+'/',{waitUntil:'domcontentloaded'});await importing.waitForSelector('input[type=file]',{state:'attached'});await importing.waitForTimeout(1000);const chooserPromise=importing.waitForEvent('filechooser');await importing.getByRole('button',{name:'Importar Excel ↑'}).click();const chooser=await chooserPromise;await chooser.setFiles(file);await importing.waitForTimeout(2500);const after=(await request('/api/calls',a)).data.records['2026-12-01'];assert.equal(after.find(row=>row._id==='normal')._locked,true);assert(after.some(row=>row.service==='Importado'));await importing.getByRole('button',{name:'Ver todas as datas'}).click();assert.equal(await importing.locator('input[data-field=requester][list],input[data-field=department][list]').count(),0);await importing.close();
 for(const width of [390,1366]){const page=await browser.newPage({viewport:{width,height:850}});await page.route('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',route=>route.fulfill({path:'C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs/dist/exceljs.min.js'}));await page.context().addCookies([{name:'session',value:a.split('=')[1],url:origin}]);await page.goto(origin+'/',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Exportar chamados'}).click();assert.equal(await page.locator('#plantaoPeriod').inputValue(),'month');await page.locator('#plantaoMonth').fill('2026-12');assert.equal(await page.getByText('Exportar tudo em Excel ↓',{exact:true}).isVisible(),false);const waiting=page.waitForEvent('download');await page.locator('.plantao-dialog .confirm').click();const download=await waiting;assert(download.suggestedFilename().startsWith('chamados-2026-12-01-a-2026-12-31'));const exported=new ExcelJS.Workbook();await exported.xlsx.readFile(await download.path());assert.equal(exported.worksheets[0].name,'Dezembro de 2026');assert.match(JSON.stringify(exported.worksheets[0].getSheetValues()),/Chamado comum/);assert.doesNotMatch(JSON.stringify(exported.worksheets[0].getSheetValues()),/Plantão atualizado/);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.close()}
 for(const width of [390,1366]){const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});await page.context().addCookies([{name:'session',value:a.split('=')[1],url:origin}]);await page.goto(origin+'/plantao',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Ajuda',exact:true}).click();assert(await page.locator('.guided-help').isVisible());assert.match(await page.locator('.guided-help-progress').innerText(),/Passo 1 de/);await page.locator('.guided-help-frame').waitFor({state:'visible'});const box=await page.locator('.guided-help').boundingBox();assert(box.x>=0&&box.x+box.width<=width);await page.locator('.guided-help-next').click();assert.match(await page.locator('#guidedHelpTitle').innerText(),/Registrar/);await page.locator('.guided-help-prev').click();assert.match(await page.locator('#guidedHelpTitle').innerText(),/área/);const titles=[];while(await page.locator('.guided-help').isVisible()){titles.push(await page.locator('#guidedHelpTitle').innerText());await page.locator('.guided-help-next').click();if(titles.length>25)throw Error('Guia não terminou')}for(const title of ['Minha escala','Confira a planilha','Filtre por data','Horários após meia-noite'])assert(titles.includes(title),title);assert.equal(await page.locator('.guided-help').isVisible(),false);assert.equal(await page.evaluate(()=>window.scrollY),0);await page.close()}
 for(const width of [390,1366]){const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});await page.context().addCookies([{name:'session',value:a.split('=')[1],url:origin}]);await page.goto(origin+'/',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelector('#saveStatus').textContent.includes('Histórico'));assert((await page.getByRole('button',{name:'Buscar atendimentos'}).boundingBox()).width<=44);{const icon=await page.locator('.global-search-open').boundingBox(),date=await page.locator('#newDate').boundingBox();assert(icon.x+icon.width<=date.x+1,'lupa e data não devem se sobrepor');assert(Math.abs(icon.y-date.y)<12,'lupa deve ficar alinhada à data');}await page.getByRole('button',{name:'Buscar atendimentos'}).click();await page.locator('#globalSearchInput').fill('comum');assert.equal(await page.locator('.global-search-result').count(),1);await page.locator('#globalSearchInput').fill('plantao atualizado');assert.equal(await page.locator('.global-search-result').count(),0);await page.locator('#globalSearchInput').fill('comum');await page.locator('.global-search-result').click();assert.equal(await page.locator('#filterDate').inputValue(),'2026-12-01');assert(await page.locator('[data-date="2026-12-01"]').isVisible());assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.goto(origin+'/plantao',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelector('#saveStatus').textContent.includes('Histórico'));assert((await page.getByRole('button',{name:'Buscar atendimentos'}).boundingBox()).width<=44);{const icon=await page.locator('.global-search-open').boundingBox(),date=await page.locator('#newDate').boundingBox();assert(icon.x+icon.width<=date.x+1,'lupa e data não devem se sobrepor');assert(Math.abs(icon.y-date.y)<12,'lupa deve ficar alinhada à data');}await page.getByRole('button',{name:'Buscar atendimentos'}).click();await page.locator('#globalSearchInput').fill('plantao atualizado');assert.equal(await page.locator('.global-search-result').count(),1);await page.locator('#globalSearchInput').fill('comum');assert.equal(await page.locator('.global-search-result').count(),0);await page.close()}
 const pendingData={'2026-12-01':[{_id:'p1',service:'Verificar impressora',opened:'SIM',start:'09:00'},{_id:'p2',service:'Atendimento finalizado',opened:'NÃO',start:'10:00',end:'10:30'},{_id:'p3',opened:'NÃO'}]};await request('/api/calls',b,'PUT',{records:pendingData});
 for(const width of [320,390,1366]){
  const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});
  await page.context().addCookies([{name:'session',value:b.split('=')[1],url:origin}]);
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  const launcher=page.getByRole('button',{name:/Buscar atendimentos e conferir pendências/});
  const badge=launcher.locator('.pending-count');
  await badge.waitFor({state:'visible'});
  assert.equal(await badge.textContent(),'1');
  assert.equal(await page.locator('.work-area-switch button').count(),0);
  const icon=await launcher.boundingBox(), date=await page.locator('#newDate').boundingBox();
  assert(icon.x+icon.width<date.x);
  await launcher.click();
  const dialog=page.getByRole('dialog',{name:'Atendimentos'});
  const searchTab=dialog.getByRole('tab',{name:'Buscar'});
  const pendingTab=dialog.getByRole('tab',{name:'Pendências'});
  assert(await dialog.getByRole('searchbox').isVisible());
  await searchTab.focus();
  await searchTab.press('ArrowRight');
  assert.equal(await pendingTab.getAttribute('aria-selected'),'true');
  assert.equal(await dialog.getByRole('searchbox').count(),0);
  assert.equal(await dialog.locator('.pending-item').count(),1);
  assert.match(await dialog.locator('.pending-item').innerText(),/Final, OS/);
  assert.doesNotMatch(await dialog.locator('.pending-list').innerText(),/Atendimento finalizado/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await dialog.locator('.pending-item').click();
  assert.equal(await page.locator('#filterDate').inputValue(),'2026-12-01');
  assert.equal(await dialog.isVisible(),false);
  assert.deepEqual((await request('/api/calls',b)).data.records,pendingData);
  await page.goto(origin+'/plantao',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#saveStatus').textContent.includes('Histórico'));
  await launcher.click();
  await pendingTab.click();
  assert.equal(await badge.isVisible(),false);
  assert.match(await dialog.locator('.pending-status').innerText(),/Nenhum atendimento/);
  await pendingTab.press('Escape');
  await page.waitForFunction(()=>document.activeElement?.classList.contains('global-search-open'));
  await page.close();
 }
 const firstPart = {_id:'turno1', service:'Restauração de acesso', os:'2027000123', start:'23:25', end:'23:59'};
 const secondPart = {_id:'turno2', service:'Continuação da restauração', os:firstPart.os, start:'00:00', end:'02:15'};
 const overnightRecords = {'2027-01-31':[firstPart], '2027-02-01':[secondPart]};
 assert.equal((await request('/api/plantao/calls', b, 'PUT', {records:overnightRecords})).status, 200);
 assert.equal((await request('/api/plantao/weeks', b, 'POST', {startDate:'2027-01-31',endDate:'2027-02-06'})).status, 201);

 const overnightExport = await browser.newPage({viewport:{width:1366,height:850}});
 await overnightExport.context().addCookies([{name:'session',value:b.split('=')[1],url:origin}]);
 await overnightExport.route('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js', route => route.fulfill({path:'C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs/dist/exceljs.min.js'}));
 await overnightExport.goto(origin+'/plantao', {waitUntil:'domcontentloaded'});
 await overnightExport.waitForFunction(() => document.querySelector('#newDate').value);
 await overnightExport.getByRole('button',{name:'Exportar plantão'}).click();
 await overnightExport.locator('#plantaoMonth').fill('2027-01');
 const overnightDownload = overnightExport.waitForEvent('download');
 await overnightExport.getByRole('button',{name:'Baixar Excel'}).click();
 const overnightWorkbook = new ExcelJS.Workbook();
 await overnightWorkbook.xlsx.readFile(await (await overnightDownload).path());
 const [overnightSheet] = overnightWorkbook.worksheets;
 const mergedRows = [];
 overnightSheet.eachRow(row => { if (row.getCell(10).value?.text === firstPart.os) mergedRows.push(row); });
 assert.equal(overnightSheet.name,'Fevereiro de 2027');assert.equal(mergedRows.length,1);
 assert.equal(new Date(mergedRows[0].getCell(8).value).toISOString(),'1899-12-30T23:25:00.000Z');
 assert.equal(new Date(mergedRows[0].getCell(9).value).toISOString(),'1899-12-30T02:15:00.000Z');
 assert.equal(new Date(mergedRows[0].getCell(11).value.result).toISOString(),'1899-12-30T02:49:00.000Z');
 assert.match(overnightSheet.getCell('C2').value,/31\/01 A 06\/02/);
 await overnightExport.locator('#plantaoMonth').fill('2027-03');
 await overnightExport.getByRole('button',{name:'Baixar Excel'}).click();
 await overnightExport.getByText(/Nenhum período da sua escala/).waitFor();
 assert.deepEqual((await request('/api/plantao/calls', b)).data.records, overnightRecords);
 // Import the exported sheet and verify the date-and-time cells still produce editable time fields.
 const exportedPath = path.join(tmp, 'overnight-export.xlsx');
 await overnightWorkbook.xlsx.writeFile(exportedPath);
 await overnightExport.locator('.plantao-dialog .cancel').click();
 const upload = overnightExport.waitForEvent('filechooser');
 await overnightExport.getByRole('button',{name:'Importar Excel ↑'}).click();
 await (await upload).setFiles(exportedPath);
 await overnightExport.waitForFunction(() => document.querySelector('#saveStatus').textContent.includes('importados'));
 const imported = (await request('/api/plantao/calls', b)).data.records['2027-01-31'];
 const restored = imported.find(row => row.service.includes('Continuação da restauração'));
 assert.equal(restored.start, '23:25');
 assert.equal(restored.end, '02:15');
 assert.equal(restored.os, firstPart.os);
 assert.equal(restored._continuationGapMinutes,1);
 await overnightExport.close();

 await browser.close();console.log('Plantão, importação, exportação, guia, busca e pendências: OK');
 }finally{child.kill();}})().catch(error=>{console.error(error);process.exitCode=1});
