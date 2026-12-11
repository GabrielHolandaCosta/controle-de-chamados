'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
test('administrador cadastra e edita nome sem alterar login ou perder dados antigos', async () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nomes-'));
  fs.mkdirSync(path.join(dir,'data'));
  fs.cpSync('public',path.join(dir,'public'),{recursive:true});
  fs.copyFileSync('server.js',path.join(dir,'server.js'));
  const db=new DatabaseSync(path.join(dir,'data','chamados.db'));
  db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL,created_at TEXT NOT NULL)');
  const hash=crypto.createHash('sha256').update('senha-teste').digest('hex');
  db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(1,'admin',hash,'admin','2026-01-01');
  db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(2,'gabrielh',hash,'user','2026-01-01');
  db.close();
  const port=34000+Math.floor(Math.random()*10000),base=`http://127.0.0.1:${port}`;
  const child=spawn(process.execPath,[path.join(dir,'server.js')],{env:{...process.env,PORT:String(port)},stdio:'ignore'});
  try {
    let ready=false;for(let i=0;i<100;i++){try{await fetch(base+'/api/session');ready=true;break}catch{await new Promise(r=>setTimeout(r,100))}}assert(ready);
    const login=async username=>{const response=await fetch(base+'/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username,password:'senha-teste'})});assert.equal(response.status,200);return response.headers.get('set-cookie').split(';')[0]};
    const admin=await login('admin'),user=await login('gabrielh');
    const request=(route,cookie,method='GET',body)=>fetch(base+route,{method,headers:{cookie,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    let response=await request('/api/admin/users',admin);let users=(await response.json()).users;assert.equal(users.find(u=>u.username==='gabrielh').displayName,'gabrielh');
    response=await request('/api/admin/users/2',admin,'PUT',{username:'gabrielh',role:'user',firstName:'Gabriel',lastName:'Holanda Costa'});assert.equal(response.status,200);
    const again=await login('gabrielh');response=await request('/api/session',again);assert.equal((await response.json()).user.displayName,'Gabriel Holanda Costa');
    response=await request('/api/plantao/weeks',again,'POST',{startDate:'2026-12-12',endDate:'2026-12-18'});assert.equal(response.status,201);
    response=await request('/api/plantao/weeks',admin);assert.equal((await response.json()).weeks.find(w=>w.username==='gabrielh').displayName,'Gabriel Holanda Costa');
    response=await request('/api/admin/users/2',admin,'PUT',{username:'gabrielh',role:'user'});assert.equal(response.status,200);
    response=await request('/api/admin/users',admin);users=(await response.json()).users;assert.equal(users.find(u=>u.username==='gabrielh').displayName,'Gabriel Holanda Costa');
    response=await request('/api/admin/users',admin,'POST',{username:'ana',password:'senha-teste',role:'user',firstName:'Ana',lastName:'Silva'});assert.equal(response.status,201);
    response=await request('/api/admin/users',admin);users=(await response.json()).users;assert.equal(users.find(u=>u.username==='ana').displayName,'Ana Silva');
    response=await request('/api/admin/users',admin,'POST',{username:'semplantao',password:'senha-teste',role:'user',plantaoAccess:false});assert.equal(response.status,201);
    const denied=await login('semplantao');response=await request('/api/session',denied);assert.equal((await response.json()).user.plantaoAccess,false);
    for(const endpoint of ['/api/plantao/calls','/api/plantao/weeks','/api/plantao/preview','/api/plantao/call-links','/api/plantao/date-filter']){response=await request(endpoint,denied);assert.equal(response.status,403,endpoint)}
    response=await request('/api/calls',denied);assert.equal(response.status,200);response=await fetch(base+'/plantao',{headers:{cookie:denied},redirect:'manual'});assert.equal(response.status,302);
    response=await request('/api/admin/users',admin);users=(await response.json()).users;const id=users.find(u=>u.username==='semplantao').id;assert.equal(users.find(u=>u.id===id).plantaoAccess,0);
    response=await request('/api/admin/users/'+id,admin,'PUT',{username:'semplantao',role:'user',plantaoAccess:true});assert.equal(response.status,200);const granted=await login('semplantao');response=await request('/api/plantao/weeks',granted);assert.equal(response.status,200);
  } finally {child.kill();await new Promise(resolve=>child.once('exit',resolve));fs.rmSync(dir,{recursive:true,force:true});}
});
