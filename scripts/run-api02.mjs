#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs/promises";
import fsSync from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import newman from "newman";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const COLLECTION_PATH = path.join(ROOT, "collections", "HW06-API02-PUT-orders-id-cancel.postman_collection.json");
const PREPARE = path.join(ROOT, "scripts", "prepare-api02-fixtures.mjs");
const REPORTS = path.join(ROOT, "reports");
const EXPECTED_CASES = 40;
const EXPECTED_RUNS = 48;
const IS_PREFLIGHT_ONLY = process.argv.includes("--preflight-only");
const SMOKE_CASES = ["001", "003", "005", "016", "019", "022", "029", "032", "037", "038", "039", "040"];
const SMOKE_SET = new Set(SMOKE_CASES);
const SMOKE_RUNS = 17;
const DDT_CASES = new Set(["010", "011", "019", "022", "023", "029", "032"]);
const SNAPSHOT_CASES = new Set(["020", "021", "022", "023", "024", "025", "026"]);
const HEADER_CASES = new Set(["013", "014", "015", "016", "017", "018", "019", "020", "024", "025", "032"]);
const IS_SMOKE = process.argv.includes("--smoke");
const ACTIVE = IS_SMOKE ? SMOKE_CASES : Array.from({ length: EXPECTED_CASES }, (_, i) => String(i + 1).padStart(3, "0"));
const RUN_ID = `api02${IS_SMOKE ? "-smoke" : ""}-${new Date().toISOString().replace(/[-:.]/g, "")}`;
const OUTPUT = path.join(REPORTS, RUN_ID);
const ENVIRONMENT = path.join(os.tmpdir(), `hw06-api02-${crypto.createHash("sha256").update(ROOT).digest("hex").slice(0, 12)}.postman_environment.json`);
let sensitive = [];
let environmentValues = new Map();
let collectionDocument;
let stopSignal = null;
process.on("SIGINT", () => { stopSignal ||= "SIGINT"; });
process.on("SIGTERM", () => { stopSignal ||= "SIGTERM"; });

