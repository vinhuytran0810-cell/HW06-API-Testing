#!/usr/bin/env node
/**
 * Quản lý fixture API02 chỉ trên .runtime/eshop-sut.
 *
 * CMD:
 *   node scripts\prepare-api02-fixtures.mjs setup
 *   node scripts\prepare-api02-fixtures.mjs reset
 *   node scripts\prepare-api02-fixtures.mjs reset TC-API02-010:pending
 *   node scripts\prepare-api02-fixtures.mjs cleanup
 *
 * setup tạo Newman environment và state riêng trong thư mục temp của user.
 * reset không tham số khôi phục tất cả order; selector case/variant chỉ khôi
 * phục các order của case đó. Gọi reset trước từng case và từng DDT variant.
 * Script không gửi request tới PUT /api/orders/:id/cancel.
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
const RUNTIME_ROOT = path.join(ROOT, ".runtime");
const DISPOSABLE = path.join(RUNTIME_ROOT, "eshop-sut");
const SOURCE_ROOT = path.join(ROOT, "eshop-sut");
const SOURCE_SERVER = path.join(SOURCE_ROOT, "backend", "server.js");
const SOURCE_DATABASE_MODULE = path.join(SOURCE_ROOT, "backend", "database.js");
const SOURCE_DB = path.join(SOURCE_ROOT, "backend", "database.sqlite");
const DISPOSABLE_SERVER = path.join(DISPOSABLE, "server.js");
const DISPOSABLE_DATABASE_MODULE = path.join(DISPOSABLE, "database.js");
const DISPOSABLE_DB = path.join(DISPOSABLE, "database.sqlite");
const PORT = 3000;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const STUDENT_ID = "23120274";
const PATH_KEY = crypto.createHash("sha256").update(ROOT).digest("hex").slice(0, 12);
const STATE_FILE = path.join(os.tmpdir(), `hw06-api02-${PATH_KEY}.state.json`);
const ENV_FILE = path.join(os.tmpdir(), `hw06-api02-${PATH_KEY}.postman_environment.json`);
const REQUEST_TIMEOUT_MS = 10_000;

const fail = (message) => { throw new Error(message); };

function inside(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

function samePath(left, right) {
  return path.relative(left, right) === "";
}

function hash(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function passwordStorageMode(serverSource) {
  const registerStart = serverSource.indexOf('app.post("/api/register"');
  const loginStart = serverSource.indexOf('app.post("/api/login"');
  const nextRoute = serverSource.indexOf('app.post("/api/forgot-password"', loginStart);
  if (registerStart < 0 || loginStart < 0 || nextRoute < 0) return "unrecognized";
  const registerCode = serverSource.slice(registerStart, loginStart);
  const loginCode = serverSource.slice(loginStart, nextRoute);
  if (/\b(?:bcrypt|argon2|scrypt|pbkdf2)\b/i.test(registerCode)) return "hashed-or-derived";
  if (/INSERT\s+INTO\s+users\s*\(name,\s*email,\s*password\)/i.test(registerCode) &&
      /\[name,\s*email,\s*password\]/.test(registerCode) && /user\.password\s*===\s*password/.test(loginCode)) {
    return "plaintext-source-behavior";
  }
  return "other-or-unrecognized";
}

async function fingerprintSourceDatabase() {
  const [real, stat, bytes] = await Promise.all([
    fs.realpath(SOURCE_DB),
    fs.stat(SOURCE_DB, { bigint: true }),
    fs.readFile(SOURCE_DB),
  ]);
  const expected = path.join(await fs.realpath(SOURCE_ROOT), "backend", "database.sqlite");
  if (!samePath(real, expected)) fail("Database nguồn đi qua symlink/junction ngoài source SUT.");
  return {
    realPath: real,
    hash: hash(bytes),
    size: stat.size.toString(),
    mtimeNs: stat.mtimeNs.toString(),
    identity: `${stat.dev}:${stat.ino}`,
  };
}

async function assertSourceDatabaseUnchanged(expected) {
  const current = await fingerprintSourceDatabase();
  if (JSON.stringify(current) !== JSON.stringify(expected)) {
    fail("Database SUT gốc thay đổi trong lúc chuẩn bị fixture; dừng ngay.");
  }
}

async function verifyFilesAndDependencies() {
  const expectedRuntime = path.resolve(ROOT, ".runtime", "eshop-sut");
  const expectedRuntimeRoot = path.resolve(ROOT, ".runtime");
  if (path.resolve(DISPOSABLE) !== expectedRuntime || !inside(path.resolve(ROOT), path.resolve(DISPOSABLE)) ||
      samePath(path.resolve(DISPOSABLE), path.resolve(SOURCE_ROOT))) {
    fail("Đường dẫn backend không phải SUT disposable dự kiến.");
  }

  for (const file of [DISPOSABLE_SERVER, DISPOSABLE_DATABASE_MODULE, DISPOSABLE_DB, path.join(DISPOSABLE, "package.json"),
    SOURCE_SERVER, SOURCE_DATABASE_MODULE, SOURCE_DB]) await fs.access(file);

  const [rootReal, runtimeRootReal, disposableReal, sourceRootReal, sourceServerReal, disposableServerReal,
    sourceModuleReal, disposableModuleReal, sourceDbReal, disposableDbReal, sourceDbStat, disposableDbStat,
    sourceServerBytes, disposableServerBytes, sourceModuleBytes, disposableModuleBytes, sourcePackageBytes, runtimePackageBytes] = await Promise.all([
    fs.realpath(ROOT), fs.realpath(RUNTIME_ROOT), fs.realpath(DISPOSABLE), fs.realpath(SOURCE_ROOT),
    fs.realpath(SOURCE_SERVER), fs.realpath(DISPOSABLE_SERVER), fs.realpath(SOURCE_DATABASE_MODULE),
    fs.realpath(DISPOSABLE_DATABASE_MODULE), fs.realpath(SOURCE_DB), fs.realpath(DISPOSABLE_DB),
    fs.stat(SOURCE_DB, { bigint: true }), fs.stat(DISPOSABLE_DB, { bigint: true }),
    fs.readFile(SOURCE_SERVER), fs.readFile(DISPOSABLE_SERVER), fs.readFile(SOURCE_DATABASE_MODULE),
    fs.readFile(DISPOSABLE_DATABASE_MODULE), fs.readFile(path.join(SOURCE_ROOT, "backend", "package.json")),
    fs.readFile(path.join(DISPOSABLE, "package.json")),
  ]);

  if (!samePath(runtimeRootReal, path.join(rootReal, ".runtime")) || !samePath(runtimeRootReal, expectedRuntimeRoot) ||
      !samePath(disposableReal, path.join(runtimeRootReal, "eshop-sut")) || !inside(runtimeRootReal, disposableReal) ||
      samePath(disposableReal, sourceRootReal)) fail("realpath của SUT disposable không an toàn.");
  if (!samePath(sourceServerReal, path.join(sourceRootReal, "backend", "server.js")) ||
      !samePath(disposableServerReal, path.join(disposableReal, "server.js")) || samePath(disposableServerReal, sourceServerReal)) {
    fail("server.js source/disposable có symlink/junction không an toàn.");
  }
  if (!samePath(sourceModuleReal, path.join(sourceRootReal, "backend", "database.js")) ||
      !samePath(disposableModuleReal, path.join(disposableReal, "database.js")) || samePath(disposableModuleReal, sourceModuleReal)) {
    fail("database.js source/disposable có symlink/junction không an toàn.");
  }
  if (!samePath(sourceDbReal, path.join(sourceRootReal, "backend", "database.sqlite")) ||
      !samePath(disposableDbReal, path.join(disposableReal, "database.sqlite")) || samePath(disposableDbReal, sourceDbReal)) {
    fail("Database disposable trỏ tới database gốc hoặc đi qua symlink/junction.");
  }
  if (sourceDbStat.dev === disposableDbStat.dev && sourceDbStat.ino === disposableDbStat.ino) {
    fail("Database disposable và database gốc cùng file identity; từ chối ghi.");
  }

  const sourceHash = hash(sourceServerBytes);
  const sourceModuleHash = hash(sourceModuleBytes);
  const sourcePackageHash = hash(sourcePackageBytes);
  if (sourceHash !== hash(disposableServerBytes) || sourceModuleHash !== hash(disposableModuleBytes) ||
      sourcePackageHash !== hash(runtimePackageBytes)) {
    fail("Backend disposable không khớp chính xác source SUT; dừng để tránh chuẩn bị nhầm phiên bản.");
  }
  if (!/\bconst\s+PORT\s*=\s*3000\s*;/.test(disposableServerBytes.toString("utf8"))) {
    fail("Backend disposable không khai báo port 3000 như dự kiến.");
  }

  const runtimeRequire = createRequire(path.join(DISPOSABLE, "package.json"));
  const runtimePackage = JSON.parse(runtimePackageBytes.toString("utf8"));
  for (const dependency of ["sqlite3", "jsonwebtoken"]) {
    if (!runtimePackage.dependencies?.[dependency]) fail(`Disposable SUT thiếu dependency ${dependency}.`);
    runtimeRequire.resolve(dependency);
  }
  let newmanVersion = "not checked";
  const newmanManifestPath = path.join(ROOT, "node_modules", "newman", "package.json");
  const newmanBin = path.join(ROOT, "node_modules", ".bin", process.platform === "win32" ? "newman.cmd" : "newman");
  try {
    const manifest = JSON.parse(await fs.readFile(newmanManifestPath, "utf8"));
    await fs.access(newmanBin);
    newmanVersion = manifest.version;
  } catch {
    fail("Không tìm thấy Newman đã cài trong workspace; không thể tạo fixture environment tương thích.");
  }
  const sourceDatabase = await fingerprintSourceDatabase();
  return {
    rootRealPath: rootReal,
    disposableRealPath: disposableReal,
    serverRealPath: disposableServerReal,
    databaseModuleRealPath: disposableModuleReal,
    databaseRealPath: disposableDbReal,
    databaseIdentity: `${disposableDbStat.dev}:${disposableDbStat.ino}`,
    sourceHash,
    sourceModuleHash,
    sourcePackageHash,
    sourceDatabase,
    newmanVersion,
    passwordStorageMode: passwordStorageMode(disposableServerBytes.toString("utf8")),
  };
}

function listenPidOnPort() {
  if (process.platform === "win32") {
    const output = execFileSync("netstat.exe", ["-ano", "-p", "tcp"], { encoding: "utf8", windowsHide: true });
    const pids = new Set();
    for (const line of output.split(/\r?\n/)) {
      const fields = line.trim().split(/\s+/);
      if (fields.length >= 5 && fields[0].toUpperCase() === "TCP" && fields[3].toUpperCase() === "LISTENING" && /:3000$/.test(fields[1])) {
        const pid = Number(fields[4]);
        if (Number.isInteger(pid) && pid > 0) pids.add(pid);
      }
    }
    return [...pids];
  }
  try {
    const output = execFileSync("lsof", ["-nP", "-t", "-iTCP:3000", "-sTCP:LISTEN"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return [...new Set(output.split(/\r?\n/).map(Number).filter((pid) => Number.isInteger(pid) && pid > 0))];
  } catch (error) {
    if (error.status === 1) return [];
    if (error.code !== "ENOENT") fail("Không xác định được tiến trình đang giữ port 3000.");
  }
  try {
    const output = execFileSync("ss", ["-ltnp"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const pids = new Set();
    for (const line of output.split(/\r?\n/)) {
      if (/\bLISTEN\b/.test(line) && /:3000\b/.test(line)) for (const match of line.matchAll(/\bpid=(\d+)/g)) pids.add(Number(match[1]));
    }
    return [...pids];
  } catch {
    fail("Không xác định được tiến trình đang giữ port 3000 trên nền tảng này.");
  }
}

function processInfoForPid(pid) {
  try {
    if (process.platform === "win32") {
      const command = `$p = Get-CimInstance Win32_Process -Filter 'ProcessId = ${Number(pid)}'; if ($p) { [PSCustomObject]@{ commandLine = $p.CommandLine; startedAt = $p.CreationDate.ToUniversalTime().ToString('o') } | ConvertTo-Json -Compress }`;
      const output = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command], { encoding: "utf8", windowsHide: true }).trim();
      return output ? JSON.parse(output) : null;
    }
    const commandLine = execFileSync("ps", ["-p", String(pid), "-o", "args="], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (!commandLine) return null;
    if (process.platform === "linux") {
      return fs.readFile(`/proc/${pid}/stat`, "utf8").then((contents) => {
        const tail = contents.slice(contents.lastIndexOf(")") + 2).trim().split(/\s+/);
        return { commandLine, startedAt: tail[19] || "" };
      });
    }
    const startedAt = execFileSync("ps", ["-p", String(pid), "-o", "lstart="], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return { commandLine, startedAt };
  } catch {
    return null;
  }
}

async function isDisposableBackend(pid, expectedStartedAt) {
  const info = await processInfoForPid(pid);
  return Boolean(info && typeof info.commandLine === "string" && typeof info.startedAt === "string" &&
    info.commandLine.toLowerCase().includes(path.resolve(DISPOSABLE_SERVER).toLowerCase()) &&
    (!expectedStartedAt || info.startedAt === expectedStartedAt));
}

function assertSameRuntime(state, verified) {
  for (const key of ["rootRealPath", "disposableRealPath", "serverRealPath", "databaseModuleRealPath", "databaseRealPath",
    "databaseIdentity", "sourceHash", "sourceModuleHash", "sourcePackageHash"]) {
    if (state[key] !== verified[key]) fail("Workspace/source/disposable đã đổi kể từ setup; state fixture cũ không được dùng.");
  }
  if (JSON.stringify(state.sourceDatabase) !== JSON.stringify(verified.sourceDatabase)) {
    fail("Database SUT gốc có fingerprint khác lúc setup; không tiếp tục thao tác.");
  }
}

async function assertBackendLifecycle(state) {
  const listeners = listenPidOnPort();
  if (listeners.length !== 1 || listeners[0] !== state.backend.pid) {
    fail("Backend disposable không còn giữ port 3000 bằng PID đã ghi nhận; reset dừng an toàn để tránh state cũ.");
  }
  if (!(await isDisposableBackend(state.backend.pid, state.backend.startedAt))) {
    fail("Không xác minh được PID, command line và thời điểm tạo backend disposable; reset dừng an toàn.");
  }
}

async function portIsFree() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", (error) => error.code === "EADDRINUSE" ? resolve(false) : reject(error));
    server.listen(PORT, "127.0.0.1", () => server.close((error) => error ? reject(error) : resolve(true)));
  });
}

async function stopBackendStartedByThisScript(backend) {
  if (!backend?.startedByScript || !backend.startedAt || !(await isDisposableBackend(backend.pid, backend.startedAt))) return false;
  process.kill(backend.pid);
  return true;
}

async function ensureDisposableBackend() {
  const listeners = listenPidOnPort();
  if (listeners.length) {
    if (listeners.length !== 1 || !(await isDisposableBackend(listeners[0]))) {
      fail("Port 3000 đang do tiến trình khác hoặc backend không được xác minh; không gửi request.");
    }
    const info = await processInfoForPid(listeners[0]);
    return { pid: listeners[0], startedAt: info.startedAt, startedByScript: false };
  }
  if (!(await portIsFree())) fail("Port 3000 đang bận nhưng không xác định được tiến trình sở hữu.");
  const child = spawn(process.execPath, [DISPOSABLE_SERVER], { cwd: DISPOSABLE, stdio: "ignore", windowsHide: true, detached: true });
  child.unref();
  let childStartedAt;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await delay(250);
    if (listenPidOnPort().includes(child.pid)) {
      if (!(await isDisposableBackend(child.pid))) fail("Tiến trình mở port 3000 không khớp backend disposable.");
      const info = await processInfoForPid(child.pid);
      return { pid: child.pid, startedAt: info.startedAt, startedByScript: true };
    }
    const info = await processInfoForPid(child.pid);
    if (info?.commandLine?.toLowerCase().includes(path.resolve(DISPOSABLE_SERVER).toLowerCase())) childStartedAt = info.startedAt;
    if (child.exitCode !== null) fail("Backend disposable thoát trước khi mở port 3000.");
  }
  await stopBackendStartedByThisScript({ pid: child.pid, startedAt: childStartedAt, startedByScript: true });
  fail("Backend disposable không mở port 3000 trong thời gian chờ.");
}

async function requestJson(endpoint, { body, token, method } = {}) {
  const headers = { "X-Student-Id": STUDENT_ID };
  if (token !== undefined) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: method || (body === undefined ? "GET" : "POST"),
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const raw = await response.text();
  let parsed = null;
  try { parsed = raw ? JSON.parse(raw) : null; } catch { /* error detail is deliberately not logged */ }
  if (!response.ok || !parsed) fail(`Request hỗ trợ thất bại (${response.status}); nội dung response được ẩn.`);
  return parsed;
}

