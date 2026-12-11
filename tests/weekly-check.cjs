'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const {mkdtempSync, mkdirSync, copyFileSync, cpSync, rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {DatabaseSync} = require('node:sqlite');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');

test('migração do período histórico é idempotente e preserva reservas e atendimentos', () => {
  const source = fs.readFileSync('server.js', 'utf8');
  const code = source.slice(source.indexOf('function migrateByronPlantao('), source.indexOf('\nconst port ='));
  const migrate = vm.runInNewContext(`${code}; migrateByronPlantao`);
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT,role TEXT);
      CREATE TABLE plantao_weeks(id INTEGER PRIMARY KEY,start_date TEXT,end_date TEXT,user_id INTEGER,username TEXT,created_at TEXT);
      CREATE TABLE plantao_calls(user_id INTEGER,content TEXT);`);
    assert.equal(migrate(db), 'missing-user');
    db.prepare('INSERT INTO users VALUES(?,?,?)').run(2,'byrons','user');
    db.prepare('INSERT INTO plantao_calls VALUES(?,?)').run(2,'{"2026-12-04":[{"service":"Teste"}]}');
    db.prepare('INSERT INTO plantao_weeks VALUES(?,?,?,?,?,?)').run(1,'2026-12-10','2026-12-14',3,'outra pessoa','x');
    assert.equal(migrate(db), 'created');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM plantao_weeks').get().n, 2);
    assert.deepEqual({...db.prepare('SELECT start_date,end_date,user_id FROM plantao_weeks WHERE user_id=2').get()}, {start_date:'2026-12-04',end_date:'2026-12-11',user_id:2});
    assert.equal(db.prepare('SELECT username FROM plantao_weeks WHERE user_id=3').get().username, 'outra pessoa');
    assert.equal(migrate(db), 'already-applied');
    db.exec('DELETE FROM plantao_weeks');
    assert.equal(migrate(db), 'already-applied');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM plantao_weeks').get().n, 0);
    assert.equal(db.prepare('SELECT content FROM plantao_calls').get().content,'{"2026-12-04":[{"service":"Teste"}]}');
    db.exec('DELETE FROM app_migrations');
    db.prepare('INSERT INTO plantao_weeks VALUES(?,?,?,?,?,?)').run(2,'2026-12-04','2026-12-11',2,'byrons','x');
    assert.equal(migrate(db), 'existing');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM plantao_weeks').get().n, 1);
    assert.equal(migrate(db), 'already-applied');
    db.exec('DELETE FROM app_migrations; DELETE FROM plantao_weeks');
    db.prepare('INSERT INTO plantao_weeks VALUES(?,?,?,?,?,?)').run(3,'2026-12-06','2026-12-09',2,'byrons','x');
    assert.equal(migrate(db), 'conflict');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM plantao_weeks').get().n, 1);
  } finally { db.close(); }
});

test('escala respeita datas inclusivas, permissões e concorrência', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'plantao-weeks-'));
  mkdirSync(path.join(dir, 'data'));
  cpSync('public', path.join(dir, 'public'), {recursive:true});
  copyFileSync('server.js', path.join(dir, 'server.js'));
  const db = new DatabaseSync(path.join(dir, 'data', 'chamados.db'));
  db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL,created_at TEXT NOT NULL)');
  const hash = crypto.createHash('sha256').update('senha-teste').digest('hex');
  for (const [id, name, role] of [[1,'admin','admin'],[2,'ana','user'],[3,'bia','user']]) {
    db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(id,name,hash,role,'2026-01-01');
  }
  db.close();
  const port = 34000 + Math.floor(Math.random() * 10000);
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(dir,'server.js')], {env:{...process.env,PORT:String(port)},stdio:'ignore'});
  try {
    let ready = false;
    for (let i=0; i<100; i++) {
      try { await fetch(base + '/api/session'); ready = true; break; }
      catch { await new Promise(resolve => setTimeout(resolve, 100)); }
    }
    assert.ok(ready, 'servidor iniciou');
    async function login(username) {
      const response = await fetch(base + '/api/login', {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username,password:'senha-teste'})});
      assert.equal(response.status, 200);
      return response.headers.get('set-cookie').split(';')[0];
    }
    const [admin, ana, bia] = await Promise.all(['admin','ana','bia'].map(login));
    async function request(method, route, cookie, body) {
      const response = await fetch(base + route, {method,headers:{...(cookie ? {cookie} : {}),...(body ? {'content-type':'application/json'} : {})},...(body ? {body:JSON.stringify(body)} : {})});
      return {status:response.status, body:await response.json()};
    }
    const endpoint = '/api/plantao/weeks';
    const calls = {'2026-12-04':[{_id:'existente',service:'Atendimento anterior',start:'23:00',end:'01:00'}]};
    assert.equal((await request('PUT','/api/plantao/calls',ana,{records:calls})).status,200);
    const blank = {'2026-12-04':[...calls['2026-12-04'], {opened:'NÃO'}]};
    assert.equal((await request('PUT','/api/plantao/calls',ana,{records:blank})).status,403);
    assert.equal((await request('GET',endpoint)).status, 401);
    assert.equal((await request('POST',endpoint,admin,{startDate:'2026-12-04',endDate:'2026-12-11'})).status, 403);
    for (const range of [
      {startDate:'2026-02-30',endDate:'2026-03-03'},
      {startDate:'2026-12-05',endDate:'2026-12-04'},
      {startDate:'2026-12-04',endDate:'2026-12-12'},
      {startDate:'2026-12-29',endDate:'2027-01-06'},
      {startDate:'2026-12-05'},
    ]) assert.equal((await request('POST',endpoint,ana,range)).status, 400);
    const longRange = await request('POST',endpoint,ana,{startDate:'2026-12-12',endDate:'2026-12-20'});
    assert.equal(longRange.status,400);assert.match(longRange.body.error,/máximo uma semana/);
    const allowedWeek = await request('POST',endpoint,ana,{startDate:'2026-12-12',endDate:'2026-12-19'});
    assert.equal(allowedWeek.status,201);
    const conflict = await request('POST',endpoint,bia,{startDate:'2026-12-18',endDate:'2026-12-27'});
    assert.equal(conflict.status,409);assert.match(conflict.body.error,/plantão de ana.*12\/12\/2026 a 19\/12\/2026/);
    assert.equal((await request('DELETE',`${endpoint}/${allowedWeek.body.week.id}`,ana)).status,200);
    const competing = await Promise.all([
      request('POST',endpoint,ana,{startDate:'2026-12-04',endDate:'2026-12-10'}),
      request('POST',endpoint,bia,{startDate:'2026-12-04',endDate:'2026-12-10'})
    ]);
    assert.deepEqual(competing.map(result=>result.status).sort(), [201,409]);
    const winner = competing.find(result=>result.status===201).body.week;
    const winnerCookie = winner.userId === 2 ? ana : bia;
    const otherCookie = winner.userId === 2 ? bia : ana;
    const otherRecords = winner.userId === 2 ? {'2026-12-04':[{opened:'NÃO'}]} : blank;
    assert.equal((await request('PUT','/api/plantao/calls',otherCookie,{records:otherRecords})).status,403);
    const winnerRecords = winner.userId === 2 ? blank : {'2026-12-04':[{opened:'NÃO'}]};
    assert.equal((await request('PUT','/api/plantao/calls',winnerCookie,{records:winnerRecords})).status,200);
    assert.equal((await request('PUT','/api/plantao/calls',winnerCookie,{records:winner.userId === 2 ? calls : {}})).status,200);
    assert.equal((await request('POST',endpoint,bia,{startDate:'2026-12-10',endDate:'2026-12-16'})).status,409);
    const adjacent = await request('POST',endpoint,bia,{startDate:'2026-12-11',endDate:'2026-12-11'});
    assert.equal(adjacent.status, 201);
    const spanning = await request('GET',`${endpoint}?from=2026-12-10&to=2026-12-10`,admin);
    assert.equal(spanning.status, 200);
    assert.deepEqual(spanning.body.weeks.map(week=>week.id),[winner.id]);
    assert.equal((await request('GET',`${endpoint}?from=2026-02-30`,ana)).status,400);
    const loser = winner.userId === 2 ? bia : ana;
    assert.equal((await request('DELETE',`${endpoint}/${winner.id}`,loser)).status,403);
    assert.equal((await request('DELETE',`${endpoint}/${winner.id}`,admin)).status,200);
    assert.equal((await request('DELETE',`${endpoint}/${adjacent.body.week.id}`,bia)).status,200);
    assert.deepEqual((await request('GET',endpoint,admin)).body.weeks,[]);
    assert.equal((await request('DELETE',`${endpoint}/${winner.id}`,admin)).status,404);
    assert.deepEqual((await request('GET','/api/plantao/calls',ana)).body.records,calls);
    const historical = await request('POST',endpoint,ana,{startDate:'2026-12-20',endDate:'2026-12-24'});
    assert.equal(historical.status,201);
    assert.equal((await request('DELETE','/api/admin/users/2',admin)).status,200);
    const afterDelete = (await request('GET',endpoint,admin)).body.weeks;
    assert.equal(afterDelete.length,1);
    assert.equal(afterDelete[0].username,'ana');
    assert.equal(afterDelete[0].userId,null);
  } finally {
    child.kill();
    if (child.exitCode === null) await new Promise(resolve=>child.once('exit',resolve));
    rmSync(dir,{recursive:true,force:true});
  }
});