function fail(message) { throw new Error(message); }
function safePart(value) { return String(value || "single").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "single"; }
function redact(value) {
  let result = String(value ?? "");
  const protectedMetadata = [];
  result = result.replace(/TC-API02-\d{3}|reports\/api02-[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+\.html/g, match => {
    const marker = `__SAFE_METADATA_${protectedMetadata.length}__`;
    protectedMetadata.push(match);
    return marker;
  });
  for (const secret of sensitive.filter(Boolean).sort((a, b) => b.length - a.length)) {
    for (const variant of [secret, encodeURIComponent(secret), JSON.stringify(secret).slice(1, -1)]) result = result.split(variant).join("[REDACTED]");
  }
  result = result.replace(/Bearer\s+[^\s"'<]+/gi, "Bearer [REDACTED]").replace(/[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, "[REDACTED_JWT]");
  return result.replace(/__SAFE_METADATA_(\d+)__/g, (_marker, index) => protectedMetadata[Number(index)] || _marker);
}
function redactObject(value, key = "") {
  const safeMetadata = new Set(["testCaseId", "report", "sourceDataFile", "variant", "mode", "classification", "executionState", "status", "studentId", "name"]);
  if (typeof value === "string") return safeMetadata.has(key) ? value : redact(value);
  if (Array.isArray(value)) return value.map(item => redactObject(item));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactObject(v, k)]));
  return value;
}
function sanitizedException(error) {
  const message = error instanceof Error ? (error.stack || `${error.name}: ${error.message}`) : String(error ?? "Unknown exception");
  return redact(message).slice(0, 2000);
}
function runFixture(command, selector) {
  try {
    execFileSync(process.execPath, [PREPARE, command, ...(selector ? [selector] : [])], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], timeout: 120_000, windowsHide: true });
    return { ok: true };
  } catch (error) { return { ok: false, exitCode: Number.isInteger(error.status) ? error.status : null }; }
}
function requestFromHistory(history) {
  return Array.isArray(history?.execution?.data) ? history.execution.data.at(-1)?.request : null;
}
function headersFromHistory(history) {
  const sent = requestFromHistory(history);
  const headers = sent?.headers;
  if (headers && typeof headers.all === "function") return headers.all().filter(h => h && !h.disabled).map(h => ({ key: String(h.key || ""), value: String(h.value ?? "") }));
  if (Array.isArray(headers)) return headers.filter(h => h && !h.disabled).map(h => ({ key: String(h.key || ""), value: String(h.value ?? "") }));
  return null;
}
function headerMatches(headers, key, value) {
  if (!headers) return false;
  const found = headers.filter(h => h.key.toLowerCase() === key.toLowerCase());
  return found.length === (value === null ? 0 : 1) && (value === null || found[0].value === value);
}
function approvedRows(folder) {
  const source = folder.item[0].event?.find(e => e.listen === "prerequest")?.script?.exec;
  const text = Array.isArray(source) ? source.join("\n") : String(source || "");
  const match = text.match(/var approvedRows=(\[[\s\S]*?\]);var it=/);
  if (!match) fail(`${folder.name}: DDT allowlist not found.`);
  return JSON.parse(match[1]);
}
function readSchedule() {
  if (!Array.isArray(collectionDocument.item) || collectionDocument.item.length !== EXPECTED_CASES) fail("Collection must contain exactly 40 official folders.");
  const seen = new Set();
  const files = new Set();
  const all = [];
  for (const folder of collectionDocument.item) {
    const match = String(folder.name || "").match(/TC-API02-(\d{3})/);
    if (!match) fail("Collection folder missing API02 ID.");
    const number = match[1];
    const id = `TC-API02-${number}`;
    if (seen.has(id)) fail(`Duplicate ${id}.`);
    seen.add(id);
    if (!Array.isArray(folder.item) || folder.item.length !== 1 || !folder.item[0].name.includes("Official test case")) fail(`${id} needs one official request.`);
    const request = folder.item[0].request;
    if (request.method !== "PUT" || !String(request.url).includes("/api/orders/") || !String(request.url).includes("/cancel")) fail(`${id} target request mismatch.`);
    if (!request.header?.some(h => h.key.toLowerCase() === "x-student-id" && h.value === "23120274")) fail(`${id} lacks required student header.`);
    const preSourceRaw = folder.item[0].event?.find(e => e.listen === "prerequest")?.script?.exec;
    const preSource = Array.isArray(preSourceRaw) ? preSourceRaw.join("\n") : String(preSourceRaw || "");
    if (number === "021" && (!preSource.includes('pm.environment.get("api02_id_absent")') || preSource.includes('pm.environment.get("order_TC_API02_021_control")'))) fail("TC-021 must route using the approved absent-ID fixture, never its control order ID.");
    if (number === "026" && (!preSource.includes('var injectionPathId="\' OR \'1\'=\'1"') || preSource.includes('pm.environment.get("order_TC_API02_026_control")'))) fail("TC-026 must route using the approved tautology-like path ID, never its control order ID.");
    if (number === "038") {
      const testSourceRaw = folder.item[0].event?.find(e => e.listen === "test")?.script?.exec;
      const testSource = Array.isArray(testSourceRaw) ? testSourceRaw.join("\n") : String(testSourceRaw || "");
      if (!testSource.includes("cancel transition and data fields=id,user_id,total_amount,shipping_address,created_at,status")) fail("TC-038 Collection oracle checkpoint label is out of sync with the Runner.");
    }
    if (DDT_CASES.has(number)) {
      const ref = String(folder.description || "").match(/DDT file:\s*(data\/TC-API02-\d{3}\.json)/);
      if (!ref) fail(`${id} has no DDT file reference.`);
      const file = path.join(ROOT, ...ref[1].split("/"));
      const rows = JSON.parse(fsSync.readFileSync(file, "utf8"));
      const allow = approvedRows(folder);
      if (!Array.isArray(rows) || rows.length !== allow.length || rows.length === 0) fail(`${id} DDT row count mismatch.`);
      for (const row of rows) {
        if (!row || typeof row.variant !== "string" || !row.variant.trim() || typeof row.targetOrderKey !== "string" || typeof row.resetSelector !== "string") fail(`${id} DDT row missing required fields.`);
        if (!allow.some(a => JSON.stringify(a) === JSON.stringify(row))) fail(`${id}/${row.variant} differs from approved Collection DDT.`);
        if (number === "029" && typeof row.requestBody !== "string") fail(`${id}/${row.variant} raw body must remain a string.`);
        all.push({ testCaseId: id, number, folder, row, variant: row.variant, relativeDataPath: ref[1] });
      }
      if (number === "032" && (rows.length !== 2 || rows.some(row => typeof row.requestBody !== "string") || rows[0].requestBody !== rows[1].requestBody)) fail("TC-032 must retain two variants with identical raw requestBody strings.");
      files.add(ref[1]);
    } else all.push({ testCaseId: id, number, folder, row: null, variant: "single", relativeDataPath: null });
  }
  const expected = new Set(Array.from({ length: EXPECTED_CASES }, (_, i) => `TC-API02-${String(i + 1).padStart(3, "0")}`));
  if (seen.size !== EXPECTED_CASES || [...expected].some(id => !seen.has(id)) || files.size !== DDT_CASES.size || all.length !== EXPECTED_RUNS) fail("Expected 40 IDs, 7 DDT files and 48 execution rows.");
  for (const number of DDT_CASES) if (all.filter(s => s.number === number).length !== JSON.parse(fsSync.readFileSync(path.join(ROOT, "data", `TC-API02-${number}.json`), "utf8")).length) fail(`DDT count mismatch for ${number}.`);
  return all;
}
function requestHeaders(args) {
  const headers = headersFromHistory(args?.history);
  const name = String(args?.item?.name || "");
  const official = name.includes("Official test case");
  let url = "";
  try { url = String(args?.request?.url || ""); } catch { /* URL evidence unavailable */ }
  const sent = requestFromHistory(args?.history);
  const normalizeRawBody = value => {
    if (typeof value === "string") return value;
    if (Buffer.isBuffer(value) || value instanceof Uint8Array) return Buffer.from(value).toString("utf8");
    if (value && typeof value.raw === "string") return value.raw;
    return null;
  };
  const historyBody = normalizeRawBody(sent?.body?.raw ?? sent?.body);
  const eventBody = normalizeRawBody(args?.request?.body?.raw ?? args?.request?.body);
  const rawBody = historyBody ?? eventBody;
  return { method: String(args?.request?.method || "").toUpperCase(), name, url, official, headers, rawBody, rawBodySource: historyBody !== null ? "newman-history" : eventBody !== null ? "newman-request-event" : null, observedAt: Date.now(), responseCode: Number.isInteger(args?.response?.code) ? args.response.code : null, studentHeaderOk: headerMatches(headers, "X-Student-Id", "23120274") };
}
function collectionForRun(spec) {
  const copy = JSON.parse(JSON.stringify(collectionDocument));
  if (spec.number === "032") {
    const folder = copy.item.find(item => String(item.name).startsWith("TC-API02-032"));
    if (!folder) fail("TC-032 Collection folder missing.");
    folder.protocolProfileBehavior = { ...(folder.protocolProfileBehavior || {}), disabledSystemHeaders: { ...(folder.protocolProfileBehavior?.disabledSystemHeaders || {}), "content-type": true } };
  }
  return copy;
}
function runOne(spec, rawReport) {
  const events = { requests: [], assertions: [], scriptErrors: [], requestErrors: [], beforeRequests: [], itemDone: false, attempted: false };
  const options = {
    collection: collectionForRun(spec), environment: ENVIRONMENT, folder: spec.folder.name, iterationCount: 1, iterationData: spec.row ? [spec.row] : undefined,
    workingDir: ROOT, insecureFileRead: false, timeout: 180_000, timeoutRequest: 25_000, timeoutScript: 45_000,
    reporters: ["htmlextra"], reporter: { htmlextra: { export: rawReport, title: `${spec.testCaseId} ${spec.variant}`, browserTitle: "HW06 API02 Newman Report", logs: false, showEnvironmentData: false, showGlobalData: false, skipSensitiveData: true, omitHeaders: true, omitRequestBodies: true, omitResponseBodies: true } },
  };
  return new Promise(resolve => {
    let settled = false;
    const done = (error, summary) => { if (settled) return; settled = true; resolve({ error, summary, events }); };
    try {
      const run = newman.run(options, done);
      run.on("beforeRequest", (_e, a) => { const event = requestHeaders(a); events.beforeRequests.push(event); if (event.official) events.attempted = true; });
      run.on("request", (error, a) => {
        const event = requestHeaders(a); events.requests.push(event);
        if (error) events.requestErrors.push("request-error");
      });
      run.on("item", (_e, a) => { if (String(a?.item?.name || "").includes("Official test case")) events.itemDone = true; });
      run.on("assertion", (error, a) => {
        if (!String(a?.item?.name || "").includes("Official test case")) return;
        const detail = error ? redact(error.message || "Assertion failed") : "";
        const name = String(a.assertion || "assertion");
        const blocked = a.skipped || detail.includes("CHECKPOINT_BLOCKED:") || (error && (name.startsWith("CHECKPOINT") || name.startsWith("ASSUMPTION")));
        events.assertions.push({ name, status: blocked ? "BLOCKED" : error ? "FAIL" : "PASS", detail: a.skipped ? "Checkpoint skipped" : detail });
      });
      run.on("script", error => { if (error) events.scriptErrors.push("collection-script-error"); });
      run.on("exception", () => events.scriptErrors.push("async-script-error"));
      run.on("error", () => done(new Error("Newman run error"), null));
    } catch { done(new Error("Newman could not start"), null); }
  });
}
function resetSelector(spec) {
  if (SNAPSHOT_CASES.has(spec.number)) return null; // Full 53-order snapshot restore for every TC-020..026 run.
  return spec.row?.resetSelector || spec.testCaseId;
}
function minimumCheckpoints(spec) {
  if (["005", "037", "039", "040"].includes(spec.number)) return 3;
  if (["020", "021", "022", "023", "024", "025", "026"].includes(spec.number)) return 2;
  return 1;
}
function summarize(spec, result, reset, report) {
  const ev = result.events;
  const failures = (result.summary?.run?.failures || []).filter(f => !String(f.at || "").startsWith("assertion"));
  const executionIssues = [];
  const checkpointIssues = [];
  if (!reset.ok) executionIssues.push("fixture-reset-failed");
  if (result.error || result.summary?.error) executionIssues.push("newman-execution-error");
  if (ev.scriptErrors.length || failures.length) executionIssues.push("collection-script-error");
  if (ev.requestErrors.length) executionIssues.push("request-error");
  if (!ev.attempted) executionIssues.push("official-request-not-attempted");
  if (!ev.itemDone) executionIssues.push("official-item-not-completed");
  if (ev.assertions.length < minimumCheckpoints(spec)) checkpointIssues.push("checkpoint-evidence-missing");
  if (ev.assertions.some(a => a.status === "BLOCKED")) checkpointIssues.push("checkpoint-blocked");
  const official = ev.requests.filter(r => r.official);
  if (official.length === 0 || official.some(r => !r.headers || !r.studentHeaderOk)) checkpointIssues.push("actual-request-header-history-missing-or-invalid");
  if (ev.requests.length === 0 || ev.requests.some(r => !r.headers || !r.studentHeaderOk)) checkpointIssues.push("support-request-header-history-missing-or-invalid");
  const targetPuts = ev.requests.filter(r => r.method === "PUT" && r.url.includes("/api/orders/") && r.url.includes("/cancel"));
  let pathTestDataMatch = null;
  if (["021", "026"].includes(spec.number)) {
    const route = targetPuts.find(r => r.official);
    let decodedUrl = "";
    try { decodedUrl = decodeURIComponent(route?.url || ""); } catch { /* malformed URL is insufficient evidence */ }
    if (spec.number === "021") {
      const absentId = String(environmentValues instanceof Map ? (environmentValues.get("api02_id_absent") ?? "") : "");
      const fixtureIds = [];
      if (environmentValues instanceof Map) {
        for (const entry of environmentValues) {
          if (Array.isArray(entry) && typeof entry[0] === "string" && entry[0].startsWith("order_")) fixtureIds.push(String(entry[1] ?? ""));
        }
      }
      pathTestDataMatch = Boolean(absentId && decodedUrl.includes(`/api/orders/${absentId}/cancel`) && !fixtureIds.includes(absentId));
    } else {
      pathTestDataMatch = decodedUrl.includes("/api/orders/' OR '1'='1/cancel");
    }
    if (targetPuts.length !== 1 || !pathTestDataMatch) checkpointIssues.push("test-path-id-evidence-missing-or-mismatch");
  }
  const expectedTargetPuts = ["017", "018"].includes(spec.number) ? 2 : 1;
  if (HEADER_CASES.has(spec.number) && targetPuts.length !== expectedTargetPuts) checkpointIssues.push("target-request-history-missing");
  if (targetPuts.length >= 1 && ["013", "014", "015", "016", "017", "018", "019", "020"].includes(spec.number)) {
    const auth = targetPuts[0].headers?.filter(h => h.key.toLowerCase() === "authorization") || [];
    let ok = false;
    if (spec.number === "013") ok = auth.length === 0;
    if (spec.number === "014") ok = auth.length === 1 && auth[0].value === "";
    if (spec.number === "015") ok = auth.length === 1 && auth[0].value === "Bearer";
    if (spec.number === "016") ok = auth.length === 1 && auth[0].value === "Bearer not-a-jwt";
    if (spec.number === "017") ok = auth.length === 1 && auth[0].value === `Bearer ${environmentValues.get("invalid_signature_token_U1")}`;
    if (spec.number === "018") ok = auth.length === 1 && auth[0].value === `Bearer ${environmentValues.get("expired_token_U1")}`;
    if (spec.number === "020") ok = auth.length === 1 && auth[0].value === `Bearer ${environmentValues.get("missing_id_token_U1")}`;
    if (spec.number === "019") ok = auth.length === 1 && auth[0].value === `${spec.row.authorizationScheme} ${environmentValues.get("token_U1")}`;
    if (!ok) checkpointIssues.push("actual-authorization-header-evidence-missing-or-mismatch");
  }
  if (["017", "018"].includes(spec.number) && targetPuts.length === 2) {
    const validAuth = targetPuts[1].headers?.filter(h => h.key.toLowerCase() === "authorization") || [];
    if (validAuth.length !== 1 || validAuth[0].value !== `Bearer ${environmentValues.get("token_U1")}`) checkpointIssues.push("valid-token-counterexample-header-missing-or-mismatch");
  }
  if (spec.number === "024" && targetPuts.length >= 1 && !decodeURIComponent(targetPuts[0].url).includes("999999999999999999999999999999")) checkpointIssues.push("large-path-id-evidence-missing");
  if (spec.number === "025" && targetPuts.length >= 1 && !targetPuts[0].url.includes("/abc%2Fdef/cancel")) checkpointIssues.push("url-encoding-evidence-missing-or-mismatch");
  if (spec.number === "032" && spec.row && targetPuts.length >= 1) {
    if (targetPuts[0].rawBody === null || targetPuts[0].rawBody !== spec.row.requestBody) checkpointIssues.push("actual-raw-body-history-missing-or-mismatch");
    const contentTypes = targetPuts[0].headers?.filter(h => h.key.toLowerCase() === "content-type") || [];
    const ok = spec.row.contentTypeMode === "omit" ? contentTypes.length === 0 : contentTypes.length === 1 && contentTypes[0].value.toLowerCase() === "text/plain";
    if (!ok) checkpointIssues.push("actual-content-type-checkpoint-failed-or-unavailable");
  }
  if (SNAPSHOT_CASES.has(spec.number)) {
    const targetGets = ev.requests.filter(r => r.method === "GET" && /\/api\/orders\//i.test(r.url));
    if (targetGets.length < 53 || targetGets.some(r => !r.headers || !r.studentHeaderOk)) checkpointIssues.push("full-53-order-snapshot-evidence-missing");
  }
  if (spec.number === "037") {
    const concurrentPuts = ev.requests.filter(r => r.method === "PUT" && r.url.includes("/api/orders/") && r.url.includes("/cancel"));
    if (concurrentPuts.length !== 2 || concurrentPuts.some(r => !Number.isInteger(r.responseCode))) checkpointIssues.push("concurrency-two-request-response-history-missing");
    const mainStart = ev.beforeRequests.find(r => r.official && r.method === "PUT" && r.url.includes("/api/orders/") && r.url.includes("/cancel"))?.observedAt;
    const timing = ev.assertions.find(a => a.status === "PASS" && /two cancel responses/.test(a.name));
    const peerStart = Number(timing?.name.match(/peer-start=(\d+)/)?.[1]);
    const peerDone = Number(timing?.name.match(/peer-done=(\d+)/)?.[1]);
    if (!Number.isFinite(mainStart) || !Number.isFinite(peerStart) || !Number.isFinite(peerDone) || !(peerStart < mainStart && mainStart < peerDone)) checkpointIssues.push("concurrency-overlap-evidence-missing");
  }
  if (spec.number === "038") {
    const readback = ev.assertions.some(a => a.status === "PASS" && a.name.startsWith("CHECKPOINT") && /readback/.test(a.name));
    const fieldsOracle = ev.assertions.some(a => a.status === "PASS" && a.name.startsWith("ORACLE") && /fields=id,user_id,total_amount,shipping_address,created_at,status/.test(a.name));
    if (!readback || !fieldsOracle) checkpointIssues.push("tc038-required-business-field-checkpoint-missing");
  }
  const failed = ev.assertions.filter(a => a.status === "FAIL");
  const oracleFailures = failed.filter(a => a.name.startsWith("ORACLE"));
  const assumptionReview = ev.assertions.some(a => a.name.startsWith("ASSUMPTION"));
  const assumptionDifference = ev.assertions.some(a => a.name.startsWith("ASSUMPTION") && a.status === "BLOCKED");
  const unresolvedPolicy = ev.assertions.some(a => a.name.startsWith("TBD"));
  const readbackEvidence = ev.assertions.some(a => a.status === "PASS" && a.name.startsWith("CHECKPOINT") && /readback/i.test(a.name));
  const primaryTargetEvent = ev.requests.find(r => r.official && r.method === "PUT" && r.url.includes("/api/orders/") && r.url.includes("/cancel"));
  const primaryHeaderEvidenceComplete = Boolean(primaryTargetEvent?.headers && primaryTargetEvent.studentHeaderOk);
  const primaryInputEvidenceIssues = new Set(["target-request-history-missing", "test-path-id-evidence-missing-or-mismatch", "actual-authorization-header-evidence-missing-or-mismatch", "valid-token-counterexample-header-missing-or-mismatch", "large-path-id-evidence-missing", "url-encoding-evidence-missing-or-mismatch", "actual-raw-body-history-missing-or-mismatch", "actual-content-type-checkpoint-failed-or-unavailable"]);
  const primaryInputEvidenceComplete = !checkpointIssues.some(issue => primaryInputEvidenceIssues.has(issue));
  const definiteOracleFailure = oracleFailures.length > 0 && readbackEvidence && primaryHeaderEvidenceComplete && primaryInputEvidenceComplete && !executionIssues.includes("fixture-reset-failed");
  let status = definiteOracleFailure ? "FAIL" : executionIssues.length || checkpointIssues.length || assumptionReview || unresolvedPolicy || failed.length ? "BLOCKED" : "PASS";
  let classification = definiteOracleFailure ? "ORACLE_FAILURE_WITH_READBACK_EVIDENCE" : executionIssues.length ? "EXECUTION_ERROR" : assumptionDifference ? "ASSUMPTION_DIFFERENCE_REQUIRES_REVIEW" : assumptionReview ? "ASSUMPTION_REQUIRES_HUMAN_REVIEW" : unresolvedPolicy ? "POLICY_TBD_REQUIRES_REVIEW" : checkpointIssues.length ? "CHECKPOINT_EVIDENCE_INCOMPLETE" : failed.length ? "NON_ORACLE_ASSERTION_REQUIRES_REVIEW" : "NONE";
  if (!report) { checkpointIssues.push("newman-html-report-missing-unsanitized-file-not-retained"); if (status !== "FAIL") { status = "BLOCKED"; classification = "CHECKPOINT_EVIDENCE_INCOMPLETE"; } }
  const requestObservations = targetPuts.map(r => ({ responseCode: r.responseCode, authorization: !r.headers ? "unavailable" : r.headers.some(h => h.key.toLowerCase() === "authorization") ? "present-redacted" : "absent", contentType: !r.headers ? "unavailable" : (r.headers.find(h => h.key.toLowerCase() === "content-type")?.value || "absent"), ...(["021", "026"].includes(spec.number) ? { pathTestDataMatch } : {}), ...(spec.number === "032" ? { rawBodyMatch: r.rawBody !== null && r.rawBody === spec.row?.requestBody, rawBodySource: r.rawBodySource || "unavailable", rawBodyByteLength: r.rawBody === null ? null : Buffer.byteLength(r.rawBody, "utf8"), rawBodySha256: r.rawBody === null ? null : crypto.createHash("sha256").update(Buffer.from(r.rawBody, "utf8")).digest("hex") } : {}) }));
  let concurrencyEvidence = null;
  if (spec.number === "037") {
    const mainStart = ev.beforeRequests.find(r => r.official && r.method === "PUT" && r.url.includes("/api/orders/") && r.url.includes("/cancel"))?.observedAt ?? null;
    const timing = ev.assertions.find(a => /two cancel responses/.test(a.name));
    const peerStart = Number(timing?.name.match(/peer-start=(\d+)/)?.[1]);
    const peerDone = Number(timing?.name.match(/peer-done=(\d+)/)?.[1]);
    concurrencyEvidence = { mainRequestStart: mainStart, peerRequestStart: Number.isFinite(peerStart) ? peerStart : null, peerRequestDone: Number.isFinite(peerDone) ? peerDone : null, overlapProven: Number.isFinite(mainStart) && Number.isFinite(peerStart) && Number.isFinite(peerDone) && peerStart < mainStart && mainStart < peerDone };
  }
  return { testCaseId: spec.testCaseId, variant: spec.variant, sourceDataFile: spec.relativeDataPath, planned: true, attempted: ev.attempted, completed: ev.attempted && ev.itemDone, executionState: ev.itemDone ? "COMPLETED" : ev.attempted ? "ATTEMPTED" : "NOT_ATTEMPTED", status, classification, fixtureReset: reset.ok ? "PASS" : "FAIL", assertionCount: ev.assertions.length, assertions: ev.assertions, actualResult: ev.assertions.map(a => ({ checkpoint: a.name, status: a.status, detail: redact(a.detail || a.status) })), requestObservations, ...(concurrencyEvidence ? { concurrencyEvidence } : {}), executionIssues: [...new Set(executionIssues)], checkpointIssues: [...new Set(checkpointIssues)], headerEvidence: official.map(r => ({ historyAvailable: Boolean(r.headers), studentHeader: r.studentHeaderOk ? "present-correct" : "missing-or-mismatch", authorization: !r.headers ? "unavailable" : r.headers.some(h => h.key.toLowerCase() === "authorization") ? "present-redacted" : "absent" })), requestCount: ev.requests.length, report };
}
function aggregate(results) {
  const groups = new Map(ACTIVE.map(n => [`TC-API02-${n}`, []]));
  for (const r of results) groups.get(r.testCaseId)?.push(r);
  return [...groups].map(([id, runs]) => ({ testCaseId: id, status: runs.some(r => r.status === "FAIL") ? "FAIL" : !runs.length || runs.some(r => r.status === "BLOCKED") ? "BLOCKED" : "PASS", variantCount: runs.length, variants: runs.map(r => r.variant) }));
}
async function sanitizeReport(raw, finalPath) {
  try {
    const html = await fs.readFile(raw, "utf8");
    let clean = redact(html);
    if (sensitive.some(s => s && clean.includes(s))) throw new Error("redaction check failed");
    await fs.writeFile(finalPath, clean, { encoding: "utf8", mode: 0o600, flag: "wx" });
    clean = "";
    await fs.rm(raw, { force: true });
    return true;
  } catch {
    await fs.rm(raw, { force: true }).catch(() => {});
    await fs.rm(finalPath, { force: true }).catch(() => {});
    return false;
  }
}
function htmlIndex(results, caseResults) {
  const esc = x => String(x).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const rows = results.map(r => `<tr><td>${esc(r.testCaseId)}</td><td>${esc(r.variant)}</td><td>${esc(r.status)}</td><td>${esc(r.executionState)}</td><td>${r.report ? `<a href="${esc(path.basename(r.report))}">Newman</a>` : "Report unavailable; unsafe output removed"}</td></tr>`).join("");
  const cases = caseResults.map(r => `<tr><td>${esc(r.testCaseId)}</td><td>${esc(r.status)}</td><td>${r.variantCount}</td></tr>`).join("");
  return `<!doctype html><html lang="vi"><meta charset="utf-8"><title>API02 summary</title><h1>API02 ${IS_SMOKE ? "smoke" : "full"}</h1><h2>Test Case IDs</h2><table><tr><th>ID</th><th>Status</th><th>Variants</th></tr>${cases}</table><h2>Executions</h2><table><tr><th>ID</th><th>Variant</th><th>Status</th><th>Execution</th><th>Report</th></tr>${rows}</table></html>`;
}
function unattempted(spec, reason) { return { testCaseId: spec.testCaseId, variant: spec.variant, sourceDataFile: spec.relativeDataPath, planned: true, attempted: false, completed: false, executionState: "NOT_ATTEMPTED", status: "BLOCKED", classification: "FIXTURE_OR_RUNNER_ERROR", fixtureReset: "NOT RUN", assertionCount: 0, assertions: [], actualResult: [], executionIssues: [reason], checkpointIssues: [], headerEvidence: [], requestCount: 0, report: null }; }
async function main() {
  const startedAt = new Date().toISOString();
  const results = [];
  const globalIssues = [];
  const rawFiles = new Set();
  let setupAttempted = false;
  let setupOk = false;
  let schedule = [];
  if (IS_PREFLIGHT_ONLY) {
    collectionDocument = JSON.parse(await fs.readFile(COLLECTION_PATH, "utf8"));
    const full = readSchedule();
    schedule = IS_SMOKE ? full.filter(s => SMOKE_SET.has(s.number)) : full;
    if (schedule.length !== (IS_SMOKE ? SMOKE_RUNS : EXPECTED_RUNS)) fail("Scheduled execution count mismatch.");
    process.stdout.write(JSON.stringify({ preflightOnly: true, mode: IS_SMOKE ? "smoke" : "full", caseCount: IS_SMOKE ? SMOKE_CASES.length : EXPECTED_CASES, ddtFiles: DDT_CASES.size, plannedExecutions: schedule.length, caseIds: [...new Set(schedule.map(s => s.testCaseId))] }, null, 2) + "\n");
    return;
  }
  try {
    collectionDocument = JSON.parse(await fs.readFile(COLLECTION_PATH, "utf8"));
    const full = readSchedule();
    schedule = IS_SMOKE ? full.filter(s => SMOKE_SET.has(s.number)) : full;
    if (schedule.length !== (IS_SMOKE ? SMOKE_RUNS : EXPECTED_RUNS)) fail("Scheduled execution count mismatch.");
    await fs.mkdir(OUTPUT, { recursive: true, mode: 0o700 });
    setupAttempted = true;
    setupOk = runFixture("setup").ok;
    if (!setupOk) globalIssues.push({ stage: "setup", category: "FIXTURE_ERROR" });
    if (setupOk) {
      const env = JSON.parse(await fs.readFile(ENVIRONMENT, "utf8"));
      environmentValues = new Map((env.values || []).map(entry => [entry.key, entry.value]));
      sensitive = [];
      const collectSensitiveSnapshot = value => {
        if (Array.isArray(value)) value.forEach(collectSensitiveSnapshot);
        else if (value && typeof value === "object") {
          for (const [key, nested] of Object.entries(value)) {
            if (/(email|phone|address|password|token|secret|credential)/i.test(key) && typeof nested === "string") sensitive.push(nested);
            else collectSensitiveSnapshot(nested);
          }
        }
      };
      for (const entry of env.values || []) {
        if (typeof entry.value !== "string") continue;
        if (/(token|password|secret|credential|signing.?key|email|phone|address)/i.test(entry.key || "")) sensitive.push(entry.value);
        if (/snapshot/i.test(entry.key || "")) { try { collectSensitiveSnapshot(JSON.parse(entry.value)); } catch { /* snapshot parsing failure is left for fixture verification */ } }
      }
      const keys = new Set((env.values || []).filter(v => v.enabled).map(v => v.key));
      for (const key of ["baseUrl", "studentId", "token_U1", "token_U2", "token_Admin"]) if (!keys.has(key)) fail("Fixture environment thiếu biến bắt buộc.");
    }
    for (let i = 0; i < schedule.length; i++) {
      if (stopSignal) { globalIssues.push({ stage: "execution", category: "INTERRUPTED", signal: stopSignal }); break; }
      const spec = schedule[i];
      process.stdout.write(`[${i + 1}/${schedule.length}] ${spec.testCaseId} ${spec.variant}\n`);
      if (!setupOk) { results.push(unattempted(spec, "fixture-setup-failed")); continue; }
      const selector = resetSelector(spec);
      const reset = runFixture("reset", selector);
      if (!reset.ok) { const r = unattempted(spec, "fixture-reset-failed"); r.fixtureReset = "FAIL"; results.push(r); continue; }
      const raw = path.join(os.tmpdir(), `hw06-api02-raw-${RUN_ID}-${i}.html`);
      rawFiles.add(raw);
      let execution;
      try { execution = await runOne(spec, raw); } catch { execution = { error: new Error("Newman execution failed"), summary: null, events: { requests: [], assertions: [], scriptErrors: [], requestErrors: [], beforeRequests: [], itemDone: false, attempted: false } }; }
      const dest = path.join(OUTPUT, `${spec.testCaseId}-${safePart(spec.variant)}.html`);
      const reportOk = await sanitizeReport(raw, dest);
      rawFiles.delete(raw);
      const relative = reportOk ? path.relative(ROOT, dest).split(path.sep).join("/") : null;
      results.push(summarize(spec, execution, reset, relative));
    }
  } catch (error) {
    globalIssues.push({ stage: "preflight-or-runner", category: stopSignal ? "INTERRUPTED" : "RUNNER_ERROR", exception: sanitizedException(error) });
  } finally {
    for (const raw of rawFiles) await fs.rm(raw, { force: true }).catch(() => {});
    if (setupAttempted) { if (!runFixture("cleanup").ok) globalIssues.push({ stage: "cleanup", category: "FIXTURE_CLEANUP_FAILED" }); }
    const recorded = new Set(results.map(r => `${r.testCaseId}\0${r.variant}`));
    for (const spec of schedule) if (!recorded.has(`${spec.testCaseId}\0${spec.variant}`)) results.push(unattempted(spec, stopSignal ? "interrupted-before-request" : "not-reached"));
    results.sort((a, b) => a.testCaseId.localeCompare(b.testCaseId) || a.variant.localeCompare(b.variant));
    const count = { PASS: 0, FAIL: 0, BLOCKED: 0 };
    for (const r of results) count[r.status] += 1;
    const cases = aggregate(results);
    const caseCount = { PASS: 0, FAIL: 0, BLOCKED: 0 };
    for (const c of cases) caseCount[c.status] += 1;
    const summary = { project: "HW06 API Testing", studentId: "23120274", sut: "EShop", api: "API02 PUT /api/orders/:id/cancel", mode: IS_SMOKE ? "smoke" : "full", selectedTestCaseIds: ACTIVE.map(n => `TC-API02-${n}`), testCaseCount: ACTIVE.length, plannedExecutionCount: schedule.length || (IS_SMOKE ? SMOKE_RUNS : EXPECTED_RUNS), attemptedExecutionCount: results.filter(r => r.attempted).length, completedExecutionCount: results.filter(r => r.completed).length, executionCounts: count, caseCounts: caseCount, caseResults: cases, startedAt, finishedAt: new Date().toISOString(), globalIssues, results };
    await fs.writeFile(path.join(OUTPUT, "summary.json"), JSON.stringify(redactObject(summary), null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
    await fs.writeFile(path.join(OUTPUT, "index.html"), htmlIndex(results, cases), { encoding: "utf8", mode: 0o600 });
    if (count.BLOCKED || globalIssues.length) process.exitCode = 2; else if (count.FAIL) process.exitCode = 1; else process.exitCode = 0;
    process.stdout.write(`API02 ${IS_SMOKE ? "smoke" : "full"}: ${summary.attemptedExecutionCount}/${summary.plannedExecutionCount} attempted, ${summary.completedExecutionCount} completed; ${count.PASS} PASS, ${count.FAIL} FAIL, ${count.BLOCKED} BLOCKED; reports: ${path.relative(ROOT, OUTPUT).split(path.sep).join("/")}\n`);
  }
}
main().catch(error => { process.stderr.write(`API02 Runner failed: ${sanitizedException(error)}\n`); process.exitCode = 2; });
