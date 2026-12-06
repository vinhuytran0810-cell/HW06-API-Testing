#!/usr/bin/env node
/**
 * Fixture API03 chỉ hoạt động trên .runtime/eshop-sut.
 * Lệnh: node scripts/prepare-api03-fixtures.mjs <setup|reset|cleanup>
 * JWT/environment được lưu tạm ngoài repository với quyền riêng tư.
 */
import crypto from "node:crypto";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import fs from "node:fs/promises";
import net from "node:net";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, "..");
const RUNTIME = path.join(ROOT, ".runtime");
const DISPOSABLE = path.join(RUNTIME, "eshop-sut");
const SOURCE = path.join(ROOT, "eshop-sut");
const SOURCE_SERVER = path.join(SOURCE, "backend", "server.js");
const SOURCE_DB_MODULE = path.join(SOURCE, "backend", "database.js");
const SOURCE_DB = path.join(SOURCE, "backend", "database.sqlite");
const SERVER = path.join(DISPOSABLE, "server.js");
const DB_MODULE = path.join(DISPOSABLE, "database.js");
const DB_FILE = path.join(DISPOSABLE, "database.sqlite");
const PORT = 3000;
const BASE_URL = "http://127.0.0.1:" + PORT;
const STUDENT_ID = "23120274";
const KEY = crypto.createHash("sha256").update(ROOT).digest("hex").slice(0, 12);
const STATE_FILE = path.join(os.tmpdir(), "hw06-api03-" + KEY + ".state.json");
const ENV_FILE = path.join(os.tmpdir(), "hw06-api03-" + KEY + ".postman_environment.json");
const fail = (message) => { throw new Error(message); };
let ACTIVE_BACKEND = null;
const samePath = (a, b) => path.relative(a, b) === "";
const inside = (parent, candidate) => {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative));
};
const hash = (data) => crypto.createHash("sha256").update(data).digest("hex");

