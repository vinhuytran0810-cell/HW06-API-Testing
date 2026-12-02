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
const COLLECTION_PATH = path.join(ROOT, "collections", "HW06-API01-PUT-users-me.postman_collection.json");
const DATA_DIR = path.join(ROOT, "data");
const REPORTS_DIR = path.join(ROOT, "reports");
const PREPARE_SCRIPT = path.join(ROOT, "scripts", "prepare-api01-fixtures.mjs");
const EXPECTED_CASES = 55;
const EXPECTED_EXECUTIONS = 83;
const SMOKE_CASE_NUMBERS = ["001", "003", "009", "011", "025", "032", "047", "055"];
const SMOKE_CASE_SET = new Set(SMOKE_CASE_NUMBERS);
const SMOKE_EXECUTIONS = 11;
const IS_SMOKE = process.argv.includes("--smoke");
const ACTIVE_CASE_NUMBERS = IS_SMOKE ? SMOKE_CASE_NUMBERS : Array.from({ length: EXPECTED_CASES }, (_, index) => String(index + 1).padStart(3, "0"));
const DDT_CASES = new Set(["003", "017", "018", "020", "023", "025", "027", "031", "037", "038", "039", "040", "044", "045"]);
const MIN_ASSERTIONS = { "010": 2, "030": 2, "054": 3, "055": 3, "053": 2 };
const HEADER_CHECK_CASES = new Set(["003", "004", "005", "025", "051", "052"]);

const nowTag = new Date().toISOString().replace(/[-:.]/g, "").replace(/Z$/, "Z");
const reportRunId = `api01${IS_SMOKE ? "-smoke" : ""}-${nowTag}`;
const outputDir = path.join(REPORTS_DIR, reportRunId);
const summaryPath = path.join(outputDir, "summary.json");
const environmentPath = path.join(os.tmpdir(), `hw06-api01-${crypto.createHash("sha256").update(ROOT).digest("hex").slice(0, 12)}.postman_environment.json`);
let sensitiveValues = [];
let stopReason = null;

process.on("SIGINT", () => { stopReason ||= "SIGINT"; });
process.on("SIGTERM", () => { stopReason ||= "SIGTERM"; });

function fail(message) {
  throw new Error(message);
}

function safeFilePart(value) {
  return String(value || "single").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "single";
}

function sameApprovedRow(actual, expected) {
  return Object.keys(expected).every((key) =>
    typeof actual[key] === typeof expected[key] && actual[key] === expected[key],
  );
}

