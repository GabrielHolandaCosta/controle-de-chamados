'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, mkdirSync, copyFileSync, cpSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');

test('relatório restringe acesso, mantém usuários e consolida o plantão na virada do dia', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'chamados-report-'));
  mkdirSync(path.join(dir, 'data')); cpSync('public', path.join(dir, 'public'), { recursive: true }); copyFileSync('server.js', path.join(dir, 'server.js'));
  const db = new DatabaseSync(path.join(dir, 'data', 'chamados.db'));
  db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL,created_at TEXT NOT NULL);CREATE TABLE calls(user_id INTEGER PRIMARY KEY,content TEXT NOT NULL,updated_at TEXT NOT NULL)");
  const pw = crypto.createHash('sha256').update('senha-teste').digest('hex');
  for (const [id, name, role] of [[1,'admin','admin'],[2,'ana','user'],[3,'bia','user'],[4,'sem_registros','user']]) db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(id,name,pw,role,'2026-01-01');
  db.prepare('INSERT INTO calls VALUES(?,?,?)').run(2,JSON.stringify({'2026-11-24':[{service:'Chamado A',start:'09:00',end:'10:30',os:'123'}],'2026-12-01':[{service:'Chamado B',start:'09:00',end:'10:00'}]}),'x');
  db.prepare('INSERT INTO calls VALUES(?,?,?)').run(3,JSON.stringify({'2026-11-25':[{service:'Chamado C',start:'23:00',end:'00:30'}]}),'x');
  db.close();
  const port = 34000 + Math.floor(Math.random()*10000), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath,[path.join(dir,'server.js')],{env:{...process.env,PORT:String(port)},stdio:'ignore'});
  try {
    let ready = false; for(let i=0;i<100;i++){try{await fetch(base+'/api/session');ready=true;break}catch{await new Promise(r=>setTimeout(r,100))}} assert.ok(ready,'servidor de teste iniciou');
    async function login(username){const r=await fetch(base+'/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username,password:'senha-teste'})});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]}
    const admin = await login('admin'), user = await login('ana');
    const report=(query,cookie)=>fetch(base+'/api/admin/report'+query,{headers:cookie?{cookie}:{}});
    const overnightOs = '2026110987';
    const overnightTitle = 'VPN na virada';
    const overnightStart = '2026-11-30';
    const overnightContinuation = '2026-12-01';
    const plantaoRecords = {
      '2026-11-24': [{ service: 'Plantão de teste', start: '23:00', end: '01:00' }],
      [overnightStart]: [{ service: overnightTitle, os: overnightOs, start: '22:27', end: '23:59' }],
      [overnightContinuation]: [{ service: overnightTitle, os: overnightOs, start: '00:00', end: '02:16' }],
    };
    const savePlantao = (cookie, records) => fetch(base + '/api/plantao/calls', {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ records }),
    });
    assert.equal((await savePlantao(user, plantaoRecords)).status, 200);
    const reserved = await fetch(base + '/api/plantao/weeks', {
      method: 'POST', headers: {cookie:user, 'content-type':'application/json'},
      body: JSON.stringify({startDate:'2027-03-01',endDate:'2027-03-07'})
    });
    assert.equal(reserved.status, 201);
    const bia = await login('bia');
    assert.equal((await savePlantao(bia, {
      [overnightContinuation]: [{ service: 'Atendimento de Bia', os: overnightOs, start: '00:00', end: '01:00' }],
    })).status, 200);
    assert.equal((await report('',null)).status,401); assert.equal((await report('',user)).status,403);
    let r=await report('?from=2026-11-01&to=2026-11-30',admin);assert.equal(r.status,200);let data=await r.json();assert.deepEqual(data.users.map(u=>u.username).sort(),['admin','ana','bia','sem_registros']);assert.equal(data.entries.length,2);
    r=await report('?from=2026-11-24&to=2026-11-24&user=2',admin);data=await r.json();assert.equal(data.entries.length,1);assert.equal(data.entries[0].os,'123');
    r=await report('?from=2026-11-24&to=2026-11-24&user=2&type=plantao',admin);data=await r.json();assert.equal(data.entries.length,1);assert.equal(data.entries[0].service,'Plantão de teste');
    const fromStart = await report(`?from=${overnightStart}&to=${overnightStart}&user=2&type=plantao`, admin);
    assert.equal(fromStart.status, 200);
    const startingEntries = (await fromStart.json()).entries;
    assert.deepEqual(startingEntries.map(({ date, os, start, end }) => [date, os, start, end]), [
      [overnightStart, overnightOs, '22:27', '02:16'],
    ]);
    const acrossUsers = await report(`?from=${overnightStart}&to=${overnightContinuation}&type=plantao`, admin);
    assert.deepEqual((await acrossUsers.json()).entries.map(({ username, date, start, end }) => [username, date, start, end]), [
      ['bia', overnightContinuation, '00:00', '01:00'],
      ['ana', overnightStart, '22:27', '02:16'],
    ]);
    const onlyContinuation = await report(`?from=${overnightContinuation}&to=${overnightContinuation}&user=2&type=plantao`, admin);
    assert.deepEqual((await onlyContinuation.json()).entries, []);
    const editable = await fetch(base + '/api/plantao/calls', { headers: { cookie: user } });
    assert.deepEqual((await editable.json()).records, plantaoRecords);
    assert.equal((await report('?type=plantao',user)).status,403);assert.equal((await report('?type=invalido',admin)).status,400);
    const {chromium}=require('C:/Users/gabrielcosta/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
    const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    for(const width of [390,1366]){const page=await browser.newPage({viewport:{width,height:850}});await page.context().addCookies([{name:'session',value:user.split('=')[1],url:base}]);await fetch(base+'/api/help/seen',{method:'PUT',headers:{cookie:user}});await page.goto(base+'/',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Conferir planilha'}).click();await page.getByText('Prévia dos dados salvos.').waitFor();const text=await page.locator('.preview-sheet').innerText();assert.match(text,/CHAMADOS MEDRADIUS/);assert.match(text,/Chamado A/);assert.match(text,/Chamado B/);assert.doesNotMatch(text,/Chamado C/);const choices=await page.locator('.preview-select select option').allTextContents();assert.equal(choices.length,3);await page.locator('.preview-select select').selectOption({index:1});assert.match(await page.locator('.preview-sheet').innerText(),/Chamado A/);assert.doesNotMatch(await page.locator('.preview-sheet').innerText(),/Chamado B/);await page.close()}
    for(const width of [390,820,1000,1366]){const page=await browser.newPage({viewport:{width,height:850}});await page.context().addCookies([{name:'session',value:admin.split('=')[1],url:base}]);await page.goto(base+'/relatorio',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelector('#user').options.length>1);assert.equal(await page.locator('#reportType option[value=calls]').textContent(),'Chamados');if(width>=821){const fields=await Promise.all(['#userPickerButton','#reportType','#mode','#single'].map(selector=>page.locator(selector).boundingBox()));assert(fields.every(box=>Math.abs(box.y-fields[0].y)<2),`filtros não alinhados em ${width}px`);await page.selectOption('#mode','range');const range=await Promise.all(['#userPickerButton','#reportType','#mode','#from','#to'].map(selector=>page.locator(selector).boundingBox()));assert(range.every(box=>Math.abs(box.y-range[0].y)<2),`intervalo não alinhado em ${width}px`)}assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.close()}
    try {
      for (const width of [390, 1366]) {
        const page = await browser.newPage({ viewport: { width, height: 850 } });
        await page.route('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js', route =>
          route.fulfill({ path: 'C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs/dist/exceljs.min.js' }));
        await page.context().addCookies([{ name: 'session', value: admin.split('=')[1], url: base }]);
        await page.goto(base + '/relatorio', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.querySelector('#user').options.length > 1);
        await page.locator('#userPickerButton').click();
        await page.locator('#userSearch').fill('bia');
        assert.equal(await page.locator('.user-picker-option').count(),1);
        await page.getByRole('button',{name:'bia',exact:true}).click();
        assert.equal(await page.locator('#userPickerValue').textContent(),'bia');
        await page.locator('#userPickerButton').click();
        await page.locator('#userSearch').fill('nao existe');
        assert(await page.locator('#userPickerEmpty').isVisible());
        await page.locator('#userSearch').fill('');
        await page.getByRole('button',{name:'Todos os usuários',exact:true}).click();
        await page.selectOption('#mode','month');
        await page.locator('#single').fill('2026-11');
        await page.waitForFunction(()=>document.querySelector('#count').textContent==='2');
        assert.match(await page.locator('#rows').innerText(),/ana/);
        assert.match(await page.locator('#rows').innerText(),/bia/);
        assert.match(await page.locator('#resultsTitle').innerText(),/todos os usuários/);
        await page.click('#export');
        assert.equal(await page.locator('#exportUser').inputValue(),'__all__');
        await page.selectOption('#exportMode','month');
        await page.locator('#exportSingle').fill('2026-11');
        await page.locator('input[name=exportFormat][value=summary]').check();
        const allDownload=page.waitForEvent('download');
        await page.click('#confirmExport');
        const allBook=new (require('C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs')).Workbook();
        await allBook.xlsx.readFile(await (await allDownload).path());
        const summary=allBook.getWorksheet('Resumo');
        const summaryRows=JSON.stringify(summary.getSheetValues());
        assert.match(summaryRows,/Todos os usuários/);assert.match(summaryRows,/ana/);assert.match(summaryRows,/bia/);
        assert.equal(summary.getCell('C6').value,'ana');assert.equal(summary.getCell('D6').value,1);
        assert.equal(summary.getCell('C8').value,'TOTAL');assert.equal(summary.getCell('D8').value.result,2);
        assert.equal(summary.getCell('C8').fill.fgColor.argb,'FFFFFF00');
        assert.equal(summary.getCell('C7').fill.fgColor.argb,'FFE5E5E5');
        await page.click('#export');
        await page.selectOption('#exportMode','month');
        await page.locator('#exportSingle').fill('2026-11');
        await page.locator('input[name=exportFormat][value=official-calls]').check();
        const modelDownload=page.waitForEvent('download');
        await page.click('#confirmExport');
        const modelBook=new (require('C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs')).Workbook();
        await modelBook.xlsx.readFile(await (await modelDownload).path());
        const modelSheet=modelBook.getWorksheet('Novembro de 2026');
        const modelText=JSON.stringify(modelSheet.getSheetValues());
        assert.match(modelText,/CHAMADOS MEDRADIUS/);assert.match(modelText,/ana/);assert.match(modelText,/bia/);assert.match(modelText,/Chamado A/);assert.match(modelText,/Chamado C/);
        await page.click('#export');await page.selectOption('#exportMode','all');
        await page.locator('input[name=exportFormat][value=official-calls]').check();
        const allMonthsDownload=page.waitForEvent('download');await page.click('#confirmExport');
        const allMonthsBook=new (require('C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs')).Workbook();
        await allMonthsBook.xlsx.readFile(await (await allMonthsDownload).path());
        assert.deepEqual(allMonthsBook.worksheets.map(sheet=>sheet.name),['Novembro de 2026','Dezembro de 2026']);
        const november=JSON.stringify(allMonthsBook.worksheets[0].getSheetValues()),december=JSON.stringify(allMonthsBook.worksheets[1].getSheetValues());
        assert.match(november,/Chamado A/);assert.match(november,/Chamado C/);assert.doesNotMatch(november,/Chamado B/);
        assert.match(december,/Chamado B/);assert.doesNotMatch(december,/Chamado A|Chamado C/);
        await page.locator('#userPickerButton').click();
        await page.locator('#userSearch').fill('ana');
        await page.getByRole('button',{name:'ana',exact:true}).click();
        await page.selectOption('#reportType', 'plantao');
        await page.selectOption('#mode', 'day');
        await page.locator('#single').fill(overnightStart);
        await page.getByText('Dia 30/11/2026', { exact: true }).waitFor();
        assert.equal(await page.locator('#count').textContent(), '1');
        assert.equal(await page.locator('#time').textContent(), '3h 48min');
        assert.equal(await page.locator('#rows tr:not(.date-divider)').count(), 1);
        assert.match(await page.locator('#rows').innerText(), /VPN na virada[\s\S]*22:27[\s\S]*02:16/);
        const overnightCells = page.locator('#rows tr:not(.date-divider) td');
        assert.equal(await overnightCells.nth(3).innerText(), '22:27');
        assert.match(await overnightCells.nth(4).innerText(), /02:16[\s\S]*dia seguinte · 01\/12\/2026/);
        assert.doesNotMatch(await page.locator('#rows').innerText(), /Chamado A|Atendimento de Bia/);
        await page.click('#export');
        assert.equal(await page.locator('#exportType').inputValue(), 'plantao');
        await page.selectOption('#exportMode', 'day');
        await page.locator('#exportSingle').fill(overnightStart);
        assert.equal(await page.locator('input[name=exportFormat][value=official]').isChecked(), true);
        assert.equal(await page.locator('input[name=exportFormat][value=summary]').isVisible(), false);
        assert.equal(await page.locator('input[name=exportFormat][value=detailed]').count(), 0);
        assert.equal(await page.locator('#exportUser option[value=__all__]').textContent(), 'Todos os usuários');
        await page.locator('#exportDialog [data-close="exportDialog"]').first().click();
        await page.selectOption('#reportType', 'calls');
        await page.locator('#single').fill('2026-11-24');
        await page.getByText('Dia 24/11/2026', { exact: true }).waitFor();
        const regularCells = page.locator('#rows tr:not(.date-divider) td');
        assert.equal(await regularCells.nth(3).innerText(), '09:00');
        assert.equal(await regularCells.nth(4).innerText(), '10:30');
        await page.click('#export');
        await page.selectOption('#exportMode', 'day');
        await page.locator('#exportSingle').fill('2026-11-24');
        assert.equal(await page.locator('input[name=exportFormat][value=summary]').isVisible(), true);
        assert.equal(await page.locator('input[name=exportFormat][value=detailed]').count(), 0);
        assert.equal(await page.locator('input[name=exportFormat][value=official]').isVisible(), false);
        await page.locator('input[name=exportFormat][value=official-calls]').check();
        const regularDownload = page.waitForEvent('download');
        await page.click('#confirmExport');
        const regularBook = new (require('C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs')).Workbook();
        await regularBook.xlsx.readFile(await (await regularDownload).path());
        const regularRow = regularBook.worksheets[0].getSheetValues().find(row => row?.[4] === 'Chamado A');
        assert.equal(new Date(regularRow[8]).toISOString(),'1899-12-30T09:00:00.000Z');
        assert.equal(new Date(regularRow[9]).toISOString(),'1899-12-30T10:30:00.000Z');
        await page.click('#export');
        await page.selectOption('#exportType', 'plantao');
        await page.locator('input[name=exportFormat][value=official]').check();
        assert.equal(await page.locator('#exportUser option[value=__all__]').textContent(), 'Todos os usuários');
        await page.selectOption('#exportUser', '__all__');
        await page.selectOption('#exportMode', 'month');
        await page.locator('#exportSingle').fill('2027-03');
        const officialDownload = page.waitForEvent('download');
        await page.click('#confirmExport');
        const officialBook = new (require('C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs')).Workbook();
        await officialBook.xlsx.readFile(await (await officialDownload).path());
        const official = officialBook.getWorksheet('Março de 2027');
        assert.match(official.getCell('C2').value, /01\/03 A 07\/03 - ana/);
        assert.equal(official.getSheetValues().filter(row => row?.[4] === 'SEM ATENDIMENTOS').length, 7);
        const officialTotal = official.getSheetValues().find(row => row?.[10] === 'TOTAL')[11];
        assert.match(officialTotal.formula, /^SUM\(K\d+:K\d+\)$/);
        assert.equal(new Date(officialTotal.result).toISOString(), '1899-12-30T00:00:00.000Z');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        await page.close();
      }
    } finally {
      await browser.close();
    }
    const created=await fetch(base+'/api/admin/users',{method:'POST',headers:{cookie:admin,'content-type':'application/json'},body:JSON.stringify({username:'admin2',password:'senha-teste',role:'admin'})});assert.equal(created.status,201);
    const otherAdmin=await login('admin2');
    await fetch(base+'/api/help/seen',{method:'PUT',headers:{cookie:admin}});
    await fetch(base+'/api/help/seen',{method:'PUT',headers:{cookie:otherAdmin}});
    const adminBrowser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    {const page=await adminBrowser.newPage({viewport:{width:390,height:850},reducedMotion:'reduce'});await page.context().addCookies([{name:'session',value:admin.split('=')[1],url:base}]);await page.goto(base+'/admin',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Ajuda',exact:true}).click();assert.match(await page.locator('#guidedHelpTitle').innerText(),/Criar uma conta/);await page.locator('.guided-help-frame').waitFor({state:'visible'});await page.locator('.guided-help-next').click();assert.match(await page.locator('#guidedHelpTitle').innerText(),/Acesso ao plantão/);await page.locator('.guided-help-close').click();assert.equal(await page.evaluate(()=>window.scrollY),0);await page.close()}
    try{for(const width of [390,1366]){const page=await adminBrowser.newPage({viewport:{width,height:850}});await page.context().addCookies([{name:'session',value:admin.split('=')[1],url:base}]);await page.goto(base+'/admin',{waitUntil:'domcontentloaded'});await page.waitForSelector('#userRows tr');assert.equal(await page.getByRole('button',{name:'Minha senha'}).isVisible(),false);const principal=page.locator('#userRows tr').filter({has:page.locator('td b', {hasText:/^admin$/})});assert.equal(await principal.locator('button:visible').count(),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.close()}}finally{await adminBrowser.close()}
    r=await report('?from=2026-01-01&to=2026-12-31&user=4',admin);data=await r.json();assert.equal(data.entries.length,0);assert.equal(data.users.length,5);
    assert.equal((await report('?from=2026-02-31',admin)).status,400); assert.equal((await report('?from=2026-12-01&to=2026-11-01',admin)).status,400);
    const change=(cookie,currentPassword,newPassword)=>fetch(base+'/api/admin/change-password',{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({currentPassword,newPassword})});
    assert.equal((await change(user,'senha-teste','outra-senha')).status,403);assert.equal((await change(admin,'senha-teste','nova-senha-admin')).status,403);
    assert.equal((await fetch(base+'/api/admin/users/1',{method:'PUT',headers:{cookie:otherAdmin,'content-type':'application/json'},body:JSON.stringify({username:'admin',password:'outra-senha',role:'admin'})})).status,403);
    assert.equal((await fetch(base+'/api/admin/users/1',{method:'DELETE',headers:{cookie:otherAdmin}})).status,403);
    assert.equal((await change(otherAdmin,'senha-teste','nova-senha-admin')).status,200);assert.equal((await report('',otherAdmin)).status,401);
    const sameLogin=await fetch(base+'/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'admin',password:'senha-teste'})});assert.equal(sameLogin.status,200);
  } finally {child.kill();await new Promise(r=>child.once('exit',r));rmSync(dir,{recursive:true,force:true});}
});