function decodeJwtPayload(token) {
  const parts = token.split(".");
  if (parts.length !== 3) fail("JWT fixture không có đúng cấu trúc ba phần.");
  try { return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")); }
  catch { fail("Payload JWT fixture không giải mã được."); }
}

function flipJwtSignature(token) {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[2]) fail("JWT fixture không có chữ ký để tạo biến thể sai.");
  parts[2] = `${parts[2][0] === "A" ? "B" : "A"}${parts[2].slice(1)}`;
  return parts.join(".");
}

function createJwtFixtures(state, serverSource) {
  const jwt = createRequire(path.join(DISPOSABLE, "package.json"))("jsonwebtoken");
  const secret = jwtSecretFromServer(serverSource);
  const user = state.users.U1;
  const invalidSignatureU1 = flipJwtSignature(user.token);
  const now = Math.floor(Date.now() / 1000);
  const expiredU1 = jwt.sign({ id: user.id, role: "user", iat: now - 7200, exp: now - 3600 }, secret);
  const missingIdU1 = jwt.sign({ role: "user", iat: now, exp: now + 3600 }, secret);

  const validPayload = jwt.verify(user.token, secret);
  const expiredPayload = jwt.verify(expiredU1, secret, { ignoreExpiration: true });
  const missingIdPayload = jwt.verify(missingIdU1, secret);
  if (validPayload.id !== user.id || validPayload.role !== "user" || expiredPayload.exp >= now ||
      Object.hasOwn(missingIdPayload, "id") || missingIdPayload.role !== "user") {
    fail("Không xác minh được payload/thời hạn của JWT fixture API02.");
  }
  let invalidSignatureRejected = false;
  try { jwt.verify(invalidSignatureU1, secret); } catch { invalidSignatureRejected = true; }
  if (!invalidSignatureRejected) fail("JWT sai chữ ký không bị từ chối khi xác minh cục bộ.");

  return { invalidSignatureU1, expiredU1, missingIdU1 };
}