function createSchedule(collection) {
  if (!Array.isArray(collection.item) || collection.item.length !== EXPECTED_CASES) {
    fail("Collection must contain exactly 55 official case folders.");
  }

  const schedule = [];
  const seenIds = new Set();
  const seenDataFiles = new Set();

  for (const folder of collection.item) {
    const match = String(folder.name || "").match(/TC-API01-(\d{3})/);
    if (!match) fail("A collection folder has no API01 test case ID.");
    const caseNumber = match[1];
    const testCaseId = `TC-API01-${caseNumber}`;
    if (seenIds.has(testCaseId)) fail(`Duplicate collection folder: ${testCaseId}.`);
    seenIds.add(testCaseId);
    if (!Array.isArray(folder.item) || folder.item.length !== 1) {
      fail(`${testCaseId} must have exactly one official request item.`);
    }
    if (!folder.item[0].name?.includes("Official test case")) {
      fail(`${testCaseId} official request item is missing.`);
    }

    if (DDT_CASES.has(caseNumber)) {
      const descriptionMatch = String(folder.description || "").match(/DDT file:\s*(data\/TC-API01-\d{3}\.json)/);
      if (!descriptionMatch) fail(`${testCaseId} is missing its DDT source reference.`);
      const relativeDataPath = descriptionMatch[1];
      const absoluteDataPath = path.join(ROOT, relativeDataPath);
      const rows = JSON.parse(awaitRead(absoluteDataPath));
      const prerequest = folder.item[0].event?.find((event) => event.listen === "prerequest")?.script?.exec?.join("\n") || "";
      const approvedMatch = prerequest.match(/var approvedRows=(\[[\s\S]*?\]);var actualRow=/);
      if (!approvedMatch) fail(`${testCaseId} has no Collection-side DDT allowlist.`);
      const approvedRows = JSON.parse(approvedMatch[1]);
      if (!Array.isArray(rows) || rows.length === 0 || rows.length !== approvedRows.length) {
        fail(`${testCaseId} DDT row count does not match the Collection allowlist.`);
      }
      const variants = new Set();
      for (const row of rows) {
        if (!row || typeof row.variant !== "string" || !row.variant.trim()) {
          fail(`${testCaseId} contains a missing or invalid DDT variant.`);
        }
        if (variants.has(row.variant)) fail(`${testCaseId} contains a duplicate DDT variant.`);
        variants.add(row.variant);
        if (typeof row.requestBody !== "string" || row.requestBody.length === 0) {
          fail(`${testCaseId}/${row.variant} is missing raw requestBody data.`);
        }
        if (!approvedRows.some((approved) => sameApprovedRow(row, approved))) {
          fail(`${testCaseId}/${row.variant} does not match an approved DDT row.`);
        }
        if (caseNumber === "003" && !["omit", "empty", "bearer-empty"].includes(row.authorizationMode)) {
          fail(`${testCaseId}/${row.variant} has invalid authorizationMode data.`);
        }
        if (caseNumber === "025" && !["omit", "text-plain"].includes(row.contentTypeMode)) {
          fail(`${testCaseId}/${row.variant} has invalid contentTypeMode data.`);
        }
        schedule.push({ testCaseId, caseNumber, folder, row, variant: row.variant, relativeDataPath });
      }
      seenDataFiles.add(relativeDataPath);
    } else {
      schedule.push({ testCaseId, caseNumber, folder, row: null, variant: "single", relativeDataPath: null });
    }
  }

  const expectedIds = new Set(Array.from({ length: EXPECTED_CASES }, (_, index) => `TC-API01-${String(index + 1).padStart(3, "0")}`));
  if (seenIds.size !== expectedIds.size || [...expectedIds].some((id) => !seenIds.has(id))) {
    fail("Collection test case IDs are incomplete or outside TC-API01-001..055.");
  }
  if (seenDataFiles.size !== DDT_CASES.size || schedule.length !== EXPECTED_EXECUTIONS) {
    fail("DDT files or planned execution count do not match the accepted 55/83 plan.");
  }
  return schedule;
}

function awaitRead(file) {
  // Read is kept synchronous here so the full schedule is validated before fixture setup.
  return fsSync.readFileSync(file, "utf8");
}


function runFixtureCommand(command) {
  try {
    execFileSync(process.execPath, [PREPARE_SCRIPT, command], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 120_000,
      windowsHide: true,
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, exitCode: Number.isInteger(error.status) ? error.status : null };
  }
}

function normalizeHeaders(headers) {
  if (headers && typeof headers.all === "function") {
    return headers.all().filter((header) => header && header.disabled !== true).map((header) => ({
      key: String(header.key || ""),
      value: String(header.value ?? ""),
    }));
  }
  if (Array.isArray(headers)) {
    return headers.filter((header) => header && header.disabled !== true).map((header) => ({
      key: String(header.key || ""),
      value: String(header.value ?? ""),
    }));
  }
  if (headers && typeof headers === "object" && !Array.isArray(headers)) {
    return Object.entries(headers).map(([key, value]) => ({ key, value: String(value ?? "") }));
  }
  return null;
}

function actualHeaders(request, history) {
  // Newman history contains the request options observed by postman-request,
  // including headers added by the runtime immediately before transport.
  const historyEntries = history?.execution?.data;
  const sentRequest = Array.isArray(historyEntries) ? historyEntries.at(-1)?.request : null;
  // A Collection SDK request is only the declaration. Without transport history
  // there is no evidence about the headers actually sent.
  return sentRequest ? normalizeHeaders(sentRequest.headers) : null;
}

