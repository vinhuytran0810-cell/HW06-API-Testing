#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPORTS_DIR = path.join(ROOT, "reports");
const SUITES = [
  { api: "API01", prefix: "api01-", command: "test:api01", cases: 55, executions: 83 },
  { api: "API02", prefix: "api02-", command: "test:api02", cases: 40, executions: 48 },
  { api: "API03", prefix: "api03-", command: "test:api03", cases: 40, executions: 54 },
];
const EXPECTED_CASES = SUITES.reduce((sum, suite) => sum + suite.cases, 0);
const EXPECTED_EXECUTIONS = SUITES.reduce((sum, suite) => sum + suite.executions, 0);
const STATUSES = ["PASS", "FAIL", "BLOCKED"];
const EXPECTED_SUT_SHA = "85af3ba875c88283615e22cb108f13e2fccaf0e9";
const discoveredReportDirs = [];

function blankCounts() {
  return { PASS: 0, FAIL: 0, BLOCKED: 0 };
}

function fail(message) {
  const error = new Error(message);
  error.isCiSetupError = true;
  throw error;
}

async function reportDirectories(prefix) {
  try {
    const entries = await fs.readdir(REPORTS_DIR, { withFileTypes: true });
    return new Set(entries.filter((entry) => entry.isDirectory() && entry.name.startsWith(prefix)).map((entry) => entry.name));
  } catch (error) {
    if (error.code === "ENOENT") return new Set();
    throw error;
  }
}

function runNpmScript(command) {
  return new Promise((resolve) => {
    const npm = process.platform === "win32" ? "npm.cmd" : "npm";
    const child = spawn(npm, ["run", command], {
      cwd: ROOT,
      stdio: "inherit",
      shell: process.platform === "win32",
      windowsHide: true,
    });
    child.once("error", (error) => resolve({ exitCode: null, signal: null, spawnError: error.message }));
    child.once("close", (exitCode, signal) => resolve({ exitCode, signal, spawnError: null }));
  });
}

async function readSummary(reportDir) {
  if (!reportDir) return null;
  try {
    return JSON.parse(await fs.readFile(path.join(reportDir, "summary.json"), "utf8"));
  } catch {
    return null;
  }
}

function countByStatus(rows) {
  const counts = blankCounts();
  for (const row of rows) {
    if (STATUSES.includes(row?.status)) counts[row.status] += 1;
  }
  return counts;
}

function countsMatch(actual, reported) {
  return STATUSES.every((status) => actual[status] === Number(reported?.[status] ?? 0));
}

function expectedCaseIds(suite) {
  return Array.from({ length: suite.cases }, (_, index) => `${suite.api.replace("API", "TC-API")}-${String(index + 1).padStart(3, "0")}`);
}