function randomPassword() {
  return `${crypto.randomBytes(24).toString("base64url")}aA1!`;
}

function randomHex(bytes = 8) {
  return crypto.randomBytes(bytes).toString("hex");
}

function openRuntimeDatabase(verified) {
  return (async () => {
    const real = await fs.realpath(DISPOSABLE_DB);
    const stat = await fs.stat(DISPOSABLE_DB, { bigint: true });
    if (!samePath(real, verified.databaseRealPath) || `${stat.dev}:${stat.ino}` !== verified.databaseIdentity ||
        samePath(real, await fs.realpath(SOURCE_DB))) {
      fail("Database không còn là file disposable đã xác minh; từ chối mở để ghi.");
    }
    const runtimeRequire = createRequire(path.join(DISPOSABLE, "package.json"));
    const sqlite3 = runtimeRequire("sqlite3").verbose();
    return new Promise((resolve, reject) => {
      const db = new sqlite3.Database(DISPOSABLE_DB, (error) => error ? reject(error) : resolve(db));
    });
  })();
}

function dbRun(db, sql, params = []) {
  return new Promise((resolve, reject) => db.run(sql, params, function onRun(error) {
    if (error) reject(error);
    else resolve({ changes: this.changes, lastID: this.lastID });
  }));
}

function dbGet(db, sql, params = []) {
  return new Promise((resolve, reject) => db.get(sql, params, (error, row) => error ? reject(error) : resolve(row)));
}

