'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawn} = require('node:child_process');
const {DatabaseSync} = require('node:sqlite');
const {chromium} = require('C:/Users/gabrielcosta/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

test('a escala funciona pela tela de plantão com servidor real', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plantao-ui-integration-'));
  fs.mkdirSync(path.join(dir, 'data'));
  fs.cpSync('public', path.join(dir, 'public'), {recursive:true});
  fs.copyFileSync('server.js', path.join(dir, 'server.js'));
  const db = new DatabaseSync(path.join(dir, 'data', 'chamados.db'));
  db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL,created_at TEXT NOT NULL)');
  const hash = crypto.createHash('sha256').update('senha-teste').digest('hex');
  for (const [id, name, role] of [[1,'admin','admin'],[2,'ana','user'],[3,'bia','user']]) {
    db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(id,name,hash,role,'2026-01-01');
  }
  db.close();
  const port = 35000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(dir,'server.js')], {env:{...process.env,PORT:String(port)},stdio:'ignore'});
  let browser;
  try {
    let ready = false;
    for (let i=0; i<100; i++) {
      try { await fetch(base + '/api/session'); ready=true; break; }
      catch { await new Promise(resolve => setTimeout(resolve,100)); }
    }
    assert.ok(ready);
    async function login(username) {
      const response = await fetch(base + '/api/login', {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username,password:'senha-teste'})});
      assert.equal(response.status,200);
      return response.headers.get('set-cookie').split(';')[0];
    }
    const [admin,ana,bia] = await Promise.all(['admin','ana','bia'].map(login));
    for (const cookie of [ana,bia]) await fetch(base+'/api/help/seen',{method:'PUT',headers:{cookie}});
    browser = await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    for (const [width,cookie,start,end] of [[360,ana,'2026-12-04','2026-12-10'],[1366,bia,'2026-12-12','2026-12-19']]) {
      const page = await browser.newPage({viewport:{width,height:850}});
      await page.route('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',route=>route.fulfill({path:'C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs/dist/exceljs.min.js'}));
      await page.context().addCookies([{name:'session',value:cookie.split('=')[1],url:base}]);
      await page.goto(base+'/plantao',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.querySelector('#saveStatus').textContent.includes('Histórico'));
      if (cookie === bia) {
        await page.locator('#newDate').fill('2026-12-04');
        await page.getByRole('button',{name:'+ Adicionar atendimento'}).click();
        await page.getByRole('dialog',{name:'Confira sua escala'}).waitFor();
        assert.match(await page.locator('.week-warning-message').innerText(), /04\/12\/2026.*ana/);
        await page.getByRole('button',{name:'Fechar aviso'}).click();
      }
      await page.locator('#newDate').fill(start);
      await page.getByRole('button',{name:'+ Adicionar atendimento'}).click();
      await page.getByRole('dialog',{name:'Confira sua escala'}).waitFor();
      await page.getByRole('button',{name:'Abrir minha escala'}).click();
      if (cookie === bia) {
        await page.locator('[name=startDate]').fill('2026-12-09');
        await page.locator('[name=endDate]').fill('2026-12-19');
        await page.getByRole('button',{name:'Reservar período'}).click();
        await page.getByText(/coincide com o plantão de ana/).waitFor();
        await page.locator('[name=startDate]').fill('2026-12-12');
        await page.locator('[name=endDate]').fill('2026-12-20');
        await page.getByRole('button',{name:'Reservar período'}).click();
        await page.getByText(/máximo uma semana/).waitFor();
      }
      await page.locator('[name=startDate]').fill(start);
      await page.locator('[name=endDate]').fill(end);
      await page.getByRole('button',{name:'Reservar período'}).click();
      await page.getByText('Período reservado com sucesso.').waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth),false);
      const dialog = await page.locator('.week-dialog[open]').boundingBox();
      assert(dialog.x>=0 && dialog.x+dialog.width<=width);
      await page.getByRole('button',{name:'Fechar escala'}).click();
      await page.locator('#newDate').fill(start);
      await page.getByRole('button',{name:'+ Adicionar atendimento'}).click();
      await page.locator(`[data-date="${start}"] tbody tr`).waitFor();
      await page.getByRole('button',{name:'Exportar plantão'}).click();await page.locator('#plantaoMonth').fill('2026-12');
      const downloading=page.waitForEvent('download');await page.getByRole('button',{name:'Baixar Excel'}).click();
      const book=new (require('C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs')).Workbook();await book.xlsx.readFile(await (await downloading).path());
      assert.deepEqual(book.worksheets.map(sheet=>sheet.name),['Dezembro de 2026']);
      assert.match(book.worksheets[0].getCell('C2').value,cookie===bia?/12\/12 A 19\/12 - bia/:/04\/12 A 10\/12 - ana/);
      await page.close();
    }
    const response = await fetch(base+'/api/plantao/weeks',{headers:{cookie:admin}});
    assert.equal(response.status,200);
    assert.deepEqual((await response.json()).weeks.map(w=>[w.startDate,w.endDate,w.username]).sort(),[
      ['2026-12-04','2026-12-10','ana'],['2026-12-12','2026-12-19','bia']
    ]);
    const unauthenticated = await fetch(base+'/api/plantao/weeks');
    assert.equal(unauthenticated.status,401);
  } finally {
    if (browser) await browser.close();
    child.kill();
    if (child.exitCode === null) await new Promise(resolve=>child.once('exit',resolve));
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
