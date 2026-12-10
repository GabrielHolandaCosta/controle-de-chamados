'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, mkdirSync, copyFileSync, cpSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');

test('relatório mantém usuários sem chamados e restringe acesso', async () => {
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
    const planted=await fetch(base+'/api/plantao/calls',{method:'PUT',headers:{cookie:user,'content-type':'application/json'},body:JSON.stringify({records:{'2026-11-24':[{service:'Plantão de teste',start:'23:00',end:'01:00'}]}})});assert.equal(planted.status,200);
    assert.equal((await report('',null)).status,401); assert.equal((await report('',user)).status,403);
    let r=await report('?from=2026-11-01&to=2026-11-30',admin);assert.equal(r.status,200);let data=await r.json();assert.deepEqual(data.users.map(u=>u.username).sort(),['admin','ana','bia','sem_registros']);assert.equal(data.entries.length,2);
    r=await report('?from=2026-11-24&to=2026-11-24&user=2',admin);data=await r.json();assert.equal(data.entries.length,1);assert.equal(data.entries[0].os,'123');
    r=await report('?from=2026-11-24&to=2026-11-24&user=2&type=plantao',admin);data=await r.json();assert.equal(data.entries.length,1);assert.equal(data.entries[0].service,'Plantão de teste');
    assert.equal((await report('?type=plantao',user)).status,403);assert.equal((await report('?type=invalido',admin)).status,400);
    const {chromium}=require('C:/Users/gabrielcosta/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
    const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    for(const width of [390,820,1000,1366]){const page=await browser.newPage({viewport:{width,height:850}});await page.context().addCookies([{name:'session',value:admin.split('=')[1],url:base}]);await page.goto(base+'/relatorio',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelector('#user').options.length>1);assert.equal(await page.locator('#reportType option[value=calls]').textContent(),'Chamados');if(width>=821){const fields=await Promise.all(['#user','#reportType','#mode','#single'].map(selector=>page.locator(selector).boundingBox()));assert(fields.every(box=>Math.abs(box.y-fields[0].y)<2),`filtros não alinhados em ${width}px`);await page.selectOption('#mode','range');const range=await Promise.all(['#user','#reportType','#mode','#from','#to'].map(selector=>page.locator(selector).boundingBox()));assert(range.every(box=>Math.abs(box.y-range[0].y)<2),`intervalo não alinhado em ${width}px`)}assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.close()}
    try{for(const width of [390,1366]){const page=await browser.newPage({viewport:{width,height:850}});await page.route('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',route=>route.fulfill({path:'C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs/dist/exceljs.min.js'}));await page.context().addCookies([{name:'session',value:admin.split('=')[1],url:base}]);await page.goto(base+'/relatorio',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelector('#user').options.length>1);await page.selectOption('#user','2');await page.selectOption('#reportType','plantao');await page.selectOption('#mode','all');await page.waitForFunction(()=>document.querySelector('#resultsTitle').textContent.includes('Plantões'));assert.match(await page.locator('#rows').innerText(),/Plantão de teste/);assert.doesNotMatch(await page.locator('#rows').innerText(),/Chamado A/);await page.click('#export');assert.equal(await page.locator('#exportType').inputValue(),'plantao');await page.selectOption('#exportMode','all');await page.locator('input[name=exportFormat][value=detailed]').check();const waiting=page.waitForEvent('download');await page.click('#confirmExport');const download=await waiting;assert.equal(download.suggestedFilename(),'relatorio-plantao.xlsx');const book=new (require('C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs')).Workbook();await book.xlsx.readFile(await download.path());assert.equal(book.worksheets[0].name,'Plantão');assert.match(JSON.stringify(book.worksheets[0].getSheetValues()),/Plantão de teste/);assert.doesNotMatch(JSON.stringify(book.worksheets[0].getSheetValues()),/Chamado A/);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.close()}}finally{await browser.close()}
    const created=await fetch(base+'/api/admin/users',{method:'POST',headers:{cookie:admin,'content-type':'application/json'},body:JSON.stringify({username:'admin2',password:'senha-teste',role:'admin'})});assert.equal(created.status,201);
    const otherAdmin=await login('admin2');
    await fetch(base+'/api/help/seen',{method:'PUT',headers:{cookie:admin}});
    await fetch(base+'/api/help/seen',{method:'PUT',headers:{cookie:otherAdmin}});
    const adminBrowser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    {const page=await adminBrowser.newPage({viewport:{width:390,height:850},reducedMotion:'reduce'});await page.context().addCookies([{name:'session',value:admin.split('=')[1],url:base}]);await page.goto(base+'/admin',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Ajuda',exact:true}).click();assert.match(await page.locator('#guidedHelpTitle').innerText(),/Criar uma conta/);await page.locator('.guided-help-frame').waitFor({state:'visible'});await page.locator('.guided-help-close').click();assert.equal(await page.evaluate(()=>window.scrollY),0);await page.close()}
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