function summarizeRows(suite, summary) {
  const results = Array.isArray(summary?.results) ? summary.results : [];
  const caseResults = Array.isArray(summary?.caseResults) ? summary.caseResults : [];
  const executionCounts = countByStatus(results);
  const caseCounts = countByStatus(caseResults);
  const expectedIds = expectedCaseIds(suite);
  const idSet = new Set(expectedIds);
  const observedIds = new Set(caseResults.map((row) => row?.testCaseId));
  const missingCaseIds = expectedIds.filter((id) => !observedIds.has(id));
  const unexpectedCaseIds = caseResults.map((row) => row?.testCaseId).filter((id) => !idSet.has(id));
  const executionKeys = new Set();
  const executionStatusByCase = new Map();
  let duplicateExecutionCount = 0;
  let invalidStatusCount = 0;
  for (const row of results) {
    if (!STATUSES.includes(row?.status)) invalidStatusCount += 1;
    if (!executionStatusByCase.has(row?.testCaseId)) executionStatusByCase.set(row?.testCaseId, []);
    executionStatusByCase.get(row?.testCaseId).push(row?.status);
    const key = `${row?.testCaseId}\0${row?.variant}`;
    if (executionKeys.has(key)) duplicateExecutionCount += 1;
    executionKeys.add(key);
  }

  const globalIssues = Array.isArray(summary?.globalIssues) ? summary.globalIssues : [];
  const executionIssueRows = results.filter((row) => Array.isArray(row?.executionIssues) && row.executionIssues.length > 0);
  const fixtureFailureRows = results.filter((row) => row?.fixtureReset === "FAIL");
  const checkpointIssueRows = results.filter((row) =>
    (Array.isArray(row?.checkpointIssues) && row.checkpointIssues.length > 0) ||
    (row?.status === "BLOCKED" && /CHECKPOINT/.test(String(row?.classification || ""))) ||
    !row?.report,
  );
  const incompleteRows = results.filter((row) => row?.attempted !== true || row?.completed !== true);
  const policyBlockedRows = results.filter((row) => row?.status === "BLOCKED" && /POLICY|ASSUMPTION/.test(String(row?.classification || "")));
  const oracleFailRows = results.filter((row) => row?.status === "FAIL");
  const missingExecutionCount = Math.max(0, suite.executions - results.length);

  const validationIssues = [];
  if (summary?.testCaseCount !== suite.cases) validationIssues.push(`testCaseCount=${summary?.testCaseCount ?? "missing"}, expected ${suite.cases}`);
  if (summary?.plannedExecutionCount !== suite.executions) validationIssues.push(`plannedExecutionCount=${summary?.plannedExecutionCount ?? "missing"}, expected ${suite.executions}`);
  if (caseResults.length !== suite.cases) validationIssues.push(`caseResults=${caseResults.length}, expected ${suite.cases}`);
  if (results.length !== suite.executions) validationIssues.push(`results=${results.length}, expected ${suite.executions}`);
  if (missingCaseIds.length) validationIssues.push(`missing case IDs=${missingCaseIds.length}`);
  if (unexpectedCaseIds.length) validationIssues.push(`unexpected case IDs=${unexpectedCaseIds.length}`);
  if (duplicateExecutionCount) validationIssues.push(`duplicate execution keys=${duplicateExecutionCount}`);
  if (invalidStatusCount) validationIssues.push(`invalid/missing execution statuses=${invalidStatusCount}`);
  if (!countsMatch(executionCounts, summary?.executionCounts)) validationIssues.push("executionCounts do not match result rows");
  if (!countsMatch(caseCounts, summary?.caseCounts)) validationIssues.push("caseCounts do not match caseResults");
  for (const row of caseResults) {
    const statuses = executionStatusByCase.get(row?.testCaseId) || [];
    const derived = statuses.includes("FAIL") ? "FAIL" : statuses.includes("BLOCKED") || statuses.length === 0 ? "BLOCKED" : "PASS";
    if (row?.status !== derived) validationIssues.push(`${row?.testCaseId}: case status ${row?.status} differs from execution aggregate ${derived}`);
  }
  if (missingExecutionCount) validationIssues.push(`missing execution rows=${missingExecutionCount}`);

  const runnerErrorCount = globalIssues.length + executionIssueRows.length + fixtureFailureRows.length + validationIssues.length;
  const safeToContinue = Boolean(summary) && globalIssues.length === 0 && executionIssueRows.length === 0 &&
    fixtureFailureRows.length === 0 && incompleteRows.length === 0 && validationIssues.length === 0;
  return {
    suite, results, caseResults, caseCounts, executionCounts, expectedIds,
    attempted: Number(summary?.attemptedExecutionCount) || 0,
    completed: Number(summary?.completedExecutionCount) || 0,
    planned: Number(summary?.plannedExecutionCount) || suite.executions,
    globalIssues, executionIssueRows, fixtureFailureRows, checkpointIssueRows,
    incompleteRows, policyBlockedRows, oracleFailRows, missingCaseIds, unexpectedCaseIds,
    duplicateExecutionCount, invalidStatusCount, missingExecutionCount, validationIssues,
    runnerErrorCount, safeToContinue,
  };
}

function emptySuite(suite, reason) {
  return {
    suite, results: [], caseResults: [], caseCounts: blankCounts(), executionCounts: blankCounts(),
    expectedIds: expectedCaseIds(suite), attempted: 0, completed: 0, planned: suite.executions,
    globalIssues: [], executionIssueRows: [], fixtureFailureRows: [], checkpointIssueRows: [],
    incompleteRows: [], policyBlockedRows: [], oracleFailRows: [], missingCaseIds: expectedCaseIds(suite),
    unexpectedCaseIds: [], duplicateExecutionCount: 0, invalidStatusCount: 0,
    missingExecutionCount: suite.executions, validationIssues: [reason], runnerErrorCount: 1,
    safeToContinue: false, notStarted: true,
  };
}