function headersByName(headers, name) {
  if (!headers) return [];
  return headers.filter((header) => header.key.toLowerCase() === name.toLowerCase());
}

function checkPrimaryHeaders(spec, request, history) {
  const result = [];
  const headers = actualHeaders(request, history);
  if (!headers) return [{ name: "actual-request-headers", ok: false, observed: "unavailable" }];
  const idHeaders = headersByName(headers, "X-Student-Id");
  result.push({
    name: "X-Student-Id",
    ok: idHeaders.length === 1 && idHeaders[0].value === "23120274",
    observed: idHeaders.length === 1 && idHeaders[0].value === "23120274" ? "present-correct" : idHeaders.length === 0 ? "absent" : "present-mismatch",
  });

  if (spec.caseNumber === "025") {
    const contentTypes = headersByName(headers, "Content-Type");
    const expected = spec.row.contentTypeMode;
    const ok = expected === "omit"
      ? contentTypes.length === 0
      : contentTypes.length === 1 && contentTypes[0].value.toLowerCase() === "text/plain";
    result.push({
      name: "TC-025 actual Content-Type",
      ok,
      observed: contentTypes.length === 0 ? "absent" : contentTypes.length === 1 && contentTypes[0].value.toLowerCase() === "text/plain" ? "text-plain" : "present-other",
      expected: expected === "omit" ? "absent" : "text/plain",
    });
  }

  if (spec.caseNumber === "003") {
    const auth = headersByName(headers, "Authorization");
    const mode = spec.row.authorizationMode;
    const expected = mode === "omit" ? "absent" : mode === "empty" ? "empty" : "Bearer";
    const ok = mode === "omit"
      ? auth.length === 0
      : mode === "empty"
        ? auth.length === 1 && auth[0].value === ""
        : auth.length === 1 && auth[0].value === "Bearer";
    result.push({
      name: "TC-003 actual Authorization",
      ok,
      observed: auth.length === 0 ? "absent" : auth.length > 1 ? "multiple" : auth[0].value === "" ? "present-empty" : auth[0].value === "Bearer" ? "bearer-scheme-only" : "present-other",
      expected,
    });
  }

  if (["004", "005", "051", "052"].includes(spec.caseNumber)) {
    const auth = headersByName(headers, "Authorization");
    const expectedScheme = spec.caseNumber === "051" ? "Basic" : "Bearer";
    const ok = auth.length === 1 && auth[0].value.startsWith(`${expectedScheme} `) && auth[0].value.length > expectedScheme.length + 1;
    result.push({ name: `${spec.testCaseId} actual Authorization scheme`, ok, observed: auth.length === 0 ? "absent" : auth.length > 1 ? "multiple" : (auth[0].value.split(/\s+/, 1)[0] || "empty") === expectedScheme ? "scheme-correct" : "scheme-mismatch", expected: expectedScheme });
  }
  return result;
}

function collectionForRun(spec) {
  const collection = JSON.parse(JSON.stringify(collectionDocument));
  if (spec.caseNumber === "025") {
    const folder = collection.item.find((item) => String(item.name || "").includes("TC-API01-025"));
    if (!folder) fail("TC-025 folder is missing from the run collection.");
    const behavior = folder.protocolProfileBehavior || {};
    folder.protocolProfileBehavior = {
      ...behavior,
      disabledSystemHeaders: { ...(behavior.disabledSystemHeaders || {}), "content-type": true },
    };
  }
  return collection;
}

