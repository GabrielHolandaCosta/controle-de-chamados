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
 const ordinary={'2026-12-01':[{_id:'normal',service:'Chamado comum'}]}, duty={'2026-12-02':[{_id:'plantao1',service:'Plantão',start:'22:00',end:'01:30'}]};
 assert.equal((await request('/api/calls',a,'PUT',{records:ordinary})).status,200);
 assert.equal((await request('/api/plantao/calls',a,'PUT',{records:duty})).status,200);
 assert.deepEqual((await request('/api/calls',a)).data.records,ordinary);assert.deepEqual((await request('/api/plantao/calls',a)).data.records,duty);
 assert.equal((await request('/api/plantao/call-links',a,'POST',{callId:'plantao1',targetUserId:2})).status,200);
 assert.equal((await request('/api/plantao/calls',b)).data.records['2026-12-02'][0].service,'Plantão');assert.deepEqual((await request('/api/calls',b)).data.records,{});
 duty['2026-12-02'][0].service='Plantão atualizado';await request('/api/plantao/calls',a,'PUT',{records:duty,changedCallIds:['plantao1']});assert.equal((await request('/api/plantao/calls',b)).data.records['2026-12-02'][0].service,'Plantão atualizado');
 await request('/api/plantao/date-filter',a,'PUT',{from:'2026-12-01',to:'2026-12-31'});assert.equal((await request('/api/date-filter',a)).data.pinned,null);
 await request('/api/help/seen',a,'PUT');
 const { chromium }=require('C:/Users/gabrielcosta/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
 const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 for(const width of [390,1366]){const page=await browser.newPage({viewport:{width,height:850}});await page.route('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',route=>route.fulfill({path:'C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs/dist/exceljs.min.js'}));await page.context().addCookies([{name:'session',value:a.split('=')[1],url:origin}]);await page.goto(origin+'/plantao');await page.waitForSelector('.plantao-export');await page.waitForTimeout(1200);assert.equal(await page.title(),'Plantão de TI · Chamados');assert.equal(await page.locator('.area-plantao').getAttribute('aria-current'),'page');await page.locator('.plantao-export').click();assert(await page.locator('.plantao-month').isVisible());assert(!(await page.locator('.plantao-day').isVisible()));await page.locator('#plantaoMonth').fill('2026-12');if(width===1366){const downloading=page.waitForEvent('download');await page.locator('.plantao-dialog .confirm').click();const download=await downloading;assert(download.suggestedFilename().startsWith('plantao-'));const workbook=new (require('C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs')).Workbook();await workbook.xlsx.readFile(await download.path());assert.equal(workbook.worksheets[0].name,'Plantão');assert.match(String(workbook.worksheets[0].getCell('A1').value),/PLANTÃO DO DIA/);assert.match(JSON.stringify(workbook.worksheets[0].getSheetValues()),/Plantão atualizado/);assert.doesNotMatch(JSON.stringify(workbook.worksheets[0].getSheetValues()),/Chamado comum/)}await page.locator('#plantaoPeriod').selectOption('range');assert(await page.locator('.plantao-range').isVisible());assert(!(await page.locator('.plantao-month').isVisible()));const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false,`overflow at ${width}`);await page.close()}
 await browser.close();console.log('Plantão: isolamento, autenticação, vínculo, filtro, Excel e interface desktop/celular OK');
 }finally{child.kill();}})().catch(error=>{console.error(error);process.exitCode=1});