function expectedExitCode(analysis) {
  if (analysis.globalIssues.length || analysis.caseCounts.BLOCKED || analysis.executionCounts.BLOCKED) return 2;
  if (analysis.caseCounts.FAIL || analysis.executionCounts.FAIL) return 1;
  return 0;
}

function suiteQualityIssues(analysis) {
  const issues = [...analysis.validationIssues];
  if (analysis.globalIssues.length) issues.push(`global issues=${analysis.globalIssues.length}`);
  if (analysis.executionIssueRows.length) issues.push(`executions with runner/transport issues=${analysis.executionIssueRows.length}`);
  if (analysis.fixtureFailureRows.length) issues.push(`fixture reset failures=${analysis.fixtureFailureRows.length}`);
  if (analysis.incompleteRows.length) issues.push(`incomplete executions=${analysis.incompleteRows.length}`);
  if (analysis.caseCounts.FAIL || analysis.executionCounts.FAIL) issues.push("test oracle FAIL present");
  if (analysis.caseCounts.BLOCKED || analysis.executionCounts.BLOCKED) issues.push("BLOCKED result present");
  if (analysis.checkpointIssueRows.length) issues.push(`checkpoint/report evidence issues=${analysis.checkpointIssueRows.length}`);
  return [...new Set(issues)];
}

function executionCategory(row) {
  if (row?.status === "FAIL") return "TEST_ORACLE_FAIL";
  if (row?.status === "PASS") return "PASS";
  if (row?.attempted !== true || row?.completed !== true) return "INCOMPLETE_EXECUTION";
  if (row?.fixtureReset === "FAIL" || (Array.isArray(row?.executionIssues) && row.executionIssues.length)) return "RUNNER_OR_EXECUTION_ERROR";
  if (row?.checkpointIssues?.length || /CHECKPOINT/.test(String(row?.classification || "")) || !row?.report) return "CHECKPOINT_EVIDENCE_INCOMPLETE";
  if (/POLICY|ASSUMPTION/.test(String(row?.classification || ""))) return "POLICY_OR_ASSUMPTION_BLOCKED";
  return "BLOCKED_OTHER";
}

function escapeCell(value) {
  return String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ").replaceAll("\r", " ");
}

