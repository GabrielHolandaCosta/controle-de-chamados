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
    assert.equal((await report('',null)).status,401); assert.equal((await report('',user)).status,403);
    let r=await report('?from=2026-11-01&to=2026-11-30',admin);assert.equal(r.status,200);let data=await r.json();assert.deepEqual(data.users.map(u=>u.username).sort(),['admin','ana','bia','sem_registros']);assert.equal(data.entries.length,2);
    r=await report('?from=2026-11-24&to=2026-11-24&user=2',admin);data=await r.json();assert.equal(data.entries.length,1);assert.equal(data.entries[0].os,'123');
    r=await report('?from=2026-01-01&to=2026-12-31&user=4',admin);data=await r.json();assert.equal(data.entries.length,0);assert.equal(data.users.length,4);
    assert.equal((await report('?from=2026-02-31',admin)).status,400); assert.equal((await report('?from=2026-12-01&to=2026-11-01',admin)).status,400);
  } finally {child.kill();await new Promise(r=>child.once('exit',r));rmSync(dir,{recursive:true,force:true});}
});