function runNewman(spec, reportPath) {
  const headerChecks = [];
  const requestEvents = [];
  const scriptErrors = [];
  const requestErrors = [];
  const assertionEvents = [];
  let officialRequestStarted = false;
  let officialItemCompleted = false;

  const options = {
    collection: collectionForRun(spec),
    environment: environmentPath,
    folder: spec.folder.name,
    iterationCount: 1,
    workingDir: ROOT,
    insecureFileRead: false,
    timeout: 120_000,
    timeoutRequest: 15_000,
    timeoutScript: 30_000,
    reporters: ["htmlextra"],
    reporter: {
      htmlextra: {
        export: reportPath,
        title: `${spec.testCaseId} ${spec.variant}`,
        browserTitle: "HW06 API01 Newman Report",
        logs: false,
        showEnvironmentData: false,
        showGlobalData: false,
        skipSensitiveData: true,
        omitHeaders: true,
        omitRequestBodies: true,
        omitResponseBodies: true,
      },
    },
  };
  if (spec.row) options.iterationData = [spec.row];

  return new Promise((resolve) => {
    let callbackHandled = false;
    const complete = (error, summary) => {
      if (callbackHandled) return;
      callbackHandled = true;
      resolve({ error, summary, headerChecks, requestEvents, assertionEvents, scriptErrors, requestErrors,
        attempted: officialRequestStarted, completed: officialRequestStarted && officialItemCompleted });
    };
    try {
      const run = newman.run(options, complete);
      run.on("beforeRequest", (_error, args) => {
        if (String(args?.item?.name || "").includes("Official test case")) officialRequestStarted = true;
      });
      run.on("item", (_error, args) => {
        if (String(args?.item?.name || "").includes("Official test case")) officialItemCompleted = true;
      });
      run.on("assertion", (error, args) => {
        if (!String(args?.item?.name || "").includes("Official test case")) return;
        const skipped = Boolean(args?.skipped);
        const status = skipped ? "BLOCKED" : error ? "FAIL" : "PASS";
        const details = skipped ? "Checkpoint skipped." : error ? redactString(error.message || args?.error?.message || "Assertion failed.") : "";
        assertionEvents.push({ name: String(args?.assertion || "unnamed assertion"), status, actualResult: details });
      });
      run.on("request", (error, args) => {
        const request = args?.request;
        const method = String(request?.method || "").toUpperCase();
        const headers = actualHeaders(request, args?.history);
        const studentHeaders = headersByName(headers, "X-Student-Id");
        requestEvents.push({ method, official: String(args?.item?.name || "").includes("Official test case"), headersAvailable: Boolean(headers), studentHeaderOk: studentHeaders.length === 1 && studentHeaders[0].value === "23120274" });
        if (error) requestErrors.push("request-error");
        if (method === "GET" && args?.response && !(args.response.code >= 200 && args.response.code < 300)) {
          requestErrors.push("verification-get-http-error");
        }
        const officialName = String(args?.item?.name || "");
        if (method === "PUT" && officialName.includes("Official test case") && HEADER_CHECK_CASES.has(spec.caseNumber)) {
          headerChecks.push(...checkPrimaryHeaders(spec, request, args?.history));
        }
      });
      run.on("script", (error, args) => {
        if (error) scriptErrors.push(`${args?.event?.listen || "unknown"}-script-error`);
      });
      run.on("exception", () => scriptErrors.push("asynchronous-script-error"));
      run.on("error", () => complete(new Error("Newman run error"), null));
    } catch {
      complete(new Error("Newman could not start"), null);
    }
  });
}