function dbAll(db, sql, params = []) {
  return new Promise((resolve, reject) => db.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows)));
}

function dbClose(db) {
  return new Promise((resolve, reject) => db.close((error) => error ? reject(error) : resolve()));
}

function parseAdminSeed(databaseSource) {
  const match = databaseSource.match(/insertUser\.run\(\s*(['"])Admin User\1\s*,\s*(['"])(.*?)\2\s*,\s*(['"])(.*?)\4\s*,\s*(['"])admin\6\s*\)/);
  if (!match?.[3] || !match?.[5]) fail("Không tìm thấy duy nhất seed Admin fixture trong database module disposable.");
  return { email: match[3], password: match[5] };
}

function jwtSecretFromServer(serverSource) {
  const match = serverSource.match(/\bconst\s+SECRET_KEY\s*=\s*(['"])(.*?)\1\s*;/);
  if (!match?.[2]) fail("Không đọc được JWT signing key từ backend disposable; không tạo JWT test fixtures.");
  return match[2];
}

async function createUserFixture(db, label, suffix, state) {
  const email = `hw06-api02-${suffix}-${label.toLowerCase()}@example.invalid`;
  const userRef = { label, email, id: null };
  state.userRefs.push(userRef);
  await saveState(STATE_FILE, state);
  const password = randomPassword();
  const registration = await requestJson("/api/register", { body: { name: `HW06 API02 ${label} ${suffix}`, email, password } });
  if (!Number.isInteger(registration.id)) fail(`Không nhận được ID fixture ${label} từ API đăng ký.`);
  userRef.id = registration.id;
  await saveState(STATE_FILE, state);
  const login = await requestJson("/api/login", { body: { email, password } });
  if (typeof login.token !== "string" || login.token.split(".").length !== 3) fail(`Đăng nhập fixture ${label} không trả JWT hợp lệ.`);
  const payload = decodeJwtPayload(login.token);
  if (payload.id !== registration.id || payload.role !== "user") fail(`JWT ${label} không khớp identity/role user.`);
  const stored = await dbGet(db, "SELECT id, email, role FROM users WHERE id = ? AND email = ?", [registration.id, email]);
  if (!stored || stored.role !== "user") fail(`Không xác minh được user ${label} đúng ID/email/role trong database disposable.`);
  const observed = await requestJson("/api/users/me", { token: login.token });
  if (observed.id !== stored.id || observed.email !== stored.email || observed.role !== "user") fail(`API không xác minh đúng user fixture ${label}.`);
  return { id: stored.id, email: stored.email, role: stored.role, token: login.token, name: observed.name };
}

async function createAdminFixture(db, state, disposableServerSource, disposableDatabaseSource) {
  const seed = parseAdminSeed(disposableDatabaseSource);
  const stored = await dbGet(db, "SELECT id, email, role, name FROM users WHERE email = ?", [seed.email]);
  if (!stored || stored.role !== "admin") fail("Tài khoản Admin seed không tồn tại hoặc role không phải admin trong disposable DB.");
  const login = await requestJson("/api/login", { body: { email: seed.email, password: seed.password } });
  if (typeof login.token !== "string" || login.token.split(".").length !== 3) fail("Đăng nhập Admin seed không trả JWT hợp lệ.");
  const payload = decodeJwtPayload(login.token);
  if (payload.id !== stored.id || payload.role !== "admin") fail("JWT Admin không khớp ID/role đã xác minh.");
  const observed = await requestJson("/api/users/me", { token: login.token });
  if (observed.id !== stored.id || observed.email !== stored.email || observed.role !== "admin") fail("API không xác minh đúng Admin fixture.");
  return { id: stored.id, email: stored.email, role: stored.role, name: stored.name, token: login.token };
}

const ORDER_DEFS = [];
function addOrder(key, owner, status = "pending") { ORDER_DEFS.push({ key, owner, status }); }
addOrder("TC_API02_001", "U1", "pending");
addOrder("TC_API02_002", "U1", "confirmed");
addOrder("TC_API02_003", "U1", "shipping");
addOrder("TC_API02_004", "U1", "delivered");
addOrder("TC_API02_005", "U1", "pending");
addOrder("TC_API02_006_target", "U1", "pending"); addOrder("TC_API02_006_control", "U1", "confirmed");
addOrder("TC_API02_007_target", "U2", "pending"); addOrder("TC_API02_007_control", "U1", "pending");
addOrder("TC_API02_008", "U1", "pending");
addOrder("TC_API02_009", "U1", "confirmed");
addOrder("TC_API02_010_pending", "Admin", "pending"); addOrder("TC_API02_010_confirmed", "Admin", "confirmed");
addOrder("TC_API02_011_pending", "U1", "pending"); addOrder("TC_API02_011_confirmed", "U1", "confirmed");
addOrder("TC_API02_012", "U1", "shipping");
for (const id of ["013", "014", "015", "016", "017", "018"]) addOrder(`TC_API02_${id}`, "U1", "pending");
addOrder("TC_API02_019_basic", "U1", "pending"); addOrder("TC_API02_019_token", "U1", "pending");
addOrder("TC_API02_020", "U1", "pending");
addOrder("TC_API02_021_control", "U1", "pending");
addOrder("TC_API02_022_023_control", "U1", "pending");
for (const id of ["024", "025", "026"]) addOrder(`TC_API02_${id}_control`, "U1", "pending");
addOrder("TC_API02_027", "U1", "pending"); addOrder("TC_API02_028", "U1", "pending");
addOrder("TC_API02_029_null", "U1", "pending"); addOrder("TC_API02_029_number", "U1", "pending"); addOrder("TC_API02_029_array", "U1", "pending");
addOrder("TC_API02_030", "U1", "pending");
addOrder("TC_API02_031_target", "U1", "pending"); addOrder("TC_API02_031_other", "U2", "pending");
addOrder("TC_API02_032_no_content_type", "U1", "pending"); addOrder("TC_API02_032_text_plain", "U1", "pending");
addOrder("TC_API02_033_target", "U1", "pending"); addOrder("TC_API02_033_control", "U2", "pending");
addOrder("TC_API02_034_foreign", "U1", "pending");
addOrder("TC_API02_035_target", "U2", "confirmed"); addOrder("TC_API02_035_control", "U1", "pending");
addOrder("TC_API02_036", "U1", "canceled");
addOrder("TC_API02_037_target", "U1", "pending"); addOrder("TC_API02_037_control", "U1", "confirmed");
addOrder("TC_API02_038", "U1", "confirmed");
addOrder("TC_API02_039", "U1", "shipping");
addOrder("TC_API02_040_O1", "U1", "pending"); addOrder("TC_API02_040_O2", "U1", "confirmed"); addOrder("TC_API02_040_O3", "U2", "pending");

const CASE_ORDER_KEYS = new Map([
  ["001", ["TC_API02_001"]], ["002", ["TC_API02_002"]], ["003", ["TC_API02_003"]], ["004", ["TC_API02_004"]],
  ["005", ["TC_API02_005"]], ["006", ["TC_API02_006_target", "TC_API02_006_control"]], ["007", ["TC_API02_007_target", "TC_API02_007_control"]],
  ["008", ["TC_API02_008"]], ["009", ["TC_API02_009"]], ["010", ["TC_API02_010_pending", "TC_API02_010_confirmed"]],
  ["011", ["TC_API02_011_pending", "TC_API02_011_confirmed"]], ["012", ["TC_API02_012"]],
  ["013", ["TC_API02_013"]], ["014", ["TC_API02_014"]], ["015", ["TC_API02_015"]], ["016", ["TC_API02_016"]],
  ["017", ["TC_API02_017"]], ["018", ["TC_API02_018"]], ["019", ["TC_API02_019_basic", "TC_API02_019_token"]], ["020", ["TC_API02_020"]],
  ["021", ["TC_API02_021_control"]], ["022", ["TC_API02_022_023_control"]], ["023", ["TC_API02_022_023_control"]],
  ["024", ["TC_API02_024_control"]], ["025", ["TC_API02_025_control"]], ["026", ["TC_API02_026_control"]],
  ["027", ["TC_API02_027"]], ["028", ["TC_API02_028"]], ["029", ["TC_API02_029_null", "TC_API02_029_number", "TC_API02_029_array"]],
  ["030", ["TC_API02_030"]], ["031", ["TC_API02_031_target", "TC_API02_031_other"]],
  ["032", ["TC_API02_032_no_content_type", "TC_API02_032_text_plain"]], ["033", ["TC_API02_033_target", "TC_API02_033_control"]],
  ["034", ["TC_API02_034_foreign"]], ["035", ["TC_API02_035_target", "TC_API02_035_control"]],
  ["036", ["TC_API02_036"]], ["037", ["TC_API02_037_target", "TC_API02_037_control"]],
  ["038", ["TC_API02_038"]], ["039", ["TC_API02_039"]], ["040", ["TC_API02_040_O1", "TC_API02_040_O2", "TC_API02_040_O3"]],
]);

const CASE_VARIANT_ORDER_KEYS = new Map([
  ["022", new Map([["0", ["TC_API02_022_023_control"]], ["-1", ["TC_API02_022_023_control"]], ["control", ["TC_API02_022_023_control"]]])],
  ["023", new Map([["abc", ["TC_API02_022_023_control"]], ["12x", ["TC_API02_022_023_control"]], ["control", ["TC_API02_022_023_control"]]])],
]);

function validateFixtureMappings() {
  const expectedCases = Array.from({ length: 40 }, (_, index) => String(index + 1).padStart(3, "0"));
  const mappedCases = [...CASE_ORDER_KEYS.keys()].sort();
  if (mappedCases.length !== expectedCases.length || expectedCases.some((id, index) => mappedCases[index] !== id)) {
    fail("Fixture mapping phải có đủ đúng 40 case từ 001 đến 040.");
  }
  const definedKeys = new Set(ORDER_DEFS.map(({ key }) => key));
  const mappedKeys = new Set();
  for (const keys of CASE_ORDER_KEYS.values()) {
    if (!keys.length || keys.some((key) => !definedKeys.has(key))) fail("CASE_ORDER_KEYS tham chiếu fixture không được định nghĩa.");
    for (const key of keys) mappedKeys.add(key);
  }
  if (mappedKeys.size !== definedKeys.size || [...definedKeys].some((key) => !mappedKeys.has(key))) {
    fail("Có order fixture chưa được ánh xạ vào test case hoặc mapping bị thiếu.");
  }
}

function selectOrderKeys(selector, state) {
  validateFixtureMappings();
  if (!selector) return Object.keys(state.orders);
  const [rawCase, rawVariant] = selector.split(":", 2);
  const match = rawCase.match(/^(?:TC-?)?API02[-_]?0?(\d{1,3})$/i);
  if (!match) fail("Selector reset phải là TC-API02-NNN hoặc TC-API02-NNN:variant.");
  const id = String(Number(match[1])).padStart(3, "0");
  const all = CASE_ORDER_KEYS.get(id);
  if (!all) fail("Không có fixture mapping cho case được chọn.");
  if (!rawVariant) return all;
  const caseVariant = CASE_VARIANT_ORDER_KEYS.get(id)?.get(rawVariant.trim().toLowerCase());
  if (caseVariant) return caseVariant;
  const variant = rawVariant.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const filtered = all.filter((key) => key.toLowerCase().endsWith(`_${variant}`) || key.toLowerCase().includes(`_${variant}_`));
  if (filtered.length !== 1) fail("Variant không khớp duy nhất một fixture. Dùng variant: pending/confirmed, basic/token, null/number/array, no_content_type/text_plain; TC-API02-022: 0/-1; TC-API02-023: abc/12x.");
  return filtered;
}

async function savePrivateJson(file, data, exclusive = false) {
  if (exclusive) {
    await fs.writeFile(file, `${JSON.stringify(data, null, 2)}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
    if (process.platform !== "win32") await fs.chmod(file, 0o600);
    return;
  }
  const temp = `${file}.${process.pid}.${randomHex(4)}.tmp`;
  await fs.writeFile(temp, `${JSON.stringify(data, null, 2)}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
  if (process.platform !== "win32") await fs.chmod(temp, 0o600);
  await fs.rename(temp, file);
}

async function saveState(file, state) {
  await savePrivateJson(file, state, !(await fs.stat(file).then(() => true, () => false)));
}

function envValue(key, value) {
  return { key, value: typeof value === "string" ? value : JSON.stringify(value), type: "default", enabled: true };
}

function environmentDocument(state) {
  const values = [
    envValue("baseUrl", BASE_URL), envValue("studentId", STUDENT_ID),
    envValue("token_U1", state.users.U1.token), envValue("token_U2", state.users.U2.token), envValue("token_Admin", state.users.Admin.token),
    envValue("user_id_U1", String(state.users.U1.id)), envValue("user_id_U2", String(state.users.U2.id)),
    envValue("user_id_Admin", String(state.users.Admin.id)),
    envValue("invalid_signature_token_U1", state.jwt.invalidSignatureU1),
    envValue("expired_token_U1", state.jwt.expiredU1), envValue("missing_id_token_U1", state.jwt.missingIdU1),
    envValue("api02_id_absent", state.absentId), envValue("api02_id_zero", "0"), envValue("api02_id_negative_one", "-1"),
    envValue("api02_id_abc", "abc"), envValue("api02_id_12x", "12x"),
    envValue("api02_id_large", "999999999999999999999999999999"), envValue("api02_id_encoded", "abc%2Fdef"),
  ];
  for (const [key, snapshot] of Object.entries(state.orders)) {
    values.push(envValue(`order_${key}`, String(snapshot.id)));
    values.push(envValue(`snapshot_${key}`, snapshot));
  }
  return {
    id: crypto.randomUUID(),
    name: "HW06 API02 disposable fixtures",
    values,
    _postman_variable_scope: "environment",
    _postman_exported_at: new Date().toISOString(),
    _postman_exported_using: `Newman ${state.newmanVersion}`,
  };
}

function publishNonSecretOutput(file) {
  const line = `newman_environment=${file}${os.EOL}`;
  if (process.env.GITHUB_OUTPUT) return fs.appendFile(process.env.GITHUB_OUTPUT, line, { encoding: "utf8" });
  console.log(`Newman environment tạm: ${file}`);
}

async function readState({ allowIncomplete = false } = {}) {
  let state;
  try { state = JSON.parse(await fs.readFile(STATE_FILE, "utf8")); }
  catch { fail("Không tìm thấy state fixture tạm; chạy setup trước."); }
  if (state.version !== 1 || state.root !== ROOT || state.disposable !== DISPOSABLE || state.database !== DISPOSABLE_DB) {
    fail("State fixture không khớp workspace/disposable hiện tại.");
  }
  if (!allowIncomplete && !state.complete) fail("Setup fixture chưa hoàn tất; chỉ cleanup được phép dùng state này.");
  return state;
}

async function verifyEnvironmentMatchesState(state) {
  let env;
  try { env = JSON.parse(await fs.readFile(ENV_FILE, "utf8")); }
  catch { fail("Newman environment không đọc được; state fixture không được dùng."); }
  const entries = new Map((env.values || []).filter((item) => item?.enabled !== false).map((item) => [item.key, item.value]));
  const fixed = [
    ["baseUrl", BASE_URL], ["studentId", STUDENT_ID], ["token_U1", state.users.U1.token], ["token_U2", state.users.U2.token],
    ["token_Admin", state.users.Admin.token], ["user_id_U1", String(state.users.U1.id)], ["user_id_U2", String(state.users.U2.id)],
    ["user_id_Admin", String(state.users.Admin.id)], ["invalid_signature_token_U1", state.jwt.invalidSignatureU1],
    ["expired_token_U1", state.jwt.expiredU1], ["missing_id_token_U1", state.jwt.missingIdU1], ["api02_id_absent", state.absentId],
  ];
  if (fixed.some(([key, expected]) => entries.get(key) !== expected)) fail("Environment không khớp state fixture; có thể token hoặc fixture đã cũ.");
  for (const [key, snapshot] of Object.entries(state.orders)) {
    if (entries.get(`order_${key}`) !== String(snapshot.id)) fail("Order ID trong Newman environment không khớp snapshot.");
    let envSnapshot;
    try { envSnapshot = JSON.parse(entries.get(`snapshot_${key}`)); } catch { fail("Snapshot order trong environment không hợp lệ."); }
    if (JSON.stringify(envSnapshot) !== JSON.stringify(snapshot)) fail("Snapshot order trong Newman environment khác state fixture.");
  }
}

function assertOrder(actual, expected, label) {
  const fields = ["id", "user_id", "total_amount", "status", "shipping_address", "created_at"];
  for (const field of fields) if (actual?.[field] !== expected[field]) fail(`${label}: snapshot order không khớp field ${field}.`);
}

function assertOrderIdentity(actual, expected, label) {
  if (!actual || actual.id !== expected.id) fail(`${label}: không tìm thấy đúng ID fixture; dừng thay vì sửa/xóa hàng khác.`);
  if (actual.created_at !== expected.created_at || actual.shipping_address !== expected.shipping_address) {
    fail(`${label}: created_at hoặc shipping_address đã đổi; không còn đủ dấu nhận dạng để khôi phục/xóa an toàn. Dừng và giữ dữ liệu để kiểm tra thủ công.`);
  }
}

function orderWithOwnerQuery() {
  return `SELECT o.id, o.user_id, o.total_amount, o.status, o.shipping_address, o.created_at,
                 u.email AS owner_email, u.role AS owner_role
          FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE o.id = ?`;
}

async function readOrderApi(id) {
  return requestJson(`/api/orders/${encodeURIComponent(String(id))}`);
}

async function transitionOrderTo(db, order, target, adminToken) {
  const transitions = {
    pending: [],
    confirmed: ["confirmed"],
    shipping: ["confirmed", "shipping"],
    delivered: ["confirmed", "shipping", "delivered"],
    canceled: ["canceled"],
  };
  if (!Object.hasOwn(transitions, target)) fail(`Trạng thái fixture không hỗ trợ: ${target}`);
  for (const status of transitions[target]) {
    await requestJson(`/api/admin/orders/${order.id}/status`, { method: "PUT", token: adminToken, body: { status } });
    const current = await dbGet(db, "SELECT id, user_id, total_amount, status, shipping_address, created_at FROM orders WHERE id = ?", [order.id]);
    if (current?.status !== status) fail(`Không xác minh được bước chuẩn bị state ${status}; order ID=${order.id} không được dùng.`);
  }
}

async function createOrderFixture(db, state, definition, index, suffix) {
  const owner = state.users[definition.owner];
  if (!owner?.id || !owner.token) fail(`Thiếu owner/token cho fixture ${definition.key}.`);
  const address = `HW06-API02-${suffix}-${definition.key}`;
  const totalAmount = 200_000 + index * 1_000;
  const ref = { key: definition.key, ownerId: owner.id, ownerEmail: owner.email, address, targetStatus: definition.status, id: null, snapshot: null };
  state.orderRefs.push(ref);
  await saveState(STATE_FILE, state);

  const created = await requestJson("/api/checkout", { token: owner.token, body: { total_amount: totalAmount, shipping_address: address } });
  const id = Number.isInteger(created.orderId) ? created.orderId : null;
  if (!id) fail(`Checkout fixture ${definition.key} không trả order ID theo response baseline.`);
  ref.id = id;
  await saveState(STATE_FILE, state);

  const row = await dbGet(db, orderWithOwnerQuery(), [id]);
  if (!row) fail(`Không tìm thấy order fixture ${definition.key} theo ID vừa tạo.`);
  if (row.user_id !== owner.id || row.owner_email !== owner.email || row.shipping_address !== address || row.total_amount !== totalAmount || row.status !== "pending") {
    fail(`Checkout fixture ${definition.key} không có đúng owner/dữ liệu/state pending.`);
  }
  await transitionOrderTo(db, row, definition.status, state.users.Admin.token);
  const stored = await dbGet(db, orderWithOwnerQuery(), [id]);
  const observed = await readOrderApi(id);
  const snapshot = {
    id: stored.id,
    user_id: stored.user_id,
    owner_email: stored.owner_email,
    owner_role: stored.owner_role,
    total_amount: stored.total_amount,
    status: stored.status,
    shipping_address: stored.shipping_address,
    created_at: stored.created_at,
  };
  assertOrder(observed, snapshot, `API readback ${definition.key}`);
  if (snapshot.owner_email !== owner.email || snapshot.owner_role !== owner.role || snapshot.status !== definition.status) {
    fail(`Snapshot ${definition.key} không có đúng owner, role hoặc trạng thái yêu cầu.`);
  }
  ref.snapshot = snapshot;
  state.orders[definition.key] = snapshot;
  await saveState(STATE_FILE, state);
}

function buildMissingOrderId(maxId, suffix) {
  const candidate = Math.max(Number(maxId || 0) + 1_000_000, Date.now() * 1000 + Number.parseInt(suffix.slice(0, 6), 16));
  if (!Number.isSafeInteger(candidate)) fail("Không thể tạo ID absent nằm trong miền integer an toàn.");
  return String(candidate);
}

async function verifyMissingIds(db, state) {
  const absent = await dbGet(db, "SELECT id FROM orders WHERE id = ?", [Number(state.absentId)]);
  if (absent) fail("ID absent candidate đã tồn tại; không dùng làm fixture.");
  for (const id of ["0", "-1"]) {
    const row = await dbGet(db, "SELECT id FROM orders WHERE id = ?", [id]);
    if (row) fail(`ID ${id} không vắng mặt trong disposable DB; không thể dùng làm ID absent fixture.`);
  }
  for (const id of ["abc", "12x", "999999999999999999999999999999", "abc/def"]) {
    const row = await dbGet(db, "SELECT id FROM orders WHERE CAST(id AS TEXT) = ?", [id]);
    if (row) fail("Giá trị path khảo sát ánh xạ tới order tồn tại; không dùng làm fixture absent.");
  }
}

async function verifyUsers(db, state) {
  for (const label of ["U1", "U2", "Admin"]) {
    const fixture = state.users[label];
    const actual = await dbGet(db, "SELECT id, email, role FROM users WHERE id = ? AND email = ?", [fixture.id, fixture.email]);
    if (!actual || actual.id !== fixture.id || actual.email !== fixture.email || actual.role !== fixture.role) {
      fail(`User ${label} fixture không khớp ID/email/role snapshot.`);
    }
  }
  if (state.users.U1.id === state.users.U2.id || state.users.U1.email === state.users.U2.email ||
      state.users.Admin.id === state.users.U1.id || state.users.Admin.id === state.users.U2.id) {
    fail("Fixture U1/U2/Admin không có identity độc lập.");
  }
}

async function cleanupCreatedRecords(state, verified) {
  if (!state || !verified) return { orders: 0, users: 0 };
  await assertSourceDatabaseUnchanged(state.sourceDatabase);
  const db = await openRuntimeDatabase(verified);
  let orderCount = 0;
  let userCount = 0;
  try {
    await dbRun(db, "BEGIN IMMEDIATE");
    for (const ref of [...(state.orderRefs || [])].reverse()) {
      let found;
      if (ref.id !== null && ref.id !== undefined && ref.snapshot) {
        found = await dbGet(db, "SELECT * FROM orders WHERE id = ?", [ref.id]);
        if (!found) continue;
        assertOrderIdentity(found, ref.snapshot, `Rollback ${ref.key}`);
        if (found.user_id !== ref.ownerId) {
          fail(`Rollback ${ref.key}: owner đã đổi; cleanup không xóa order vì điều kiện owner ban đầu không còn khớp. Giữ fixture để kiểm tra thủ công.`);
        }
      } else {
        const matches = await dbAll(db, "SELECT id, user_id, shipping_address, created_at FROM orders WHERE user_id = ? AND shipping_address = ?", [ref.ownerId, ref.address]);
        if (matches.length > 1) fail(`Rollback tìm thấy nhiều order cho marker ${ref.key}; không xóa.`);
        found = matches[0];
        if (!found) continue;
      }
      const deleted = await dbRun(db, "DELETE FROM orders WHERE id = ? AND user_id = ? AND shipping_address = ? AND created_at = ?", [found.id, ref.ownerId, ref.address, found.created_at]);
      if (deleted.changes !== 1) fail(`Rollback không xóa đúng order fixture ${ref.key}.`);
      orderCount += 1;
    }
    for (const user of [...(state.userRefs || [])].reverse()) {
      const existing = await dbGet(db, "SELECT id, email, role FROM users WHERE email = ?", [user.email]);
      if (!existing) continue;
      if ((user.id !== null && user.id !== undefined && existing.id !== user.id) || existing.role !== "user") {
        fail(`Rollback user ${user.label} không khớp email/ID/role; không xóa.`);
      }
      const deleted = await dbRun(db, "DELETE FROM users WHERE id = ? AND email = ? AND role = 'user'", [existing.id, user.email]);
      if (deleted.changes !== 1) fail(`Rollback không xóa đúng user fixture ${user.label}.`);
      userCount += 1;
    }
    await dbRun(db, "COMMIT");
  } catch (error) {
    await dbRun(db, "ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await dbClose(db);
  }
  await assertSourceDatabaseUnchanged(state.sourceDatabase);
  return { orders: orderCount, users: userCount };
}

async function setup() {
  validateFixtureMappings();
  if (await fs.stat(STATE_FILE).then(() => true, () => false) || await fs.stat(ENV_FILE).then(() => true, () => false)) {
    fail("Đã có state/environment tạm từ lần trước; chạy cleanup trước khi setup lại.");
  }
  const verified = await verifyFilesAndDependencies();
  const backend = await ensureDisposableBackend();
  const suffix = randomHex(8);
  const state = {
    version: 1, complete: false, root: ROOT, disposable: DISPOSABLE, database: DISPOSABLE_DB,
    ...verified, backend, suffix, userRefs: [], orderRefs: [], users: {}, orders: {}, jwt: {}, absentId: null,
    createdAt: new Date().toISOString(),
  };
  await savePrivateJson(STATE_FILE, state, true);
  let db;
  try {
    db = await openRuntimeDatabase(verified);
    const serverSource = await fs.readFile(DISPOSABLE_SERVER, "utf8");
    const databaseSource = await fs.readFile(DISPOSABLE_DATABASE_MODULE, "utf8");
    if (state.passwordStorageMode !== "plaintext-source-behavior") {
      fail("Cơ chế mật khẩu của SUT disposable chưa được nhận diện rõ; không tạo User/Admin fixture.");
    }
    const U1 = await createUserFixture(db, "U1", suffix, state);
    state.users.U1 = U1;
    await saveState(STATE_FILE, state);
    const U2 = await createUserFixture(db, "U2", suffix, state);
    state.users.U2 = U2;
    await saveState(STATE_FILE, state);
    const Admin = await createAdminFixture(db, state, serverSource, databaseSource);
    state.users.Admin = Admin;
    await saveState(STATE_FILE, state);
    state.jwt = createJwtFixtures(state, serverSource);
    await saveState(STATE_FILE, state);

    const seedAdmin = parseAdminSeed(databaseSource);
    const storedAdmin = await dbGet(db, "SELECT id, email, role FROM users WHERE id = ?", [Admin.id]);
    if (storedAdmin.email !== seedAdmin.email || storedAdmin.role !== "admin") fail("Admin fixture không trùng seed Admin của disposable.");

    const suffixId = randomHex(8);
    const maxRow = await dbGet(db, "SELECT MAX(id) AS max_id FROM orders");
    state.absentId = buildMissingOrderId(maxRow?.max_id, suffixId);
    await verifyMissingIds(db, state);
    await saveState(STATE_FILE, state);

    for (let index = 0; index < ORDER_DEFS.length; index += 1) {
      await createOrderFixture(db, state, ORDER_DEFS[index], index + 1, suffix);
    }
    await verifyUsers(db, state);
    if (Object.keys(state.orders).length !== ORDER_DEFS.length) fail("Số snapshot order không khớp catalog fixture.");
    await assertBackendLifecycle(state);
    await assertSourceDatabaseUnchanged(state.sourceDatabase);

    const env = environmentDocument(state);
    await savePrivateJson(ENV_FILE, env, true);
    state.complete = true;
    state.completedAt = new Date().toISOString();
    await saveState(STATE_FILE, state);
    await publishNonSecretOutput(ENV_FILE);
    console.log(`Fixture API02 sẵn sàng: U1, U2, Admin và ${Object.keys(state.orders).length} order snapshot; chưa chạy test case.`);
  } catch (error) {
    if (db) { await dbClose(db).catch(() => undefined); db = null; }
    try {
      const removed = await cleanupCreatedRecords(state, verified);
      await Promise.all([fs.rm(STATE_FILE, { force: true }), fs.rm(ENV_FILE, { force: true })]);
      const stopped = await stopBackendStartedByThisScript(backend);
      console.error(`Setup lỗi; đã rollback ${removed.orders} order và ${removed.users} user fixture.${stopped ? " Đã dừng backend do script khởi chạy." : " Backend không bị dừng vì không thuộc tiến trình script."}`);
    } catch {
      console.error("Setup lỗi và rollback không hoàn tất. Giữ state tạm để cleanup tiếp tục; không xóa file bảo vệ hoặc dừng backend.");
    }
    throw error;
  } finally {
    if (db) await dbClose(db);
  }
}

async function reset(selector) {
  const state = await readState();
  const verified = await verifyFilesAndDependencies();
  assertSameRuntime(state, verified);
  await verifyEnvironmentMatchesState(state);
  await assertBackendLifecycle(state);
  const selectedKeys = selectOrderKeys(selector, state);
  const selected = selectedKeys.map((key) => [key, state.orders[key]]);
  if (selected.some(([, snapshot]) => !snapshot)) fail("Không có snapshot độc lập cho fixture được chọn.");
  await assertSourceDatabaseUnchanged(state.sourceDatabase);
  const db = await openRuntimeDatabase(verified);
  try {
    await dbRun(db, "BEGIN IMMEDIATE");
    await verifyUsers(db, state);
    for (const [key, snapshot] of selected) {
      const current = await dbGet(db, "SELECT id, user_id, total_amount, status, shipping_address, created_at FROM orders WHERE id = ?", [snapshot.id]);
      assertOrderIdentity(current, snapshot, `Reset ${key}`);
      const result = await dbRun(db,
        "UPDATE orders SET user_id = ?, total_amount = ?, status = ?, shipping_address = ?, created_at = ? WHERE id = ? AND created_at = ? AND shipping_address = ?",
        [snapshot.user_id, snapshot.total_amount, snapshot.status, snapshot.shipping_address, snapshot.created_at, snapshot.id, snapshot.created_at, snapshot.shipping_address]);
      if (result.changes !== 1) fail(`Reset không khôi phục đúng order ${key}.`);
    }
    await dbRun(db, "COMMIT");
  } catch (error) {
    await dbRun(db, "ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await dbClose(db);
  }
  for (const [key, snapshot] of selected) {
    const db = await openRuntimeDatabase(verified);
    try {
      const stored = await dbGet(db, orderWithOwnerQuery(), [snapshot.id]);
      if (!stored || stored.owner_email !== snapshot.owner_email || stored.owner_role !== snapshot.owner_role) fail(`Reset ${key}: owner không được khôi phục.`);
      assertOrder(stored, snapshot, `Database sau reset ${key}`);
    } finally { await dbClose(db); }
    const observed = await readOrderApi(snapshot.id);
    assertOrder(observed, snapshot, `API readback sau reset ${key}`);
  }
  await assertBackendLifecycle(state);
  await assertSourceDatabaseUnchanged(state.sourceDatabase);
  console.log(`Đã reset ${selected.length} order fixture về snapshot${selector ? ` (${selector})` : " (toàn bộ)"}; không gọi API cancel.`);
}

async function cleanup() {
  const state = await readState({ allowIncomplete: true });
  const verified = await verifyFilesAndDependencies();
  assertSameRuntime(state, verified);
  if (state.complete) await verifyEnvironmentMatchesState(state);
  await assertSourceDatabaseUnchanged(state.sourceDatabase);
  const removed = await cleanupCreatedRecords(state, verified);
  await assertSourceDatabaseUnchanged(state.sourceDatabase);
  const backendStopped = await stopBackendStartedByThisScript(state.backend);
  await Promise.all([fs.rm(STATE_FILE, { force: true }), fs.rm(ENV_FILE, { force: true })]);
  console.log(`Đã cleanup ${removed.orders} order và ${removed.users} user fixture; đã xóa state/environment tạm.${backendStopped ? " Đã dừng backend do script khởi chạy." : " Không dừng backend vì script không sở hữu hoặc không xác minh được PID."}`);
}

async function main() {
  const [command, selector] = process.argv.slice(2);
  if (command === "setup" && !selector) return setup();
  if (command === "reset") return reset(selector);
  if (command === "cleanup" && !selector) return cleanup();
  fail("Dùng: node scripts\\prepare-api02-fixtures.mjs <setup|reset [TC-API02-NNN[:variant]]|cleanup>");
}

main().catch((error) => {
  console.error(`Không hoàn tất chuẩn bị fixture API02: ${error.message}`);
  process.exitCode = 1;
});