function renderJobSummary(analyses, stoppedReason) {
  const totals = { caseCounts: blankCounts(), executionCounts: blankCounts(), attempted: 0, completed: 0, planned: EXPECTED_EXECUTIONS };
  let actualCaseRows = 0;
  let actualExecutionRows = 0;
  let runnerErrors = 0;
  let incompleteExecutions = 0;
  let checkpointIssues = 0;
  let policyBlocked = 0;
  for (const analysis of analyses) {
    for (const status of STATUSES) {
      totals.caseCounts[status] += analysis.caseCounts[status];
      totals.executionCounts[status] += analysis.executionCounts[status];
    }
    totals.attempted += analysis.attempted;
    totals.completed += analysis.completed;
    actualCaseRows += analysis.caseResults.length;
    actualExecutionRows += analysis.results.length;
    runnerErrors += analysis.runnerErrorCount;
    incompleteExecutions += analysis.incompleteRows.length + analysis.missingExecutionCount;
    checkpointIssues += analysis.checkpointIssueRows.length;
    policyBlocked += analysis.policyBlockedRows.length;
  }
  const missingCases = Math.max(0, EXPECTED_CASES - actualCaseRows);
  const missingExecutionRows = Math.max(0, EXPECTED_EXECUTIONS - actualExecutionRows);
  const failures = totals.caseCounts.FAIL > 0 || totals.executionCounts.FAIL > 0;
  const blocked = totals.caseCounts.BLOCKED > 0 || totals.executionCounts.BLOCKED > 0;
  const passed = !failures && !blocked && !runnerErrors && !incompleteExecutions && !missingCases && !missingExecutionRows &&
    actualCaseRows === EXPECTED_CASES && actualExecutionRows === EXPECTED_EXECUTIONS &&
    checkpointIssues === 0 &&
    totals.completed === EXPECTED_EXECUTIONS && totals.attempted === EXPECTED_EXECUTIONS &&
    analyses.length === SUITES.length && analyses.every((analysis) => !analysis.notStarted && analysis.safeToContinue && analysis.runnerExitCode === 0);
  const status = passed ? "PASS" : failures ? "FAIL" : blocked || incompleteExecutions || runnerErrors ? "FAIL — BLOCKED/INCOMPLETE/ERROR" : "FAIL — SUITE INCOMPLETE";
  const lines = [
    "# HW06 API CI Summary",
    "",
    `**Quality gate: ${status}**`,
    "",
    `SUT commit: \`${EXPECTED_SUT_SHA}\` · Test cases observed: ${actualCaseRows}/${EXPECTED_CASES} · Execution rows: ${actualExecutionRows}/${EXPECTED_EXECUTIONS} · Attempted: ${totals.attempted}/${EXPECTED_EXECUTIONS} · Completed: ${totals.completed}/${EXPECTED_EXECUTIONS}`,
    "",
    `Cases — PASS ${totals.caseCounts.PASS}, FAIL ${totals.caseCounts.FAIL}, BLOCKED ${totals.caseCounts.BLOCKED}, not accounted ${missingCases}.  Executions — PASS ${totals.executionCounts.PASS}, FAIL ${totals.executionCounts.FAIL}, BLOCKED ${totals.executionCounts.BLOCKED}, missing rows ${missingExecutionRows}.`,
    "",
    `Runner/transport/system issues: ${runnerErrors}; incomplete execution records: ${incompleteExecutions}; checkpoint/report evidence issues: ${checkpointIssues}; policy/assumption BLOCKED executions: ${policyBlocked}.`,
    stoppedReason ? `\n**Execution stopped early:** ${escapeCell(stoppedReason)}` : "",
    "",
    "| Suite | Cases P/F/B | Executions P/F/B | Attempted / completed / planned | Runner exit | New report | Gate notes |",
    "|---|---:|---:|---:|---:|---|---|",
  ];
  for (const analysis of analyses) {
    const note = suiteQualityIssues(analysis).join("; ") || "none";
    lines.push(`| ${analysis.suite.api} | ${analysis.caseCounts.PASS}/${analysis.caseCounts.FAIL}/${analysis.caseCounts.BLOCKED} | ${analysis.executionCounts.PASS}/${analysis.executionCounts.FAIL}/${analysis.executionCounts.BLOCKED} | ${analysis.attempted}/${analysis.completed}/${analysis.planned} | ${analysis.runnerExitCode ?? "not run"} | ${analysis.reportDir ? `\`${escapeCell(analysis.reportDir)}\`` : "not created"} | ${escapeCell(note)} |`);
  }
  lines.push("", "## Test Case ID status", "", "| API | Test Case ID | Status | Execution variants |", "|---|---|---|---|");
  for (const suite of SUITES) {
    const analysis = analyses.find((item) => item.suite.api === suite.api);
    const caseMap = new Map((analysis?.caseResults || []).map((row) => [row.testCaseId, row]));
    for (const id of expectedCaseIds(suite)) {
      const row = caseMap.get(id);
      const runRows = (analysis?.results || []).filter((item) => item.testCaseId === id);
      const caseStatus = row?.status || "NOT RUN";
      const variants = runRows.length ? runRows.map((item) => `${item.variant}:${executionCategory(item)}`).join(", ") : "—";
      lines.push(`| ${suite.api} | ${id} | ${caseStatus} | ${escapeCell(variants)} |`);
    }
  }
  lines.push("", "## Execution-level status", "", "| API | Test Case ID | Variant | Status | Attempted | Completed | Classification |", "|---|---|---|---|---:|---:|---|");
  for (const analysis of analyses) {
    for (const row of analysis.results) {
      lines.push(`| ${analysis.suite.api} | ${escapeCell(row.testCaseId)} | ${escapeCell(row.variant)} | ${escapeCell(row.status)} | ${row.attempted === true ? "yes" : "no"} | ${row.completed === true ? "yes" : "no"} | ${executionCategory(row)} |`);
    }
  }
  lines.push("", "## Runner and fixture issues", "");
  const issueLines = [];
  for (const analysis of analyses) {
    for (const issue of analysis.globalIssues) issueLines.push(`- ${analysis.suite.api}: global issue at ${escapeCell(issue?.stage || "unknown stage")} (${escapeCell(issue?.category || "uncategorized")}).`);
    for (const row of analysis.executionIssueRows) issueLines.push(`- ${analysis.suite.api} ${row.testCaseId}/${row.variant}: execution/Runner issue.`);
    for (const row of analysis.fixtureFailureRows) issueLines.push(`- ${analysis.suite.api} ${row.testCaseId}/${row.variant}: fixture reset failed.`);
    for (const issue of analysis.validationIssues) issueLines.push(`- ${analysis.suite.api}: ${escapeCell(issue)}.`);
    if (analysis.notStarted) issueLines.push(`- ${analysis.suite.api}: not run because an earlier suite left environment safety unverified.`);
  }
  lines.push(...(issueLines.length ? issueLines : ["- None reported."]));
  lines.push("", "FAIL denotes a test oracle mismatch; it is not by itself a confirmed product bug. BLOCKED and missing evidence are not counted as PASS. Raw per-suite summaries and redacted Newman reports are uploaded as workflow artifacts.");
  return { markdown: lines.filter((line) => line !== undefined).join("\n") + "\n", status, passed };
}

async function writeActionOutputs(reportDirs) {
  const outputFile = process.env.GITHUB_OUTPUT;
  if (!outputFile) return;
  const delimiter = `CI_REPORT_DIRS_${process.pid}_${Date.now()}`;
  const value = reportDirs.length ? reportDirs.join("\n") : "";
  await fs.appendFile(outputFile, `report_dirs<<${delimiter}\n${value}\n${delimiter}\n`, "utf8");
}

async function writeJobSummary(markdown) {
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (summaryFile) await fs.appendFile(summaryFile, markdown, "utf8");
  else process.stdout.write(`\n${markdown}`);
}

async function run() {
  const analyses = [];
  let stoppedReason = null;

  for (const suite of SUITES) {
    if (stoppedReason) {
      analyses.push(emptySuite(suite, `not run: ${stoppedReason}`));
      analyses.at(-1).notStarted = true;
      continue;
    }

    const before = await reportDirectories(suite.prefix);
    const processResult = await runNpmScript(suite.command);
    const after = await reportDirectories(suite.prefix);
    const created = [...after].filter((name) => !before.has(name)).sort();
    const reportDir = created.length === 1 ? path.join("reports", created[0]).split(path.sep).join("/") : null;
    if (reportDir) discoveredReportDirs.push(reportDir);
    const summary = await readSummary(reportDir);
    const analysis = summary ? summarizeRows(suite, summary) : emptySuite(suite, reportDir ? "summary.json missing or invalid" : "new report directory missing");
    analysis.reportDir = reportDir;
    analysis.runnerExitCode = processResult.exitCode;
    analysis.runnerSignal = processResult.signal;
    analysis.spawnError = processResult.spawnError;
    if (processResult.spawnError) analysis.validationIssues.push(`could not start npm: ${processResult.spawnError}`);
    if (created.length !== 1) analysis.validationIssues.push(`expected one new report directory, found ${created.length}`);
    if (summary) {
      const expectedCode = expectedExitCode(analysis);
      if (processResult.exitCode !== expectedCode) analysis.validationIssues.push(`runner exit code ${processResult.exitCode} differs from expected ${expectedCode} based on raw summary`);
    }
    analysis.runnerErrorCount = analysis.globalIssues.length + analysis.executionIssueRows.length + analysis.fixtureFailureRows.length + analysis.validationIssues.length;
    analysis.safeToContinue = Boolean(summary) && analysis.globalIssues.length === 0 && analysis.executionIssueRows.length === 0 &&
      analysis.fixtureFailureRows.length === 0 && analysis.incompleteRows.length === 0 && analysis.validationIssues.length === 0 &&
      analysis.results.length === suite.executions;
    analyses.push(analysis);

    if (!analysis.safeToContinue) {
      stoppedReason = `${suite.api} cleanup/fixture/execution safety or report completeness could not be verified`;
    }
  }

  await writeActionOutputs(discoveredReportDirs);
  const { markdown, passed } = renderJobSummary(analyses, stoppedReason);
  await writeJobSummary(markdown);
  if (!passed) {
    process.stderr.write("HW06 CI quality gate failed; see Job Summary and uploaded per-run reports.\n");
    process.exitCode = 1;
  }
}

run().catch(async (error) => {
  const message = String(error?.message || "Unexpected CI summarizer error").replace(/[A-Za-z0-9_-]{40,}/g, "[redacted]");
  process.stderr.write(`HW06 CI summarizer error: ${message}\n`);
  try {
    await writeActionOutputs(discoveredReportDirs);
    await writeJobSummary(`# HW06 API CI Summary\n\n**Quality gate: FAIL — Runner error**\n\n${escapeCell(message)}\n`);
  } catch {
    // Keep the process failed when writing the summary also fails.
  }
  process.exitCode = 2;
});