function summarize(spec, runResult, reportRelativePath, fixtureReset) {
  const summary = runResult.summary;
  const executions = summary?.run?.executions || [];
  const assertions = runResult.assertionEvents || [];
  const failedAssertions = assertions.filter((assertion) => assertion.status === "FAIL");
  const skippedAssertions = assertions.filter((assertion) => assertion.status === "BLOCKED");
  const scriptFailures = (summary?.run?.failures || []).filter((failure) => !String(failure.at || "").startsWith("assertion"));
  const minAssertions = Math.max(MIN_ASSERTIONS[spec.caseNumber] || 1, spec.row ? 2 : 1);
  const checkpointShortfall = assertions.length < minAssertions;
  const executionIssues = [];
  const checkpointIssues = [];
  if (!fixtureReset.ok) executionIssues.push("fixture-reset-failed");
  if (runResult.error || summary?.error) executionIssues.push("newman-run-error");
  if (scriptFailures.length || runResult.scriptErrors.length) executionIssues.push("collection-script-error");
  if (runResult.requestErrors.length) executionIssues.push("request-or-verification-error");
  if (!runResult.attempted || executions.length === 0) executionIssues.push("official-request-not-attempted");
  if (checkpointShortfall) checkpointIssues.push("checkpoint-missing");
  if (skippedAssertions.length) checkpointIssues.push("skipped-checkpoint");
  const officialEvents = runResult.requestEvents.filter((event) => event.official);
  if (officialEvents.length === 0 || officialEvents.some((event) => !event.headersAvailable || !event.studentHeaderOk)) {
    checkpointIssues.push("actual-request-header-evidence-missing-or-invalid");
  }
  const failedHeaderChecks = runResult.headerChecks.filter((check) => !check.ok);
  if (HEADER_CHECK_CASES.has(spec.caseNumber) && runResult.headerChecks.length === 0) {
    checkpointIssues.push("target-header-evidence-missing");
  }
  if (failedHeaderChecks.length) checkpointIssues.push("target-header-check-failed-or-unavailable");
  if (spec.caseNumber === "032") checkpointIssues.push("ui-render-evidence-not-available");

  const assumedOracle = /\[Giả định kiểm thử|TBD/i.test(String(spec.folder.description || ""));
  let status;
  let classification;
  if (executionIssues.length || checkpointIssues.length) {
    status = "BLOCKED";
    classification = executionIssues.length ? "EXECUTION_ERROR" : "CHECKPOINT_COLLECTION_INCOMPLETE";
  } else if (failedAssertions.length && assumedOracle) {
    status = "BLOCKED";
    classification = "ASSUMPTION_DIFFERENCE_REQUIRES_REVIEW";
  } else if (failedAssertions.length) {
    status = "FAIL";
    classification = "SUT_ORACLE_MISMATCH_NOT_A_CONFIRMED_BUG";
  } else {
    status = "PASS";
    classification = "NONE";
  }

  const checkpoints = assertions.map((assertion) => ({
    name: String(assertion.name || "unnamed assertion"),
    status: assertion.status,
    actualResult: redactString(assertion.actualResult || assertion.status),
  }));
  if (spec.caseNumber === "032") {
    checkpoints.push({ name: "SEC-04 UI render observation", status: "BLOCKED", reason: "No UI observation is produced by API execution." });
  }

  return {
    testCaseId: spec.testCaseId,
    variant: spec.variant,
    sourceDataFile: spec.relativeDataPath,
    planned: true,
    executionState: runResult.completed ? "COMPLETED" : runResult.attempted ? "ATTEMPTED" : "NOT_ATTEMPTED",
    attempted: Boolean(runResult.attempted),
    completed: Boolean(runResult.completed),
    status,
    classification,
    fixtureReset: fixtureReset.ok ? "PASS" : "FAIL",
    assertionCount: assertions.length,
    failedAssertions: failedAssertions.map((assertion) => String(assertion.name || "unnamed assertion")),
    skippedAssertions: skippedAssertions.map((assertion) => String(assertion.name || "unnamed assertion")),
    actualResult: assertions.map((assertion) => ({
      checkpoint: String(assertion.name || "unnamed assertion"),
      status: assertion.status,
      detail: redactString(assertion.actualResult || assertion.status),
    })),
    checkpoints,
    headerChecks: runResult.headerChecks,
    requestEventCount: runResult.requestEvents.length,
    executionIssues: [...new Set(executionIssues)],
    checkpointIssues: [...new Set(checkpointIssues)],
    oracleIssues: failedAssertions.length ? [assumedOracle ? "assumption-difference-requires-review" : "assertion-oracle-mismatch"] : [],
    report: reportRelativePath,
  };
}

function aggregateCases(results) {
  const groups = new Map();
  for (const caseNumber of ACTIVE_CASE_NUMBERS) groups.set("TC-API01-" + caseNumber, []);
  for (const result of results) { if (!groups.has(result.testCaseId)) groups.set(result.testCaseId, []); groups.get(result.testCaseId).push(result); }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([testCaseId, variants]) => ({
    testCaseId, status: variants.some((result) => result.status === "FAIL") ? "FAIL" : variants.length === 0 || variants.some((result) => result.status === "BLOCKED") ? "BLOCKED" : "PASS",
    variantCount: variants.length, variants: variants.map((result) => result.variant),
  }));
}
function writeHtmlIndex(results, targetPath) {
  const rows = results.map((r) => "<tr><td>"+escapeHtml(r.testCaseId)+"</td><td>"+escapeHtml(r.variant)+"</td><td>"+escapeHtml(r.status)+"</td><td>"+escapeHtml(r.classification)+"</td><td>"+escapeHtml(r.executionState)+"</td><td>"+(r.report?"<a href=\""+escapeHtml(path.basename(r.report))+"\">Newman report</a>":r.executionState==="COMPLETED"?"Report unavailable; unsanitized output not retained":"No Newman request was run")+"</td></tr>").join("\n");
  const caseRows = aggregateCases(results).map((r) => "<tr><td>"+escapeHtml(r.testCaseId)+"</td><td>"+escapeHtml(r.status)+"</td><td>"+r.variantCount+"</td><td>"+escapeHtml(r.variants.join(", "))+"</td></tr>").join("\n");
  const html = "<!doctype html><html lang=\"vi\"><meta charset=\"utf-8\"><title>HW06 API01 summary</title><h1>API01 "+(IS_SMOKE?"smoke":"full")+" run summary</h1><h2>"+ACTIVE_CASE_NUMBERS.length+" Test Case ID</h2><table><thead><tr><th>ID</th><th>Status</th><th>Variant count</th><th>Variants</th></tr></thead><tbody>"+caseRows+"</tbody></table><h2>Scheduled executions</h2><table><thead><tr><th>ID</th><th>Variant</th><th>Status</th><th>Classification</th><th>Execution state</th><th>Report</th></tr></thead><tbody>"+rows+"</tbody></table></html>";
  return fs.writeFile(targetPath, html, { encoding: "utf8", mode: 0o600 });
}
function sensitiveVariants() {
  const variants = new Set();
  for (const secret of sensitiveValues) {
    if (!secret) continue;
    variants.add(secret);
    variants.add(encodeURIComponent(secret));
    variants.add(secret.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\"/g,"&quot;").replace(/'/g,"&#39;"));
    variants.add(JSON.stringify(secret).slice(1,-1));
  }
  return [...variants].filter(Boolean).sort((a,b)=>b.length-a.length);
}
function redactString(value) {
  let output = String(value);
  for (const secret of sensitiveVariants()) output=output.split(secret).join("[REDACTED]");
  return output;
}
function redactObject(value) {
  if (typeof value === "string") return redactString(value);
  if (Array.isArray(value)) return value.map(redactObject);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key,item])=>[redactString(key),redactObject(item)]));
  return value;
}
async function redactHtmlReport(reportPath) {
  try {
    const html = await fs.readFile(reportPath, "utf8");
    const cleaned = redactString(html);
    if (sensitiveVariants().some((secret) => cleaned.includes(secret))) throw new Error("Sensitive value remains in report.");
    await fs.writeFile(reportPath, cleaned, { encoding: "utf8", mode: 0o600 });
  } catch (error) {
    await fs.rm(reportPath, { force: true });
    throw error;
  }
}
function makeUnattemptedResult(spec, reason, classification="NOT_ATTEMPTED") {
  return {testCaseId:spec.testCaseId,variant:spec.variant,sourceDataFile:spec.relativeDataPath,planned:true,executionState:"NOT_ATTEMPTED",attempted:false,completed:false,status:"BLOCKED",classification,fixtureReset:"NOT RUN",assertionCount:0,failedAssertions:[],skippedAssertions:[],checkpoints:[],headerChecks:[],requestEventCount:0,executionIssues:[reason],checkpointIssues:[],oracleIssues:[],report:null};
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[character]);
}

