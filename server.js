const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const mergePlantaoContinuations = require('./public/plantao-continuations.js');
function migrateByronPlantao(db) {
  const key = 'plantao_byrons_2026_12_04_11';
  const startDate = '2026-12-04';
  const endDate = '2026-12-11';
  db.exec('CREATE TABLE IF NOT EXISTS app_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  db.exec('BEGIN IMMEDIATE');
  try {
    if (db.prepare('SELECT name FROM app_migrations WHERE name=?').get(key)) {
      db.exec('COMMIT');
      return 'already-applied';
    }
    const user = db.prepare("SELECT id, username FROM users WHERE username=? AND role<>'admin'").get('byrons');
    if (!user) {
      db.exec('COMMIT');
      return 'missing-user';
    }
    // This explicitly requested historical period may overlap a later reservation
    // from another person. Keep both records; normal reservations remain exclusive.
    const overlap = db.prepare('SELECT user_id, start_date, end_date FROM plantao_weeks WHERE user_id=? AND start_date<=? AND end_date>=?').all(user.id, endDate, startDate);
    if (overlap.length && !(overlap.length === 1 && overlap[0].start_date === startDate && overlap[0].end_date === endDate)) {
      db.exec('COMMIT');
      return 'conflict';
    }
    const now = new Date().toISOString();
    if (!overlap.length) {
      db.prepare('INSERT INTO plantao_weeks(start_date,end_date,user_id,username,created_at) VALUES(?,?,?,?,?)')
        .run(startDate, endDate, user.id, user.username, now);
    }
    db.prepare('INSERT INTO app_migrations(name,applied_at) VALUES(?,?)').run(key, now);
    db.exec('COMMIT');
    return overlap.length ? 'existing' : 'created';
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}


const port = process.env.PORT || 3000;
const projectRoot = __dirname;
const publicRoot = path.join(projectRoot, 'public');
const db = new DatabaseSync(path.join(projectRoot, 'data', 'chamados.db'));
const sessions = new Map();
const instanceId = crypto.randomUUID();
db.exec(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user', created_at TEXT NOT NULL);`);
const userColumns = new Set(db.prepare('PRAGMA table_info(users)').all().map(column => column.name));
if (!userColumns.has('first_name')) db.exec("ALTER TABLE users ADD COLUMN first_name TEXT NOT NULL DEFAULT ''");
if (!userColumns.has('last_name')) db.exec("ALTER TABLE users ADD COLUMN last_name TEXT NOT NULL DEFAULT ''");
if (!userColumns.has('plantao_access')) db.exec('ALTER TABLE users ADD COLUMN plantao_access INTEGER NOT NULL DEFAULT 1');
const fullName = (first, last, fallback) => [first, last].filter(Boolean).join(' ').trim() || fallback;
db.exec(`CREATE TABLE IF NOT EXISTS calls (user_id INTEGER PRIMARY KEY, content TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL, FOREIGN KEY(user_id) REFERENCES users(id));`);
db.exec(`CREATE TABLE IF NOT EXISTS notes (user_id INTEGER PRIMARY KEY, content TEXT NOT NULL DEFAULT '[]', updated_at TEXT NOT NULL, FOREIGN KEY(user_id) REFERENCES users(id));`);
db.exec(`CREATE TABLE IF NOT EXISTS help_seen (user_id INTEGER PRIMARY KEY, FOREIGN KEY(user_id) REFERENCES users(id));`);
db.exec(`CREATE TABLE IF NOT EXISTS user_preferences (user_id INTEGER PRIMARY KEY, pinned_from TEXT, pinned_to TEXT, FOREIGN KEY(user_id) REFERENCES users(id));`);
db.exec(`CREATE TRIGGER IF NOT EXISTS delete_user_preferences AFTER DELETE ON users BEGIN DELETE FROM user_preferences WHERE user_id=OLD.id; END;`);
const hasSeenHelp = db.prepare('SELECT 1 FROM help_seen WHERE user_id = ?');
const markHelpSeen = db.prepare('INSERT OR IGNORE INTO help_seen (user_id) VALUES (?)');
db.exec(`CREATE TABLE IF NOT EXISTS call_links (call_id TEXT NOT NULL, user_id INTEGER NOT NULL, linked_by INTEGER NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(call_id,user_id), FOREIGN KEY(user_id) REFERENCES users(id));`);
db.exec(`CREATE TABLE IF NOT EXISTS plantao_calls (user_id INTEGER PRIMARY KEY, content TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL, FOREIGN KEY(user_id) REFERENCES users(id));
CREATE TABLE IF NOT EXISTS plantao_links (call_id TEXT NOT NULL, user_id INTEGER NOT NULL, linked_by INTEGER NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(call_id,user_id), FOREIGN KEY(user_id) REFERENCES users(id));
CREATE TABLE IF NOT EXISTS plantao_preferences (user_id INTEGER PRIMARY KEY, pinned_from TEXT, pinned_to TEXT, FOREIGN KEY(user_id) REFERENCES users(id));`);
db.exec(`CREATE TABLE IF NOT EXISTS plantao_weeks (
  id INTEGER PRIMARY KEY,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  user_id INTEGER,
  username TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS plantao_weeks_dates ON plantao_weeks(start_date, end_date);
CREATE TRIGGER IF NOT EXISTS preserve_plantao_weeks_on_user_delete
  BEFORE DELETE ON users BEGIN UPDATE plantao_weeks SET user_id=NULL WHERE user_id=OLD.id; END;`);
const historicalPlantaoResult = migrateByronPlantao(db);
if (historicalPlantaoResult === 'conflict') {
  console.warn('Período histórico de plantão não registrado: há uma reserva sobreposta.');
}
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);
const legacyHash = value => crypto.createHash('sha256').update(value).digest('hex');
const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
async function hash(value) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scrypt(value, salt, 32, scryptOptions);
  return `scrypt$32768$8$3$${salt}$${derived.toString('hex')}`;
}
async function verifyPassword(value, stored) {
  if (/^[a-f0-9]{64}$/.test(stored)) {
    const actual = Buffer.from(legacyHash(value), 'hex');
    return crypto.timingSafeEqual(actual, Buffer.from(stored, 'hex'));
  }
  const parts = stored.split('$');
  if (parts.length !== 6 || parts.slice(0, 4).join('$') !== 'scrypt$32768$8$3' || !/^[a-f0-9]{32}$/.test(parts[4]) || !/^[a-f0-9]{64}$/.test(parts[5])) return false;
  const actual = await scrypt(value, parts[4], 32, scryptOptions);
  return crypto.timingSafeEqual(actual, Buffer.from(parts[5], 'hex'));
}
const loginAttempts = new Map();
const loginWindowMs = 15 * 60 * 1000;
function tooManyAttempts(name) { const entry = loginAttempts.get(name); if (!entry) return false; if (Date.now() >= entry.until) { loginAttempts.delete(name); return false; } return entry.count >= 5; }
function failedAttempt(name) { const now = Date.now(); for (const [key,entry] of loginAttempts) if (entry.until <= now) loginAttempts.delete(key); if (loginAttempts.size >= 10000 && !loginAttempts.has(name)) return; const entry = loginAttempts.get(name); if (!entry || entry.until <= now) loginAttempts.set(name,{count:1,until:now+loginWindowMs}); else entry.count++; }
function revokeUserSessions(id) { for (const [token, session] of sessions) if (session.id === id) sessions.delete(token); }
const admin = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
if (!admin) console.warn('Conta admin não encontrada. Configure a conta inicial usando ADMIN_INITIAL_PASSWORD.');
if (!admin && process.env.ADMIN_INITIAL_PASSWORD && process.env.ADMIN_INITIAL_PASSWORD.length < 5) throw new Error('ADMIN_INITIAL_PASSWORD deve ter pelo menos 5 caracteres.');
const adminReady = !admin && process.env.ADMIN_INITIAL_PASSWORD ? hash(process.env.ADMIN_INITIAL_PASSWORD).then(passwordHash => db.prepare('INSERT INTO users(username,password_hash,role,created_at) VALUES(?,?,?,?)').run('admin', passwordHash, 'admin', new Date().toISOString())) : Promise.resolve();

function send(res, status, body, type='application/json') { res.writeHead(status, {'Content-Type': `${type}; charset=utf-8`}); res.end(type === 'application/json' ? JSON.stringify(body) : body); }
function readBody(req) { return new Promise((resolve,reject)=>{let raw='';req.on('data',chunk=>raw+=chunk);req.on('end',()=>{try{resolve(raw ? JSON.parse(raw) : {})}catch{reject(new Error('JSON inválido'))}});req.on('error',reject);}); }
function userFrom(req) { const token=(req.headers.cookie||'').match(/session=([^;]+)/)?.[1]; const session=token ? sessions.get(token) : null; if(!session)return null; if(session.expiresAt<=Date.now()){sessions.delete(token);return null;} const {expiresAt,...user}=session; const profile=db.prepare('SELECT first_name,last_name,plantao_access FROM users WHERE id=?').get(user.id); if (!profile) return null; return {...user,plantaoAccess:user.role==='admin'||Boolean(profile.plantao_access),firstName:profile?.first_name||'',lastName:profile?.last_name||'',displayName:fullName(profile?.first_name,profile?.last_name,user.username)}; }
function requireUser(req,res) { const user=userFrom(req); if(!user){send(res,401,{error:'Faça login para continuar.'});return null;} return user; }
function validCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function mime(file) { return ({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'})[path.extname(file)] || 'application/octet-stream'; }
function staticFile(res, file) { const target=path.join(publicRoot,file); if(!target.startsWith(publicRoot) || !fs.existsSync(target)){send(res,404,'Página não encontrada','text/plain');return;} send(res,200,fs.readFileSync(target),mime(target)); }
function parseRecords(record){try{const value=record?.content?JSON.parse(record.content):null;return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return{}}}
function locateCall(records,callId){for(const[date,rows]of Object.entries(records)){const index=Array.isArray(rows)?rows.findIndex(row=>row&&row._id===callId):-1;if(index!==-1)return{date,index,row:rows[index]}}return null}
function removeCall(records,callId){for(const date of Object.keys(records)){if(!Array.isArray(records[date]))continue;records[date]=records[date].filter(row=>row&&row._id!==callId);if(!records[date].length)delete records[date]}}
function saveRecords(userId,records,callsTable='calls'){const updatedAt=new Date().toISOString();db.prepare(`INSERT INTO ${callsTable}(user_id,content,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at`).run(userId,JSON.stringify(records),updatedAt);return updatedAt}
function sameCallsIgnoringOrder(left,right){const normalized=records=>Object.keys(records||{}).sort().map(date=>[date,(Array.isArray(records[date])?records[date]:[]).map(row=>JSON.stringify(row)).sort()]);return JSON.stringify(normalized(left))===JSON.stringify(normalized(right))}
function linkMapFor(userId,linksTable='call_links'){const rows=db.prepare(`SELECT mine.call_id,u.id,u.username,participant.linked_by FROM ${linksTable} mine JOIN ${linksTable} participant ON participant.call_id=mine.call_id JOIN users u ON u.id=participant.user_id WHERE mine.user_id=? AND participant.user_id<>? AND u.role<>? ORDER BY u.username COLLATE NOCASE`).all(userId,userId,'admin');return rows.reduce((map,row)=>{(map[row.call_id]??=[]).push({id:row.id,username:row.username,canRemoveCopy:row.linked_by===userId});return map},{})}
function changedLinkedCallIds(userId,previous,records,linksTable='call_links'){return db.prepare(`SELECT call_id FROM ${linksTable} WHERE user_id=?`).all(userId).map(row=>row.call_id).filter(callId=>{const before=locateCall(previous,callId),after=locateCall(records,callId);return JSON.stringify(before?{date:before.date,row:before.row}:null)!==JSON.stringify(after?{date:after.date,row:after.row}:null)})}
function syncLinkedCalls(userId,records,callIds,callsTable='calls',linksTable='call_links'){for(const callId of callIds){const current=locateCall(records,callId);const participants=db.prepare(`SELECT user_id FROM ${linksTable} WHERE call_id=? AND user_id<>?`).all(callId,userId);for(const participant of participants){const targetRecord=db.prepare(`SELECT content FROM ${callsTable} WHERE user_id=?`).get(participant.user_id);const target=parseRecords(targetRecord);const existing=locateCall(target,callId);if(current&&existing&&existing.date===current.date){const index=target[existing.date].findIndex(row=>row._id===callId);target[existing.date][index]={...current.row}}else{removeCall(target,callId);if(current){target[current.date]??=[];target[current.date].push({...current.row})}}saveRecords(participant.user_id,target,callsTable)}}}

// Correção pontual solicitada para os dois atendimentos históricos mostrados na prévia.
function correctHistoricalByronOpened() {
  const key='byrons_plantao_20261210_os_abertas_v1';
  db.exec('BEGIN IMMEDIATE');
  try {
    if(db.prepare('SELECT 1 FROM app_migrations WHERE name=?').get(key)){db.exec('COMMIT');return;}
    const user=db.prepare("SELECT id FROM users WHERE username=? AND role<>'admin'").get('byrons');
    const saved=user&&db.prepare('SELECT content FROM plantao_calls WHERE user_id=?').get(user.id);
    if(!saved){db.exec('COMMIT');return;}
    const records=parseRecords(saved),rows=records['2026-12-10'];
    if(!Array.isArray(rows)){db.exec('COMMIT');return;}
    const ids=new Set(['2026120383','2026120384']);
    const matching=rows.filter(row=>row&&ids.has(String(row.os||'').trim()));
    if(!matching.length){db.exec('COMMIT');return;}
    const changed=matching.filter(row=>row.opened==='NÃO');
    for(const row of changed)row.opened='SIM';
    if(changed.length){saveRecords(user.id,records,'plantao_calls');syncLinkedCalls(user.id,records,changed.map(row=>row._id).filter(Boolean),'plantao_calls','plantao_links');}
    db.prepare('INSERT INTO app_migrations(name,applied_at) VALUES(?,?)').run(key,new Date().toISOString());
    db.exec('COMMIT');
  } catch(error){db.exec('ROLLBACK');throw error;}
}
correctHistoricalByronOpened();

const server=http.createServer(async(req,res)=>{ const url=new URL(req.url,`http://${req.headers.host}`), plantao=/^\/api\/plantao\/(calls(?:\/order)?|call-links|date-filter)$/.test(url.pathname), route=plantao?url.pathname.replace('/api/plantao/','/api/'):url.pathname; const callsTable=plantao?'plantao_calls':'calls', linksTable=plantao?'plantao_links':'call_links', prefsTable=plantao?'plantao_preferences':'user_preferences';
  try {
    await adminReady;
    if (url.pathname.startsWith('/api/plantao/')) { const user=requireUser(req,res); if(!user)return; if(!user.plantaoAccess)return send(res,403,{error:'Você não tem permissão para acessar o plantão.'}); }
    if (route === '/api/plantao/preview' && req.method === 'GET') {
      const user = requireUser(req,res); if (!user) return;
      const weeks = db.prepare(`SELECT w.id, w.start_date AS startDate, w.end_date AS endDate,
          w.user_id AS userId, COALESCE(u.username, w.username) AS username,
          COALESCE(NULLIF(TRIM(u.first_name || ' ' || u.last_name),''),u.username,w.username) AS displayName,
          c.content
        FROM plantao_weeks w LEFT JOIN users u ON u.id=w.user_id
        LEFT JOIN plantao_calls c ON c.user_id=w.user_id ORDER BY w.start_date DESC, w.id`).all();
      const result = weeks.map(({content,...week}) => {
        const records = parseRecords({content});
        const entries = Object.entries(records).flatMap(([date, rows]) =>
          Array.isArray(rows) ? rows.filter(row => row && typeof row === 'object').map(row => ({
            date, service:String(row.service || ''), requester:String(row.requester || ''),
            department:String(row.department || ''), opened:String(row.opened || ''),
            start:String(row.start || ''), end:String(row.end || ''), os:String(row.os || ''), _continuationGapMinutes:row._continuationGapMinutes === 1 ? 1 : 0
          })) : []);
        return {...week, entries:mergePlantaoContinuations(entries).filter(entry => entry.date >= week.startDate && entry.date <= week.endDate)};
      });
      res.setHeader('Cache-Control','no-store');
      return send(res,200,{weeks:result});
    }
    if (route === '/api/plantao/weeks' && req.method === 'GET') {
      const user = requireUser(req, res); if (!user) return;
      const from = url.searchParams.get('from') || '';
      const to = url.searchParams.get('to') || '';
      if ((from && !validCalendarDate(from)) || (to && !validCalendarDate(to)) || (from && to && from > to)) {
        return send(res, 400, {error:'Informe um período válido.'});
      }
      const weeks = db.prepare(`SELECT w.id, w.start_date AS startDate, w.end_date AS endDate,
          w.user_id AS userId, COALESCE(u.username, w.username) AS username, COALESCE(NULLIF(TRIM(u.first_name || ' ' || u.last_name),''),u.username,w.username) AS displayName, w.created_at AS createdAt
        FROM plantao_weeks w LEFT JOIN users u ON u.id=w.user_id
        WHERE (?='' OR w.end_date>=?) AND (?='' OR w.start_date<=?)
        ORDER BY w.start_date, w.id`).all(from, from, to, to);
      res.setHeader('Cache-Control', 'no-store');
      return send(res, 200, {weeks});
    }
    if (route === '/api/plantao/weeks' && req.method === 'POST') {
      const user = requireUser(req, res); if (!user) return;
      if (user.role === 'admin') return send(res, 403, {error:'Use uma conta de técnico para reservar o plantão.'});
      const {startDate, endDate} = await readBody(req);
      if (!validCalendarDate(startDate) || !validCalendarDate(endDate) || startDate > endDate) {
        return send(res, 400, {error:'Informe datas válidas para o início e o fim do plantão.'});
      }
      const durationDays = (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000;
      db.exec('BEGIN IMMEDIATE');
      try {
        const overlap = db.prepare(`SELECT w.start_date, w.end_date, COALESCE(NULLIF(TRIM(u.first_name || ' ' || u.last_name),''), u.username, w.username) AS name FROM plantao_weeks w LEFT JOIN users u ON u.id=w.user_id WHERE w.start_date<=? AND w.end_date>=? ORDER BY w.start_date LIMIT 1`).get(endDate, startDate);
        if (overlap) {
          db.exec('ROLLBACK');
          const date = value => value.split('-').reverse().join('/');
          return send(res, 409, {error:`Este período coincide com o plantão de ${overlap.name}, de ${date(overlap.start_date)} a ${date(overlap.end_date)}. Escolha outras datas.`});
        }
        if (durationDays > 7) {
          db.exec('ROLLBACK');
          return send(res, 400, {error:'O período pode ter no máximo uma semana: até 7 dias entre a data inicial e a final.'});
        }
        const createdAt = new Date().toISOString();
        const inserted = db.prepare('INSERT INTO plantao_weeks(start_date,end_date,user_id,username,created_at) VALUES(?,?,?,?,?)')
          .run(startDate, endDate, user.id, user.username, createdAt);
        db.exec('COMMIT');
        return send(res, 201, {week:{id:Number(inserted.lastInsertRowid), startDate, endDate, userId:user.id, username:user.username, createdAt}});
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
    const weekRoute = route.match(/^\/api\/plantao\/weeks\/(\d+)$/);
    if (weekRoute && req.method === 'DELETE') {
      const user = requireUser(req, res); if (!user) return;
      const id = Number(weekRoute[1]);
      if (!Number.isSafeInteger(id) || id < 1) return send(res, 400, {error:'Plantão inválido.'});
      const week = db.prepare('SELECT user_id FROM plantao_weeks WHERE id=?').get(id);
      if (!week) return send(res, 404, {error:'Plantão não encontrado.'});
      if (user.role !== 'admin' && week.user_id !== user.id) return send(res, 403, {error:'Somente o responsável ou um administrador pode liberar este plantão.'});
      db.prepare('DELETE FROM plantao_weeks WHERE id=?').run(id);
      return send(res, 200, {ok:true});
    }
    if(route==='/api/date-filter'&&req.method==='GET'){const user=requireUser(req,res);if(!user)return;const row=db.prepare(`SELECT pinned_from,pinned_to FROM ${prefsTable} WHERE user_id=?`).get(user.id);return send(res,200,{pinned:row?{from:row.pinned_from,to:row.pinned_to}:null});}
    if(route==='/api/date-filter'&&req.method==='PUT'){const user=requireUser(req,res);if(!user)return;const {from,to}=await readBody(req);const valid=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;if(!valid(from)||!valid(to)||from>to)return send(res,400,{error:'Informe um período válido, com início antes do fim.'});db.prepare(`INSERT INTO ${prefsTable}(user_id,pinned_from,pinned_to) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET pinned_from=excluded.pinned_from,pinned_to=excluded.pinned_to`).run(user.id,from,to);return send(res,200,{pinned:{from,to}});}
    if(route==='/api/date-filter'&&req.method==='DELETE'){const user=requireUser(req,res);if(!user)return;db.prepare(`DELETE FROM ${prefsTable} WHERE user_id=?`).run(user.id);return send(res,200,{pinned:null});}
    if(route==='/api/os/check'&&req.method==='GET'){const user=requireUser(req,res);if(!user)return;const number=url.searchParams.get('number')||'',area=url.searchParams.get('area')||'';if(!/^\d{10}$/.test(number)||!['calls','plantao'].includes(area))return send(res,400,{error:'Informe uma OS com 10 dígitos.'});const otherTable=area==='plantao'?'calls':'plantao_calls';const saved=db.prepare(`SELECT content FROM ${otherTable} WHERE user_id=?`).get(user.id);const duplicate=Object.values(parseRecords(saved)).some(rows=>Array.isArray(rows)&&rows.some(row=>String(row?.os||'').trim()===number));res.setHeader('Cache-Control','no-store');return send(res,200,{duplicate});}
    if(route==='/api/session'&&req.method==='GET'){const user=userFrom(req); return send(res,200,{user:user||null,instanceId,helpSeen:user ? Boolean(hasSeenHelp.get(user.id)) : false});}
    if (route === '/api/help/seen' && req.method === 'PUT') {
      const user = requireUser(req, res);
      if (!user) return;
      markHelpSeen.run(user.id);
      return send(res, 200, {ok:true});
    }
    if(route==='/api/login'&&req.method==='POST'){const {username,password}=await readBody(req);const name=String(username||'').trim();if(name.length>200||typeof password!=='string'||password.length>1024)return send(res,400,{error:'Usuário ou senha inválidos.'});if(tooManyAttempts(name.toLowerCase()))return send(res,429,{error:'Muitas tentativas. Aguarde 15 minutos e tente novamente.'});const user=db.prepare('SELECT id,username,role,password_hash FROM users WHERE username=?').get(name);if(!user||!(await verifyPassword(password,user.password_hash))){failedAttempt(name.toLowerCase());return send(res,401,{error:'Usuário ou senha inválidos.'});}loginAttempts.delete(name.toLowerCase());if(/^[a-f0-9]{64}$/.test(user.password_hash)){const upgraded=await hash(password);const changed=db.prepare('UPDATE users SET password_hash=? WHERE id=? AND password_hash=?').run(upgraded,user.id,user.password_hash);if(!changed.changes)return send(res,401,{error:'A conta foi alterada. Tente entrar novamente.'});user.password_hash=upgraded;}const current=db.prepare('SELECT username,role,password_hash FROM users WHERE id=?').get(user.id);if(!current||current.password_hash!==user.password_hash||current.role!==user.role||current.username!==user.username)return send(res,401,{error:'A conta foi alterada. Tente entrar novamente.'});const token=crypto.randomBytes(32).toString('hex');sessions.set(token,{id:user.id,username:user.username,role:user.role,expiresAt:Date.now()+28800000});const secure=req.socket.encrypted||String(req.headers['x-forwarded-proto']||'').split(',')[0].trim()==='https';res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Set-Cookie':`session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800${secure?'; Secure':''}`});return res.end(JSON.stringify({user:{username:user.username,role:user.role}}));}
    if(route==='/api/logout'&&req.method==='POST'){const token=(req.headers.cookie||'').match(/session=([^;]+)/)?.[1];if(token)sessions.delete(token);res.writeHead(204,{'Set-Cookie':'session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'});return res.end();}
    if(route==='/api/admin/change-password'&&req.method==='POST'){
      const user=requireUser(req,res);if(!user)return;if(user.role!=='admin')return send(res,403,{error:'Acesso restrito ao administrador.'});if(user.username==='admin')return send(res,403,{error:'A conta principal não pode ter a senha alterada por esta tela.'});
      const key=`change-password:${user.id}`, {currentPassword,newPassword}=await readBody(req);
      if(tooManyAttempts(key))return send(res,429,{error:'Muitas tentativas. Aguarde 15 minutos e tente novamente.'});
      if(typeof currentPassword!=='string'||currentPassword.length>1024||typeof newPassword!=='string'||newPassword.length<5||newPassword.length>1024)return send(res,400,{error:'Informe a senha atual e uma nova senha com pelo menos 5 caracteres.'});
      const account=db.prepare('SELECT password_hash FROM users WHERE id=? AND role=?').get(user.id,'admin');
      if(!account||!(await verifyPassword(currentPassword,account.password_hash))){failedAttempt(key);return send(res,403,{error:'Senha atual incorreta.'});}
      const passwordHash=await hash(newPassword);const changed=db.prepare('UPDATE users SET password_hash=? WHERE id=? AND password_hash=?').run(passwordHash,user.id,account.password_hash);
      if(!changed.changes)return send(res,409,{error:'A senha foi alterada. Entre novamente e tente outra vez.'});
      loginAttempts.delete(key);revokeUserSessions(user.id);res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Set-Cookie':'session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'});return res.end(JSON.stringify({ok:true}));
    }
    if(route==='/api/calls'&&req.method==='GET'){const user=requireUser(req,res);if(!user)return;const record=db.prepare(`SELECT content,updated_at FROM ${callsTable} WHERE user_id=?`).get(user.id);return send(res,200,{records:parseRecords(record),updatedAt:record?.updated_at||null});}
    if(route==='/api/calls/order'&&req.method==='PUT'){const user=requireUser(req,res);if(!user)return;const {records={}}=await readBody(req);const saved=db.prepare(`SELECT content FROM ${callsTable} WHERE user_id=?`).get(user.id);const previous=parseRecords(saved);if(!sameCallsIgnoringOrder(previous,records))return send(res,409,{error:'Os chamados foram alterados enquanto você organizava. Atualize a página e tente novamente.'});const updatedAt=saveRecords(user.id,records,callsTable);return send(res,200,{ok:true,updatedAt,records});}
    if(route==='/api/calls'&&req.method==='PUT'){const user=requireUser(req,res);if(!user)return;const body=await readBody(req),records=body.records||{},explicitChanges=Array.isArray(body.changedCallIds)?new Set(body.changedCallIds.map(String)):null;const saved=db.prepare(`SELECT content FROM ${callsTable} WHERE user_id=?`).get(user.id);const previous=parseRecords(saved);const linkedIds=db.prepare(`SELECT call_id FROM ${linksTable} WHERE user_id=?`).all(user.id).map(row=>row.call_id);if(explicitChanges)for(const callId of linkedIds){if(explicitChanges.has(callId))continue;const preserved=locateCall(previous,callId),existing=locateCall(records,callId);if(preserved&&existing&&preserved.date===existing.date){records[existing.date][existing.index]={...preserved.row}}else{removeCall(records,callId);if(preserved){records[preserved.date]??=[];records[preserved.date].push({...preserved.row})}}}if (plantao) {
      const empty = row => row && typeof row === 'object' && !['service','requester','department','start','end','os'].some(field => String(row[field] || '').trim());
      const previousIds = new Set(Object.values(previous).flat().map(row => row?._id).filter(Boolean));
      const allowed = db.prepare('SELECT 1 FROM plantao_weeks WHERE user_id=? AND start_date<=? AND end_date>=? LIMIT 1');
      for (const [date, rows] of Object.entries(records)) {
        if (!Array.isArray(rows)) continue;
        const oldBlank = (Array.isArray(previous[date]) ? previous[date] : []).filter(row => empty(row) && !row._id).length;
        const newBlank = rows.filter(row => empty(row) && (!row._id || !previousIds.has(row._id))).length;
        if (newBlank > oldBlank && !allowed.get(user.id, date, date)) return send(res,403,{error:'Reserve um período na sua escala que inclua esta data antes de adicionar um atendimento.'});
      }
    }
    const incomingRows=Object.values(records).flat();const changedLockedRow=Object.values(previous).flat().filter(row=>row&&row._locked&&row._id).find(row=>{const candidate=incomingRows.find(item=>item&&item._id===row._id);if(!candidate)return true;const before={...row},after={...candidate};delete before._locked;delete after._locked;return JSON.stringify(before)!==JSON.stringify(after)});if(changedLockedRow)return send(res,423,{error:'Este chamado está bloqueado. Desbloqueie antes de alterar ou excluir.'});const changedLinks=changedLinkedCallIds(user.id,previous,records,linksTable).filter(callId=>!explicitChanges||explicitChanges.has(callId));const updatedAt=saveRecords(user.id,records,callsTable);syncLinkedCalls(user.id,records,changedLinks,callsTable,linksTable);return send(res,200,{ok:true,updatedAt,records});}
    if(route==='/api/call-links'&&req.method==='GET'){const user=requireUser(req,res);if(!user)return;if(user.role==='admin')return send(res,403,{error:'Administradores não possuem chamados.'});const users=db.prepare(`SELECT id,username FROM users WHERE id<>? AND role<>? ${plantao?'AND plantao_access=1':''} ORDER BY username COLLATE NOCASE`).all(user.id,'admin');return send(res,200,{users,links:linkMapFor(user.id,linksTable)});}
    if(route==='/api/call-links'&&req.method==='POST'){const user=requireUser(req,res);if(!user)return;if(user.role==='admin')return send(res,403,{error:'Administradores não possuem chamados.'});const {callId,targetUserId}=await readBody(req);const targetId=Number(targetUserId);if(!callId||!Number.isInteger(targetId)||targetId===user.id)return send(res,400,{error:'Escolha um usuário válido.'});const target=db.prepare(`SELECT id,username FROM users WHERE id=? AND role<>? ${plantao?'AND plantao_access=1':''}`).get(targetId,'admin');if(!target)return send(res,404,{error:'O usuário selecionado não está disponível.'});const sourceRecord=db.prepare(`SELECT content FROM ${callsTable} WHERE user_id=?`).get(user.id);const source=parseRecords(sourceRecord),found=locateCall(source,String(callId));if(!found)return send(res,404,{error:'Este chamado não foi encontrado.'});const existing=db.prepare(`SELECT 1 FROM ${linksTable} WHERE call_id=? LIMIT 1`).get(String(callId));const now=new Date().toISOString();if(!existing)db.prepare(`INSERT OR IGNORE INTO ${linksTable}(call_id,user_id,linked_by,created_at) VALUES(?,?,?,?)`).run(String(callId),user.id,user.id,now);db.prepare(`INSERT OR IGNORE INTO ${linksTable}(call_id,user_id,linked_by,created_at) VALUES(?,?,?,?)`).run(String(callId),targetId,user.id,now);const targetRecord=db.prepare(`SELECT content FROM ${callsTable} WHERE user_id=?`).get(targetId),targetRecords=parseRecords(targetRecord);removeCall(targetRecords,String(callId));targetRecords[found.date]??=[];targetRecords[found.date].push({...found.row});saveRecords(targetId,targetRecords,callsTable);return send(res,200,{ok:true,username:target.username,links:linkMapFor(user.id,linksTable)});}
    if(route==='/api/call-links'&&req.method==='DELETE'){const user=requireUser(req,res);if(!user)return;if(user.role==='admin')return send(res,403,{error:'Administradores não possuem chamados.'});const {callId,targetUserId}=await readBody(req);const targetId=Number(targetUserId),id=String(callId||'');if(!id||!Number.isInteger(targetId)||targetId===user.id)return send(res,400,{error:'Escolha uma vinculação válida.'});const mine=db.prepare(`SELECT linked_by FROM ${linksTable} WHERE call_id=? AND user_id=?`).get(id,user.id),target=db.prepare(`SELECT id,username FROM users WHERE id=? AND role<>?`).get(targetId,'admin'),linked=db.prepare(`SELECT linked_by FROM ${linksTable} WHERE call_id=? AND user_id=?`).get(id,targetId);if(!mine||!target||!linked)return send(res,404,{error:'Esta vinculação não está mais disponível.'});const removesRecipientCopy=linked.linked_by===user.id;const detachedUserId=removesRecipientCopy?targetId:user.id;db.prepare(`DELETE FROM ${linksTable} WHERE call_id=? AND user_id=?`).run(id,detachedUserId);if(removesRecipientCopy){const targetRecord=db.prepare(`SELECT content FROM ${callsTable} WHERE user_id=?`).get(targetId),targetRecords=parseRecords(targetRecord);removeCall(targetRecords,id);saveRecords(targetId,targetRecords,callsTable)}const remaining=db.prepare(`SELECT COUNT(*) AS total FROM ${linksTable} WHERE call_id=?`).get(id).total;if(remaining<2)db.prepare(`DELETE FROM ${linksTable} WHERE call_id=?`).run(id);return send(res,200,{ok:true,username:target.username,removedCopy:removesRecipientCopy,detachedSelf:!removesRecipientCopy,links:linkMapFor(user.id,linksTable)});}
    if(route==='/api/notes'&&req.method==='GET'){const user=requireUser(req,res);if(!user)return;const record=db.prepare('SELECT content FROM notes WHERE user_id=?').get(user.id);let notes=[];try{notes=record?JSON.parse(record.content):[]}catch{notes=[]}return send(res,200,{notes:Array.isArray(notes)?notes:[]});}
    if(route==='/api/notes'&&req.method==='PUT'){const user=requireUser(req,res);if(!user)return;const {notes=[]}=await readBody(req);if(!Array.isArray(notes)||notes.length>100)return send(res,400,{error:'As notas enviadas são inválidas.'});const content=JSON.stringify(notes);if(content.length>500000)return send(res,400,{error:'O bloco de notas está muito grande.'});db.prepare('INSERT INTO notes(user_id,content,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at').run(user.id,content,new Date().toISOString());return send(res,200,{ok:true});}
    if(route==='/api/admin/users'&&req.method==='GET'){const user=requireUser(req,res);if(!user)return;if(user.role!=='admin')return send(res,403,{error:'Acesso restrito ao administrador.'});return send(res,200,{users:db.prepare(`SELECT id,username,role,created_at,first_name AS firstName,last_name AS lastName,plantao_access AS plantaoAccess,COALESCE(NULLIF(TRIM(first_name || ' ' || last_name),''),username) AS displayName FROM users ORDER BY username`).all()});}
    if(route==='/api/admin/report'&&req.method==='GET'){
      const user=requireUser(req,res);if(!user)return;
      if(user.role!=='admin')return send(res,403,{error:'Acesso restrito ao administrador.'});
      const from=url.searchParams.get('from')||'',to=url.searchParams.get('to')||'',userId=url.searchParams.get('user')||'',type=url.searchParams.get('type')||'calls';
      const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
      if((from&&!validDate(from))||(to&&!validDate(to))||(from&&to&&from>to)||(userId&&!/^[1-9]\d*$/.test(userId))||!['calls','plantao'].includes(type))return send(res,400,{error:'Filtros inválidos.'});
      const users=db.prepare("SELECT id,username,COALESCE(NULLIF(TRIM(first_name || ' ' || last_name),''),username) AS displayName FROM users ORDER BY username COLLATE NOCASE").all();
      const reportTable=type==='plantao'?'plantao_calls':'calls';
      const records=db.prepare(`SELECT users.id,users.username,COALESCE(NULLIF(TRIM(users.first_name || ' ' || users.last_name),''),users.username) AS displayName,records.content FROM users LEFT JOIN ${reportTable} records ON records.user_id=users.id ORDER BY users.username COLLATE NOCASE`).all();
      const entries=[];
      const inPeriod = date => (!from || date >= from) && (!to || date <= to);
      for (const record of records) {
        if (userId && String(record.id) !== userId) continue;
        const personalEntries = [];
        for (const [date, rows] of Object.entries(parseRecords(record))) {
          if (!validDate(date) || !Array.isArray(rows) || (type === 'calls' && !inPeriod(date))) continue;
          for (const row of rows) {
            if (!row || typeof row !== 'object') continue;
            personalEntries.push({
              userId: record.id, username: record.username, displayName: record.displayName, date,
              service: String(row.service || ''), requester: String(row.requester || ''),
              department: String(row.department || ''), opened: String(row.opened || ''),
              start: String(row.start || ''), end: String(row.end || ''), os: String(row.os || ''), _continuationGapMinutes: row._continuationGapMinutes === 1 ? 1 : 0
            });
          }
        }
        const reportEntries = type === 'plantao' ? mergePlantaoContinuations(personalEntries) : personalEntries;
        for (const entry of reportEntries) if (inPeriod(entry.date)) entries.push(entry);
      }
      entries.sort((a,b)=>b.date.localeCompare(a.date)||a.username.localeCompare(b.username,'pt-BR')||a.start.localeCompare(b.start));
      res.setHeader('Cache-Control','no-store');return send(res,200,{users,entries});
    }
    if(route==='/api/admin/users'&&req.method==='POST'){const user=requireUser(req,res);if(!user)return;if(user.role!=='admin')return send(res,403,{error:'Acesso restrito ao administrador.'});const {username,password,role='user',firstName='',lastName='',plantaoAccess=true}=await readBody(req);if(typeof plantaoAccess!=='boolean')return send(res,400,{error:'Permissão de plantão inválida.'});if(typeof firstName!=='string'||typeof lastName!=='string'||firstName.length>100||lastName.length>150)return send(res,400,{error:'Informe nome e sobrenome válidos.'});if(typeof username!=='string'||!username||/\s/u.test(username))return send(res,400,{error:'O usuário deve ser preenchido sem espaços.'});if(!username||typeof password!=='string'||password.length<5||password.length>1024)return send(res,400,{error:'Informe o usuário e uma senha com pelo menos 5 caracteres.'});try{db.prepare('INSERT INTO users(username,password_hash,role,created_at,first_name,last_name,plantao_access) VALUES(?,?,?,?,?,?,?)').run(String(username).trim(),await hash(String(password)),role==='admin'?'admin':'user',new Date().toISOString(),firstName.trim(),lastName.trim(),plantaoAccess?1:0);return send(res,201,{ok:true});}catch{return send(res,409,{error:'Este usuário já existe.'})}}
    const userRoute=route.match(/^\/api\/admin\/users\/(\d+)$/);if(userRoute&&(req.method==='PUT'||req.method==='DELETE')){const user=requireUser(req,res);if(!user)return;if(user.role!=='admin')return send(res,403,{error:'Acesso restrito ao administrador.'});const id=Number(userRoute[1]);if(db.prepare('SELECT username FROM users WHERE id=?').get(id)?.username==='admin')return send(res,403,{error:'A conta principal não pode ser alterada ou excluída por esta tela.'});if(id===user.id)return send(res,400,{error:'Não é permitido alterar ou excluir sua própria conta nesta tela.'});if(req.method==='DELETE'){db.prepare('DELETE FROM plantao_links WHERE user_id=?').run(id);db.prepare('DELETE FROM plantao_calls WHERE user_id=?').run(id);db.prepare('DELETE FROM plantao_preferences WHERE user_id=?').run(id);db.prepare('DELETE FROM call_links WHERE user_id=?').run(id);db.prepare('DELETE FROM calls WHERE user_id=?').run(id);db.prepare('DELETE FROM notes WHERE user_id=?').run(id);db.prepare('DELETE FROM help_seen WHERE user_id=?').run(id);db.prepare('DELETE FROM users WHERE id=?').run(id);revokeUserSessions(id);return send(res,200,{ok:true});}const {username,password,role,firstName,lastName,plantaoAccess}=await readBody(req);if(plantaoAccess!==undefined&&typeof plantaoAccess!=='boolean')return send(res,400,{error:'Permissão de plantão inválida.'});if((firstName!==undefined&&(typeof firstName!=='string'||firstName.length>100))||(lastName!==undefined&&(typeof lastName!=='string'||lastName.length>150)))return send(res,400,{error:'Informe nome e sobrenome válidos.'});if(!username)return send(res,400,{error:'Informe o usuário.'});if(password && (typeof password!=='string'||password.length<5||password.length>1024))return send(res,400,{error:'Use uma senha com pelo menos 5 caracteres.'});try{if(password)db.prepare('UPDATE users SET username=?,password_hash=?,role=?,first_name=COALESCE(?,first_name),last_name=COALESCE(?,last_name) WHERE id=?').run(String(username).trim(),await hash(String(password)),role==='admin'?'admin':'user',firstName?.trim()??null,lastName?.trim()??null,id);else db.prepare('UPDATE users SET username=?,role=?,first_name=COALESCE(?,first_name),last_name=COALESCE(?,last_name) WHERE id=?').run(String(username).trim(),role==='admin'?'admin':'user',firstName?.trim()??null,lastName?.trim()??null,id);if(plantaoAccess!==undefined)db.prepare('UPDATE users SET plantao_access=? WHERE id=?').run(plantaoAccess?1:0,id);revokeUserSessions(id);return send(res,200,{ok:true});}catch{return send(res,409,{error:'Este usuário já existe.'})}}
    if(route==='/admin'||route==='/admin/')return staticFile(res,'admin.html');
    if(route==='/relatorio'||route==='/relatorio/')return staticFile(res,'report.html');
    if(route==='/loginadm'||route==='/loginadm/')return staticFile(res,'loginadm.html');
    if(route==='/plantao/'){res.writeHead(302,{Location:'/plantao'});return res.end();}
    if(route==='/plantao'){const user=userFrom(req);if(user&&!user.plantaoAccess){res.writeHead(302,{Location:'/'});return res.end();}return staticFile(res,'index.html');}
    if(route==='/'||route==='/index.html')return staticFile(res,'index.html');
    return staticFile(res,route.slice(1));
  } catch(error) { console.error(error); return send(res,500,{error:'Erro interno do servidor.'}); }
});
server.listen(port,()=>console.log(`Controle de chamados disponível em http://localhost:${port}`));