async function verifyFiles() {
  if (path.resolve(DISPOSABLE) !== path.resolve(ROOT, ".runtime", "eshop-sut") ||
      !inside(path.resolve(RUNTIME), path.resolve(DISPOSABLE))) fail("Backend không trỏ đúng .runtime/eshop-sut.");
  for (const file of [SOURCE_SERVER, SOURCE_DB_MODULE, SOURCE_DB, SERVER, DB_MODULE, DB_FILE, path.join(DISPOSABLE, "package.json")]) await fs.access(file);
  const p = await Promise.all([
    fs.realpath(ROOT), fs.realpath(RUNTIME), fs.realpath(DISPOSABLE), fs.realpath(SOURCE),
    fs.realpath(SOURCE_SERVER), fs.realpath(SOURCE_DB_MODULE), fs.realpath(SOURCE_DB),
    fs.realpath(SERVER), fs.realpath(DB_MODULE), fs.realpath(DB_FILE),
    fs.stat(SOURCE_DB, { bigint: true }), fs.stat(DB_FILE, { bigint: true }),
  ]);
  const [rootRealPath,runtimeRealPath,disposableRealPath,sourceRealPath,sourceServerRealPath,sourceDbModuleRealPath,sourceDbRealPath,serverRealPath,dbModuleRealPath,dbRealPath,sourceStat,dbStat] = p;
  if (!samePath(runtimeRealPath,path.join(rootRealPath,".runtime")) ||
      !samePath(disposableRealPath,path.join(runtimeRealPath,"eshop-sut")) ||
      !inside(runtimeRealPath,disposableRealPath) || samePath(disposableRealPath,sourceRealPath)) fail("realpath của backend không an toàn.");
  if (!samePath(serverRealPath,path.join(disposableRealPath,"server.js")) || samePath(serverRealPath,sourceServerRealPath)) fail("server.js disposable đi qua symlink/junction.");
  if (!samePath(dbModuleRealPath,path.join(disposableRealPath,"database.js")) || samePath(dbModuleRealPath,sourceDbModuleRealPath)) fail("database.js disposable đi qua symlink/junction.");
  if (!samePath(dbRealPath,path.join(disposableRealPath,"database.sqlite")) || samePath(dbRealPath,sourceDbRealPath) ||
      (sourceStat.dev===dbStat.dev && sourceStat.ino===dbStat.ino)) fail("Database disposable trỏ tới database gốc hoặc cùng file identity.");
  const [srcServer,disServer,srcDbModule,disDbModule,srcDb] = await Promise.all([
    fs.readFile(SOURCE_SERVER),fs.readFile(SERVER),fs.readFile(SOURCE_DB_MODULE),fs.readFile(DB_MODULE),fs.readFile(SOURCE_DB),
  ]);
  const sourceServerHash=hash(srcServer), sourceDbModuleHash=hash(srcDbModule), sourceDbHash=hash(srcDb);
  if(sourceServerHash!==hash(disServer)||sourceDbModuleHash!==hash(disDbModule))fail("Backend/database module disposable không khớp source SUT.");
  const serverText=disServer.toString("utf8"), dbModuleText=disDbModule.toString("utf8");
  if(!/\bconst\s+PORT\s*=\s*3000\s*;/.test(serverText))fail("Backend disposable không khai báo port 3000.");
  const secretMatch=serverText.match(/\bconst\s+SECRET_KEY\s*=\s*(['"])(.*?)\1\s*;/);
  if(!secretMatch?.[2])fail("Không đọc được signing key của backend disposable.");
  const req=createRequire(path.join(DISPOSABLE,"package.json"));
  const pkg=JSON.parse(await fs.readFile(path.join(DISPOSABLE,"package.json"),"utf8"));
  for(const dependency of ["sqlite3","jsonwebtoken"]){if(!pkg.dependencies?.[dependency])fail("Disposable thiếu dependency "+dependency+".");req.resolve(dependency);}
  return {rootRealPath,runtimeRealPath,disposableRealPath,sourceRealPath,sourceServerRealPath,sourceDbModuleRealPath,sourceDbRealPath,serverRealPath,dbModuleRealPath,dbRealPath,databaseIdentity:String(dbStat.dev)+":"+String(dbStat.ino),sourceDbIdentity:String(sourceStat.dev)+":"+String(sourceStat.ino),sourceServerHash,sourceDbModuleHash,sourceDbHash,serverText,dbModuleText,signingKey:secretMatch[2]};
}

async function assertSourceUnchanged(state) {
  const [s,d,db,r,st]=await Promise.all([fs.readFile(SOURCE_SERVER),fs.readFile(SOURCE_DB_MODULE),fs.readFile(SOURCE_DB),fs.realpath(SOURCE_DB),fs.stat(SOURCE_DB,{bigint:true})]);
  if(hash(s)!==state.sourceServerHash||hash(d)!==state.sourceDbModuleHash||hash(db)!==state.sourceDbHash||
     !samePath(r,state.sourceDbRealPath)||String(st.dev)+":"+String(st.ino)!==state.sourceDbIdentity) fail("Source SUT/database gốc thay đổi; dừng thao tác.");
}
async function verifyStateFiles(state) {
  const now=await verifyFiles();
  for(const key of ["rootRealPath","runtimeRealPath","disposableRealPath","sourceRealPath","sourceServerRealPath","sourceDbModuleRealPath","sourceDbRealPath","serverRealPath","dbModuleRealPath","dbRealPath","databaseIdentity","sourceDbIdentity","sourceServerHash","sourceDbModuleHash","sourceDbHash"])
    if(state[key]!==now[key])fail("Đường dẫn/hash đổi kể từ setup; state cũ không được dùng.");
  await assertSourceUnchanged(state);
  return now;
}

function listenPids() {
  if(process.platform==="win32") {
    const text=execFileSync("netstat.exe",["-ano","-p","tcp"],{encoding:"utf8",windowsHide:true}), pids=new Set();
    for(const line of text.split(/\r?\n/)){const f=line.trim().split(/\s+/);if(f.length>=5&&f[0].toUpperCase()==="TCP"&&f[3].toUpperCase()==="LISTENING"&&new RegExp(":"+PORT+"$").test(f[1])){const n=Number(f[4]);if(Number.isInteger(n)&&n>0)pids.add(n);}}
    return [...pids];
  }
  try { const text=execFileSync("lsof",["-nP","-t","-iTCP:"+PORT,"-sTCP:LISTEN"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]});return [...new Set(text.split(/\r?\n/).map(Number).filter(n=>Number.isInteger(n)&&n>0))]; }
  catch(error){if(error.status===1)return[];if(error.code!=="ENOENT")fail("Không xác định được process sở hữu port 3000.");}
  try {const text=execFileSync("ss",["-ltnp"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]}),pids=new Set();for(const line of text.split(/\r?\n/))if(/\bLISTEN\b/.test(line)&&/:3000\b/.test(line))for(const m of line.matchAll(/\bpid=(\d+)/g))pids.add(Number(m[1]));return[...pids];}
  catch{fail("Không xác định được process sở hữu port 3000.");}
}
function processInfo(pid) {
  try {
    if(process.platform==="win32"){
      const cmd="$ErrorActionPreference='Stop'; try {$p=Get-Process -Id "+Number(pid)+" -ErrorAction Stop; $line=$null; try {$w=Get-CimInstance Win32_Process -Filter 'ProcessId = "+Number(pid)+"' -ErrorAction Stop; $line=$w.CommandLine} catch {}; [PSCustomObject]@{commandLine=$line;path=$p.Path;processName=$p.ProcessName;startedAt=$p.StartTime.ToUniversalTime().ToString('o')}|ConvertTo-Json -Compress} catch {}";
      const text=execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command",cmd],{encoding:"utf8",windowsHide:true}).trim();
      return text?JSON.parse(text):null;
    }
    const args=execFileSync("ps",["-p",String(pid),"-o","args="],{encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();
    if(!args)return null;
    if(process.platform==="linux")return fs.readFile("/proc/"+pid+"/stat","utf8").then(text=>({commandLine:args,startedAt:text.slice(text.lastIndexOf(")")+2).trim().split(/\s+/)[19]||""}));
    return{commandLine:args,startedAt:execFileSync("ps",["-p",String(pid),"-o","lstart="],{encoding:"utf8"}).trim()};
  }catch{return null;}
}
async function isDisposable(pid,startedAt,startedByScript=false) {
  const info=await processInfo(pid);
  if(!info||typeof info.startedAt!=="string"||(startedAt&&info.startedAt!==startedAt))return false;
  if(process.platform==="win32"&&startedByScript)
    return typeof info.path==="string"&&path.resolve(info.path).toLowerCase()===path.resolve(process.execPath).toLowerCase();
  return typeof info.commandLine==="string"&&info.commandLine.toLowerCase().includes(path.resolve(SERVER).toLowerCase());
}
async function freePort() {
  return new Promise((resolve,reject)=>{const s=net.createServer();s.once("error",e=>e.code==="EADDRINUSE"?resolve(false):reject(e));s.listen(PORT,"127.0.0.1",()=>s.close(e=>e?reject(e):resolve(true)));});
}
async function ensureBackend() {
  const pids=listenPids();
  if(pids.length){if(pids.length!==1||!(await isDisposable(pids[0])))fail("Port 3000 thuộc process không xác minh được là disposable; không gửi request.");const i=await processInfo(pids[0]);return{pid:pids[0],startedAt:i.startedAt,startedByScript:false};}
  if(!(await freePort()))fail("Port 3000 bận nhưng không xác định được chủ sở hữu.");
  const child=spawn(process.execPath,[SERVER],{cwd:DISPOSABLE,stdio:"ignore",windowsHide:true,detached:true});child.unref();let startedAt="";
  for(let i=0;i<40;i++){await delay(250);const p=listenPids();const info=await processInfo(child.pid);if(info?.path&&path.resolve(info.path).toLowerCase()===path.resolve(process.execPath).toLowerCase())startedAt=info.startedAt;if(p.includes(child.pid)){if(!(await isDisposable(child.pid,startedAt,true))){await stopOwned({pid:child.pid,startedAt,startedByScript:true});fail("PID mở port 3000 không khớp backend do script khởi chạy.");}return{pid:child.pid,startedAt:info.startedAt,startedByScript:true};}if(child.exitCode!==null)fail("Backend disposable thoát trước khi listen.");}
  await stopOwned({pid:child.pid,startedAt,startedByScript:true});fail("Backend disposable không mở port trong thời gian chờ.");
}
async function assertBackend(state) {
  const p=listenPids();if(p.length!==1||p[0]!==state.backend.pid||!(await isDisposable(state.backend.pid,state.backend.startedAt,state.backend.startedByScript===true)))fail("Backend đã dừng/khởi động lại hoặc port 3000 đổi chủ; từ chối reset.");
}
async function stopOwned(backend) {
  if(!backend?.startedByScript||!backend.startedAt||!(await isDisposable(backend.pid,backend.startedAt,true)))return false;
  process.kill(backend.pid);return true;
}

async function requestJson(endpoint,options={}) {
  if(ACTIVE_BACKEND)await assertBackend({backend:ACTIVE_BACKEND});
  const headers={"X-Student-Id":STUDENT_ID};if(options.token!==undefined)headers.Authorization="Bearer "+options.token;if(options.body!==undefined)headers["Content-Type"]="application/json";
  const response=await fetch(BASE_URL+endpoint,{method:options.method||(options.body===undefined?"GET":"POST"),headers,body:options.body===undefined?undefined:JSON.stringify(options.body),signal:AbortSignal.timeout(10000)});
  const raw=await response.text();let json=null;try{json=raw?JSON.parse(raw):null;}catch{}
  if(!response.ok||json===null)fail("Request hỗ trợ thất bại ("+response.status+"); nội dung response đã ẩn.");
  return json;
}

function seedIdentities(text) {
  const rows=[];
  const re=/insertUser\.run\(\s*(['"])(.*?)\1\s*,\s*(['"])(.*?)\3\s*,\s*(['"])(.*?)\5\s*,\s*(['"])(.*?)\7\s*\)/g;
  for(const m of text.matchAll(re))rows.push({name:m[2],email:m[4],role:m[8]});
  const admin=rows.find(x=>x.name==="Admin User"&&x.role==="admin"),user=rows.find(x=>x.name==="Test User"&&x.role==="user");
  if(!admin||!user||admin.email===user.email)fail("Không xác minh được seed Admin/User từ database module.");
  return{admin,user};
}
async function openDb(verified) {
  const real=await fs.realpath(DB_FILE),stat=await fs.stat(DB_FILE,{bigint:true});
  if(!samePath(real,verified.dbRealPath)||String(stat.dev)+":"+String(stat.ino)!==verified.databaseIdentity||samePath(real,verified.sourceDbRealPath))fail("Database không còn đúng file disposable đã xác minh.");
  const sqlite3=createRequire(path.join(DISPOSABLE,"package.json"))("sqlite3").verbose();
  return new Promise((resolve,reject)=>{const db=new sqlite3.Database(DB_FILE,e=>e?reject(e):resolve(db));});
}
function dbRun(db,sql,params=[]){return new Promise((resolve,reject)=>db.run(sql,params,function(e){e?reject(e):resolve({changes:this.changes,lastID:this.lastID});}));}
function dbGet(db,sql,params=[]){return new Promise((resolve,reject)=>db.get(sql,params,(e,r)=>e?reject(e):resolve(r)));}
function dbAll(db,sql,params=[]){return new Promise((resolve,reject)=>db.all(sql,params,(e,r)=>e?reject(e):resolve(r)));}
function dbClose(db){return new Promise((resolve,reject)=>db.close(e=>e?reject(e):resolve()));}
const PRODUCT_COLS=["id","name","price","description","imageUrl","category_id"];
const CATEGORY_COLS=["id","name"];
async function snapshotDb(db){return{products:await dbAll(db,"SELECT id,name,price,description,imageUrl,category_id FROM products ORDER BY id"),categories:await dbAll(db,"SELECT id,name FROM categories ORDER BY id")};}
function normalized(s){return{products:s.products.map(x=>({id:x.id,name:x.name??null,price:x.price??null,description:x.description??null,imageUrl:x.imageUrl??null,category_id:x.category_id??null})).sort((a,b)=>a.id-b.id),categories:s.categories.map(x=>({id:x.id,name:x.name??null})).sort((a,b)=>a.id-b.id)};}
function sameSnapshot(a,b){return JSON.stringify(normalized(a))===JSON.stringify(normalized(b));}
async function restoreTable(db,table,columns,targetRows) {
  if(!["products","categories"].includes(table))fail("Từ chối restore bảng ngoài phạm vi.");
  const ids=new Set(targetRows.map(x=>x.id)),rows=await dbAll(db,"SELECT "+columns.join(",")+" FROM "+table+" ORDER BY id");let removed=0;
  for(const row of rows)if(!ids.has(row.id)){removed+=(await dbRun(db,"DELETE FROM "+table+" WHERE id = ?",[row.id])).changes;}
  const fields=columns.filter(x=>x!=="id");
  for(const row of targetRows){
    const exists=await dbGet(db,"SELECT id FROM "+table+" WHERE id = ?",[row.id]);
    if(exists)await dbRun(db,"UPDATE "+table+" SET "+fields.map(x=>x+" = ?").join(",")+" WHERE id = ?",[...fields.map(x=>row[x]??null),row.id]);
    else await dbRun(db,"INSERT INTO "+table+" ("+columns.join(",")+") VALUES ("+columns.map(()=>"?").join(",")+")",columns.map(x=>row[x]??null));
  }
  return removed;
}
async function restoreSnapshot(db,target) {
  await dbRun(db,"BEGIN IMMEDIATE");
  try {
    const removedProducts=await restoreTable(db,"products",PRODUCT_COLS,target.products);
    const removedCategories=await restoreTable(db,"categories",CATEGORY_COLS,target.categories);
    await dbRun(db,"COMMIT");
    const actual=await snapshotDb(db);if(!sameSnapshot(actual,target))fail("Database không khớp snapshot sau khôi phục.");
    return{removedProducts,removedCategories,actual};
  }catch(e){await dbRun(db,"ROLLBACK").catch(()=>undefined);throw e;}
}
async function apiSnapshot() {
  const products=await requestJson("/api/products"),categories=await requestJson("/api/categories");
  if(!Array.isArray(products)||!Array.isArray(categories))fail("Readback products/categories không phải danh sách JSON.");
  return{products,categories};
}
async function verifyApiSnapshot(expected) {
  const actual=await apiSnapshot();
  if(!sameSnapshot(actual,expected))fail("Readback API không khớp snapshot products/categories.");
}

function flipSignature(token){const p=token.split(".");if(p.length!==3||!p[2])fail("JWT control không có signature.");p[2]=(p[2][0]==="A"?"B":"A")+p[2].slice(1);return p.join(".");}
function createTokens(admin,user,secret) {
  const jwt=createRequire(path.join(DISPOSABLE,"package.json"))("jsonwebtoken"),now=Math.floor(Date.now()/1000);
  const token_Admin=jwt.sign({id:admin.id,role:"admin"},secret);
  const token_U1=jwt.sign({id:user.id,role:"user"},secret);
  const expired_token_Admin=jwt.sign({id:admin.id,role:"admin",iat:now-3600,exp:now-60},secret);
  const role_missing_token_Admin=jwt.sign({id:admin.id},secret);
  const role_uppercase_token_Admin=jwt.sign({id:admin.id,role:"Admin"},secret);
  const invalid_signature_token_Admin=flipSignature(token_Admin);
  const valid=jwt.verify(token_Admin,secret),userPayload=jwt.verify(token_U1,secret);
  const expired=jwt.verify(expired_token_Admin,secret,{ignoreExpiration:true});
  const missing=jwt.verify(role_missing_token_Admin,secret),upper=jwt.verify(role_uppercase_token_Admin,secret);
  if(valid.id!==admin.id||valid.role!=="admin"||userPayload.id!==user.id||userPayload.role!=="user"||
     expired.exp>=now||missing.id!==admin.id||Object.hasOwn(missing,"role")||upper.role!=="Admin")fail("JWT fixture không đúng identity/role/thời hạn.");
  let rejected=false;try{jwt.verify(invalid_signature_token_Admin,secret);}catch{rejected=true;}
  if(!rejected)fail("JWT sai chữ ký được chấp nhận bởi verify cục bộ.");
  return{token_Admin,token_U1,expired_token_Admin,invalid_signature_token_Admin,role_missing_token_Admin,role_uppercase_token_Admin};
}
function envValue(key,value){return{key,value:typeof value==="string"?value:JSON.stringify(value),type:"default",enabled:true};}
function makeEnvironment(s) {
  const entries=[
    ["baseUrl",BASE_URL],["studentId",STUDENT_ID],["runMarker",s.runMarker],
    ["token_Admin",s.tokens.token_Admin],["token_U1",s.tokens.token_U1],
    ["expired_token_Admin",s.tokens.expired_token_Admin],["invalid_signature_token_Admin",s.tokens.invalid_signature_token_Admin],
    ["role_missing_token_Admin",s.tokens.role_missing_token_Admin],["role_uppercase_token_Admin",s.tokens.role_uppercase_token_Admin],
    ["admin_id",String(s.admin.id)],["admin_email",s.admin.email],["user_id_U1",String(s.U1.id)],["email_U1",s.U1.email],
    ["category_C1_id",String(s.C1.id)],["category_C1_name",s.C1.name],["category_C2_id",String(s.C2.id)],["category_C2_name",s.C2.name],
    ["category_absent_id",String(s.C_ABSENT)],["category_TC039_id",String(s.C39.id)],["category_TC039_name",s.C39.name],
    ["product_P0_id",String(s.P0.id)],["product_P0_snapshot",s.P0],
    ["products_snapshot",s.testSnapshot.products],["categories_snapshot",s.testSnapshot.categories],
  ];
  return{id:crypto.randomUUID(),name:"HW06 API03 disposable fixtures",values:entries.map(x=>envValue(x[0],x[1])),_postman_variable_scope:"environment",_postman_exported_at:new Date().toISOString(),_postman_exported_using:"HW06 fixture script"};
}
async function savePrivate(file,value,exclusive=false) {
  await fs.writeFile(file,JSON.stringify(value,null,2)+"\n",{encoding:"utf8",mode:0o600,flag:exclusive?"wx":"w"});
  if(process.platform!=="win32")await fs.chmod(file,0o600);
}
async function readState() {
  let s;try{s=JSON.parse(await fs.readFile(STATE_FILE,"utf8"));}catch{fail("Không đọc được state API03; setup trước hoặc kiểm tra file state.");}
  if(s.version!==1||s.root!==ROOT||s.disposable!==DISPOSABLE||s.database!==DB_FILE)fail("State không khớp workspace/disposable.");
  return s;
}
async function verifyEnvironment(s) {
  let e;try{e=JSON.parse(await fs.readFile(ENV_FILE,"utf8"));}catch{fail("Không đọc được Newman environment tạm.");}
  const v=new Map((e.values||[]).filter(x=>x.enabled!==false).map(x=>[x.key,x.value]));
  const expected=[["baseUrl",BASE_URL],["studentId",STUDENT_ID],["runMarker",s.runMarker],
    ["token_Admin",s.tokens.token_Admin],["token_U1",s.tokens.token_U1],["expired_token_Admin",s.tokens.expired_token_Admin],
    ["invalid_signature_token_Admin",s.tokens.invalid_signature_token_Admin],["role_missing_token_Admin",s.tokens.role_missing_token_Admin],
    ["role_uppercase_token_Admin",s.tokens.role_uppercase_token_Admin],["category_C1_id",String(s.C1.id)],
    ["category_C2_id",String(s.C2.id)],["category_absent_id",String(s.C_ABSENT)],["category_TC039_id",String(s.C39.id)],
    ["admin_id",String(s.admin.id)],["admin_email",s.admin.email],["user_id_U1",String(s.U1.id)],["email_U1",s.U1.email],
    ["category_TC039_name",s.C39.name],["product_P0_id",String(s.P0.id)],
    ["product_P0_snapshot",JSON.stringify(s.P0)],["products_snapshot",JSON.stringify(s.testSnapshot.products)],
    ["categories_snapshot",JSON.stringify(s.testSnapshot.categories)]];
  if(expected.some(([k,x])=>v.get(k)!==x))fail("Newman environment không khớp state; từ chối dùng dữ liệu cũ.");
}

function safeVerification(v) {
  return {
    rootRealPath:v.rootRealPath,runtimeRealPath:v.runtimeRealPath,disposableRealPath:v.disposableRealPath,sourceRealPath:v.sourceRealPath,
    sourceServerRealPath:v.sourceServerRealPath,sourceDbModuleRealPath:v.sourceDbModuleRealPath,sourceDbRealPath:v.sourceDbRealPath,
    serverRealPath:v.serverRealPath,dbModuleRealPath:v.dbModuleRealPath,dbRealPath:v.dbRealPath,
    databaseIdentity:v.databaseIdentity,sourceDbIdentity:v.sourceDbIdentity,
    sourceServerHash:v.sourceServerHash,sourceDbModuleHash:v.sourceDbModuleHash,sourceDbHash:v.sourceDbHash,
  };
}
async function setup() {
  if(await fs.stat(STATE_FILE).then(()=>true,()=>false)||await fs.stat(ENV_FILE).then(()=>true,()=>false))fail("State/environment API03 cũ còn tồn tại; cleanup trước khi setup lại.");
  const verified=await verifyFiles(),backend=await ensureBackend(),runMarker=crypto.randomBytes(8).toString("hex");
  ACTIVE_BACKEND=backend;await assertBackend({backend});
  let db=null,state=null;
  try {
    db=await openDb(verified);
    const seed=seedIdentities(verified.dbModuleText);
    const admin=await dbGet(db,"SELECT id,email,role,name FROM users WHERE email = ?",[seed.admin.email]);
    const U1=await dbGet(db,"SELECT id,email,role,name FROM users WHERE email = ?",[seed.user.email]);
    if(!admin||admin.role!=="admin"||admin.name!==seed.admin.name||!U1||U1.role!=="user"||U1.name!==seed.user.name||admin.id===U1.id)fail("Seed Admin/User không đúng ID, email, role trong disposable DB.");
    const tokens=createTokens(admin,U1,verified.signingKey);
    const adminApi=await requestJson("/api/users/me",{token:tokens.token_Admin});
    const userApi=await requestJson("/api/users/me",{token:tokens.token_U1});
    if(adminApi.id!==admin.id||adminApi.email!==admin.email||adminApi.role!=="admin"||
       userApi.id!==U1.id||userApi.email!==U1.email||userApi.role!=="user")fail("JWT Admin/U1 không được xác nhận qua GET /api/users/me.");
    const baseSnapshot=await snapshotDb(db),apiBase=await apiSnapshot();
    if(baseSnapshot.categories.length<2||!sameSnapshot(apiBase,baseSnapshot))fail("Category C1/C2 chưa đủ hoặc API snapshot không khớp database.");
    const safe=safeVerification(verified);
    state={version:1,root:ROOT,disposable:DISPOSABLE,database:DB_FILE,...safe,backend,runMarker,
      admin:{id:admin.id,email:admin.email,role:admin.role},U1:{id:U1.id,email:U1.email,role:U1.role},
      tokens,baseSnapshot,testSnapshot:null,C1:null,C2:null,C_ABSENT:null,C39:null,P0:null};
    await savePrivate(STATE_FILE,state,true);
    const cats=apiBase.categories.slice().sort((a,b)=>a.id-b.id);
    state.C1={id:cats[0].id,name:cats[0].name};state.C2={id:cats[1].id,name:cats[1].name};
    if(state.C1.id===state.C2.id)fail("C1 và C2 không độc lập.");
    const c39name="HW06-API03-C39-"+runMarker;
    if(baseSnapshot.categories.some(x=>x.name===c39name))fail("Tên category C39 bị trùng.");
    const created=await requestJson("/api/categories",{token:tokens.token_Admin,body:{name:c39name}});
    if(!Number.isInteger(created.id))fail("Không nhận được ID category fixture C39.");
    state.C39={id:created.id,name:c39name};await savePrivate(STATE_FILE,state);
    const c39=await dbGet(db,"SELECT id,name FROM categories WHERE id = ? AND name = ?",[created.id,c39name]);
    if(!c39)fail("Không xác minh được C39 trong disposable database.");
    const currentCats=await dbAll(db,"SELECT id FROM categories");
    const catIds=new Set(currentCats.map(x=>x.id));let absent=Math.max(0,...catIds)+1000000;
    while(catIds.has(absent))absent+=1;
    state.C_ABSENT=absent;
    const categoriesAfterSetup=await requestJson("/api/categories");
    if(await dbGet(db,"SELECT id FROM categories WHERE id = ?",[absent])||categoriesAfterSetup.some(x=>x.id===absent)||
       !categoriesAfterSetup.some(x=>x.id===state.C39.id&&x.name===state.C39.name))fail("C_ABSENT/C39 không được xác minh qua database và API.");
    const productName="HW06-API03-P0-"+runMarker;
    const productBody={name:productName,price:1,description:"API03 control fixture",imageUrl:"https://example.invalid/api03-control.png",category_id:state.C1.id};
    if(baseSnapshot.products.some(x=>x.name===productName))fail("Tên product P0 bị trùng.");
    await requestJson("/api/products",{token:tokens.token_Admin,body:productBody});
    const p0Rows=await dbAll(db,"SELECT id,name,price,description,imageUrl,category_id FROM products WHERE name = ?",[productName]);
    if(p0Rows.length!==1)fail("Không xác minh được duy nhất một product control P0.");
    state.P0=p0Rows[0];state.testSnapshot=await snapshotDb(db);
    if(!state.testSnapshot.products.some(x=>x.id===state.P0.id)||!state.testSnapshot.categories.some(x=>x.id===state.C39.id))fail("Snapshot test thiếu product P0 hoặc category C39.");
    await verifyApiSnapshot(state.testSnapshot);
    await verifyStateFiles(state);await assertBackend(state);
    await savePrivate(STATE_FILE,state);
    await savePrivate(ENV_FILE,makeEnvironment(state),true);
    if(process.env.GITHUB_OUTPUT)await fs.appendFile(process.env.GITHUB_OUTPUT,"newman_environment="+ENV_FILE+os.EOL,{encoding:"utf8"});
    else console.log("Newman environment tạm: "+ENV_FILE);
    console.log("Setup thành công: Admin/U1 JWT hợp lệ; JWT hết hạn, sai chữ ký, thiếu role, role Admin; C1/C2, C_ABSENT, category TC-039, product P0 và snapshot đầy đủ. Không in token/credential.");
  }catch(error){
    let restored=!state?.baseSnapshot;
    if(db&&state?.baseSnapshot)try{await assertBackend({backend});await restoreSnapshot(db,state.baseSnapshot);restored=true;}catch{}
    if(restored)await Promise.all([fs.rm(STATE_FILE,{force:true}),fs.rm(ENV_FILE,{force:true})]);
    await stopOwned(backend);
    throw error;
  }finally{if(db)await dbClose(db);}
}

async function reset() {
  const state=await readState(),verified=await verifyStateFiles(state);
  ACTIVE_BACKEND=state.backend;
  await verifyEnvironment(state);await assertBackend(state);
  const db=await openDb(verified);let restored;
  try{restored=await restoreSnapshot(db,state.testSnapshot);}finally{await dbClose(db);}
  await verifyApiSnapshot(state.testSnapshot);await assertBackend(state);await assertSourceUnchanged(state);
  console.log("Reset thành công: toàn bộ product/category được khôi phục theo snapshot test, gồm row bị thiếu, bị sửa và phát sinh.");
}
async function cleanup() {
  const state=await readState(),verified=await verifyStateFiles(state),pids=listenPids();
  if(pids.length&&(pids.length!==1||pids[0]!==state.backend.pid||!(await isDisposable(pids[0],state.backend.startedAt,state.backend.startedByScript===true))))fail("Port 3000 đổi chủ; cleanup dừng để không tác động tiến trình khác.");
  if(pids.length===1)ACTIVE_BACKEND=state.backend;
  const db=await openDb(verified);
  try{await restoreSnapshot(db,state.baseSnapshot);}finally{await dbClose(db);}
  if(pids.length===1)await verifyApiSnapshot(state.baseSnapshot);
  await assertSourceUnchanged(state);
  const stopped=await stopOwned(state.backend);
  await Promise.all([fs.rm(STATE_FILE,{force:true}),fs.rm(ENV_FILE,{force:true})]);
  console.log("Cleanup thành công: khôi phục snapshot trước setup, loại bỏ P0/C39 và mọi delta test; xóa state/environment."+
    (stopped?" Đã dừng backend do script khởi chạy.":pids.length?" Backend disposable có trước setup vẫn chạy.":" Không còn backend để dừng."));
}
async function main(){
  const command=process.argv[2];
  if(!["setup","reset","cleanup"].includes(command))fail("Dùng: node scripts/prepare-api03-fixtures.mjs <setup|reset|cleanup>");
  if(command==="setup")await setup();else if(command==="reset")await reset();else await cleanup();
}
main().catch(error=>{const message=String(error?.message||"Lỗi không xác định").replace(/[A-Za-z0-9_-]{40,}/g,"[đã ẩn]");console.error("Không hoàn tất fixture API03: "+message);process.exitCode=1;});