async function main() {
  await fs.mkdir(outputDir, { recursive: true, mode: 0o700 });
  const startedAt = new Date().toISOString();
  const results = [];
  const globalIssues = [];
  const pendingRawReports = new Set();
  let schedule = [];
  let setupAttempted = false;
  let setupSucceeded = false;

  try {
    collectionDocument = JSON.parse(await fs.readFile(COLLECTION_PATH, "utf8"));
    const fullSchedule = createSchedule(collectionDocument);
    schedule = IS_SMOKE ? fullSchedule.filter((spec) => SMOKE_CASE_SET.has(spec.caseNumber)) : fullSchedule;
    if (IS_SMOKE && schedule.length !== SMOKE_EXECUTIONS) fail("Smoke scope must contain exactly 11 scheduled executions.");
    setupAttempted = true;
    const setup = runFixtureCommand("setup");
    setupSucceeded = setup.ok;
    if (!setup.ok) globalIssues.push({ stage: "setup", category: "FIXTURE_ERROR", exitCode: setup.exitCode });
    if (setupSucceeded) {
      await fs.access(environmentPath);
      const environment = JSON.parse(await fs.readFile(environmentPath, "utf8"));
      sensitiveValues = (environment.values || []).filter((entry) => /(token|password|secret|signing.?key|credential)/i.test(entry.key || "") && typeof entry.value === "string").map((entry) => entry.value);
      const names = new Set((environment.values || []).filter((value) => value.enabled).map((value) => value.key));
      for (const required of ["baseUrl", "studentId", "token_U1", "token_U2", "snapshot_U1", "snapshot_U2"]) if (!names.has(required)) fail("Fixture environment is missing a required variable.");
    }

    for (let index = 0; index < schedule.length; index += 1) {
      if (stopReason) { globalIssues.push({ stage: "execution", category: "INTERRUPTED", signal: stopReason }); break; }
      const spec = schedule[index];
      const reportPath = path.join(outputDir, spec.testCaseId + "-" + safeFilePart(spec.variant) + ".html");
      const rawReportPath = path.join(os.tmpdir(), "hw06-api01-raw-" + reportRunId + "-" + index + ".html");
      const reportRelativePath = path.relative(ROOT, reportPath).split(path.sep).join("/");
      process.stdout.write("[" + (index + 1) + "/" + schedule.length + "] " + spec.testCaseId + "\n");

      if (!setupSucceeded) { results.push(makeUnattemptedResult(spec, "fixture-setup-failed", "FIXTURE_SETUP_FAILED")); continue; }
      const fixtureReset = runFixtureCommand("reset");
      if (!fixtureReset.ok) {
        const blocked = makeUnattemptedResult(spec, "fixture-reset-failed", "FIXTURE_RESET_FAILED");
        blocked.fixtureReset = "FAIL"; results.push(blocked); continue;
      }

      let newmanResult;
      try { newmanResult = await runNewman(spec, rawReportPath); }
      catch { newmanResult = { error: new Error("Newman execution failed"), summary: null, headerChecks: [], requestEvents: [], scriptErrors: [], requestErrors: [], attempted: false, completed: false }; }
      let reportExists = false;
      try {
        pendingRawReports.add(rawReportPath);
        await redactHtmlReport(rawReportPath);
        await fs.copyFile(rawReportPath, reportPath, fsSync.constants.COPYFILE_EXCL);
        await redactHtmlReport(reportPath);
        await fs.rm(rawReportPath, { force: true });
        pendingRawReports.delete(rawReportPath);
        reportExists = true;
      } catch {
        await fs.rm(reportPath, { force: true }).catch(() => {});
        /* absent, unreadable, or unsanitizable report is not retained */
      }
      const result = summarize(spec, newmanResult, reportExists ? reportRelativePath : null, fixtureReset);
      if (!reportExists) { result.status = "BLOCKED"; result.classification = "CHECKPOINT_COLLECTION_INCOMPLETE"; result.checkpointIssues.push("newman-html-report-missing"); }
      results.push(result);
    }
  } catch {
    globalIssues.push({ stage: "preflight-or-runner", category: stopReason ? "INTERRUPTED" : "RUNNER_ERROR", signal: stopReason });
  } finally {
    for (const rawReportPath of pendingRawReports) await fs.rm(rawReportPath, { force: true }).catch(() => {});
    if (setupAttempted) {
      const cleanup = runFixtureCommand("cleanup");
      if (!cleanup.ok) globalIssues.push({ stage: "cleanup", category: "FIXTURE_CLEANUP_FAILED", exitCode: cleanup.exitCode });
    }

    const recorded = new Set(results.map((result) => result.testCaseId + "\u0000" + result.variant));
    for (const spec of schedule) {
      const key = spec.testCaseId + "\u0000" + spec.variant;
      if (!recorded.has(key)) results.push(makeUnattemptedResult(spec, stopReason ? "runner-interrupted-before-request" : "runner-did-not-reach-scheduled-execution", stopReason ? "INTERRUPTED_NOT_ATTEMPTED" : "RUNNER_ERROR_NOT_ATTEMPTED"));
    }
    results.sort((a,b) => a.testCaseId.localeCompare(b.testCaseId) || a.variant.localeCompare(b.variant));

    const counts = { PASS: 0, FAIL: 0, BLOCKED: 0 };
    for (const result of results) counts[result.status] = (counts[result.status] || 0) + 1;
    const caseResults = aggregateCases(results);
    const caseCounts = { PASS: 0, FAIL: 0, BLOCKED: 0 };
    for (const result of caseResults) caseCounts[result.status] += 1;
    const attemptedExecutionCount = results.filter((result) => result.attempted).length;
    const completedExecutionCount = results.filter((result) => result.completed).length;
    const summary = {
      project: "HW06 API Testing", studentId: "23120274", sut: "EShop", mode: IS_SMOKE ? "smoke" : "full",
      selectedTestCaseIds: ACTIVE_CASE_NUMBERS.map((number) => "TC-API01-" + number),
      testCaseCount: ACTIVE_CASE_NUMBERS.length,
      plannedExecutionCount: schedule.length || (IS_SMOKE ? SMOKE_EXECUTIONS : EXPECTED_EXECUTIONS),
      attemptedExecutionCount, completedExecutionCount,
      executionCounts: counts, caseCounts, caseResults,
      startedAt, finishedAt: new Date().toISOString(), globalIssues, results,
    };
    try {
      await fs.writeFile(summaryPath, JSON.stringify(redactObject(summary), null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
      await writeHtmlIndex(results, path.join(outputDir, "index.html"));
      await redactHtmlReport(path.join(outputDir, "index.html"));
    } catch { globalIssues.push({ stage: "report-write", category: "SUMMARY_WRITE_FAILED" }); }

    if (counts.BLOCKED > 0 || globalIssues.length) process.exitCode = 2;
    else if (counts.FAIL > 0 || caseCounts.FAIL > 0) process.exitCode = 1;
    else process.exitCode = 0;
    const plannedCount = schedule.length || (IS_SMOKE ? SMOKE_EXECUTIONS : EXPECTED_EXECUTIONS);
    process.stdout.write("API01 " + (IS_SMOKE ? "smoke" : "full") + ": " + attemptedExecutionCount + "/" + plannedCount + " attempted, " + completedExecutionCount + " completed; executions " + counts.PASS + " PASS, " + counts.FAIL + " FAIL, " + counts.BLOCKED + " BLOCKED; cases " + caseCounts.PASS + " PASS, " + caseCounts.FAIL + " FAIL, " + caseCounts.BLOCKED + " BLOCKED. Reports: " + path.relative(ROOT, outputDir).split(path.sep).join("/") + "\n");
  }
}

let collectionDocument;
main().catch(() => {
  process.stderr.write("API01 runner failed; see sanitized execution summary if it was created.\n");
  process.exitCode = 2;
});
