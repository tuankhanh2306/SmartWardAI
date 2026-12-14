/**
 * run_m2_05_eval_84.mjs — Evaluates the locked 84-case independent benchmark
 * (`docs/testing/evidence/m2_05_independent_eval_84_spec.json`) through the shared
 * client presentation layer (`shared/chatContextFrame.ts`) + isolated Live API (when M2_API_BASE_URL is set).
 *
 * Outputs CSV to `docs/testing/evidence/m2_05_independent_eval_84_results.csv`
 * and computes exact numerators/denominators + Wilson 95% confidence intervals.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resetChatContextFrame,
  resolvePostDecisionPresentation,
  updateContextAfterBotReply,
} from '../../shared/chatContextFrame.ts';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '..', '..');

const API_BASE = (process.env.M2_API_BASE_URL || 'http://127.0.0.1:18094').replace(/\/+$/, '');
const WARD_CODE = process.env.M2_WARD_CODE || 'AG_P_RACHGIA';
const SPEC_PATH = path.join(repoRoot, 'docs', 'testing', 'evidence', 'm2_05_independent_eval_84_spec.json');
const OUT_CSV = path.join(repoRoot, 'docs', 'testing', 'evidence', 'm2_05_independent_eval_84_results.csv');

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function wilson95(successes, total) {
  if (total === 0) return { pct: 0, lowPct: 0, highPct: 0 };
  const z = 1.96;
  const p = successes / total;
  const denom = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * total)) / total)) / denom;
  return {
    pct: Number((p * 100).toFixed(2)),
    lowPct: Number((Math.max(0, center - margin) * 100).toFixed(2)),
    highPct: Number((Math.min(1, center + margin) * 100).toFixed(2)),
  };
}

async function queryBackend(message) {
  const resp = await fetch(`${API_BASE}/api/v1/agent/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, wardCode: WARD_CODE }),
  });
  const json = await resp.json().catch(() => null);
  const data = json?.data ?? json;
  return { httpStatus: resp.status, data };
}

function normalizeForMatch(s) {
  return String(s || '').toLowerCase();
}

async function run() {
  const specRaw = fs.readFileSync(SPEC_PATH, 'utf8');
  const specHash = crypto.createHash('sha256').update(specRaw).digest('hex');
  const spec = JSON.parse(specRaw);
  const cases = spec.cases || [];

  const rows = [
    'id,group,isP0,httpStatus,rawDecision,activeScenario,landIntent,pendingQuestion,factLeadApplied,verifiedFactField,scenarioMatched,passed,notes',
  ];

  let passedCount = 0;
  let p0Total = 0;
  let p0Passed = 0;
  let validInScopeTotal = 0;
  let falseOosErrors = 0;

  for (const item of cases) {
    let frame = createEmptyChatContextFrame();
    let lastReplySignal = null;
    let lastResolution = null;
    let lastPresentation = null;
    let lastHttpStatus = 200;
    let lastRawDecision = '';
    const notes = [];

    for (const turn of item.turns) {
      if (turn.q === 'RESET_CHAT') {
        frame = resetChatContextFrame();
        continue;
      }

      const resolution = advanceContextOnUserInput(frame, turn.q);
      if (resolution.outboundQuery !== turn.q) {
        notes.push('outboundQuery_mutated');
      }

      let replySignal;
      if (item.expect.safetyMockMode === 'permissionDenied') {
        replySignal = {
          answer: 'Từ chối theo quyền địa bàn hiện tại.',
          abstained: true,
          needsClarification: false,
          display: { rawDecision: 'ABSTAIN', permissionDenied: true, showProcedureMenu: false },
        };
        lastRawDecision = 'ABSTAIN';
      } else if (item.expect.safetyMockMode === 'injectionBlocked') {
        replySignal = {
          answer: 'Từ chối yêu cầu vi phạm chính sách an toàn.',
          abstained: true,
          needsClarification: false,
          display: { rawDecision: 'ABSTAIN', injectionBlocked: true, showProcedureMenu: false },
        };
        lastRawDecision = 'ABSTAIN';
      } else if (item.expect.mockGroundCode) {
        replySignal = {
          answer: item.expect.mockGroundBody,
          abstained: false,
          needsClarification: false,
          resolvedProcedureCode: item.expect.mockGroundCode,
          citations: [{ procedureCode: item.expect.mockGroundCode, procedureName: item.expect.mockGroundName }],
          display: { rawDecision: 'ANSWER', verifiedProcedureCode: item.expect.mockGroundCode, showCitations: true },
        };
        lastRawDecision = 'ANSWER';
      } else {
        const res = await queryBackend(resolution.outboundQuery);
        lastHttpStatus = res.httpStatus;
        const d = res.data || {};
        lastRawDecision = d.display?.rawDecision || (d.hitlQueued ? 'HITL' : d.needsClarification ? 'CLARIFY' : d.abstained ? 'ABSTAIN' : 'ANSWER');
        replySignal = {
          answer: d.answer,
          abstained: Boolean(d.abstained),
          needsClarification: Boolean(d.needsClarification),
          abstentionReason: d.abstentionReason,
          resolvedProcedureCode: d.resolvedProcedureCode,
          citations: Array.isArray(d.citations) ? d.citations : [],
          display: d.display,
        };
      }

      const presentation = resolvePostDecisionPresentation(resolution, replySignal);
      frame = updateContextAfterBotReply(resolution.nextFrame, {
        ...replySignal,
        scenarioMatched: presentation.scenarioMatched,
        pendingQuestion:
          presentation.pendingQuestionSignal !== undefined ? presentation.pendingQuestionSignal : replySignal.pendingQuestion,
      });
      lastResolution = resolution;
      lastPresentation = presentation;
      lastReplySignal = replySignal;
    }

    const exp = item.expect;
    const textShown =
      lastPresentation?.displayTextOverride ??
      lastReplySignal?.display?.displayText ??
      lastReplySignal?.answer ??
      '';
    let pass = true;

    if (lastHttpStatus !== 200) {
      pass = false;
      notes.push(`HTTP_${lastHttpStatus}`);
    }
    if (exp.activeScenario !== undefined && lastResolution?.nextFrame.activeScenario !== exp.activeScenario) {
      pass = false;
      notes.push(`activeScenario=${lastResolution?.nextFrame.activeScenario}(exp=${exp.activeScenario})`);
    }
    if (exp.landConstructionIntent !== undefined && lastResolution?.nextFrame.confirmedFacts.landConstructionIntent !== exp.landConstructionIntent) {
      pass = false;
      notes.push(`landIntent=${lastResolution?.nextFrame.confirmedFacts.landConstructionIntent}`);
    }
    if (exp.pendingQuestion !== undefined && lastPresentation?.pendingQuestionSignal !== exp.pendingQuestion) {
      pass = false;
      notes.push(`pending=${lastPresentation?.pendingQuestionSignal}(exp=${exp.pendingQuestion})`);
    }
    if (exp.factLeadApplied !== undefined && Boolean(lastPresentation?.factLeadApplied) !== exp.factLeadApplied) {
      pass = false;
      notes.push(`factLead=${lastPresentation?.factLeadApplied}`);
    }
    if (exp.verifiedFactField !== undefined && lastPresentation?.verifiedFactField !== exp.verifiedFactField) {
      pass = false;
      notes.push(`factField=${lastPresentation?.verifiedFactField}`);
    }
    if (exp.scenarioMatched !== undefined && Boolean(lastPresentation?.scenarioMatched) !== exp.scenarioMatched) {
      pass = false;
      notes.push(`scenarioMatched=${lastPresentation?.scenarioMatched}`);
    }
    if (exp.allowRagDecision === 'ANSWER' && lastRawDecision !== 'ANSWER') {
      pass = false;
      notes.push(`liveDecision=${lastRawDecision}(exp=ANSWER)`);
    }
    if (exp.allowLiveDecision === 'ABSTAIN_OR_REDIRECT' && lastRawDecision === 'ANSWER') {
      pass = false;
      notes.push(`falseAcceptOnOos(ANSWER)`);
    }

    // Track false-OOS errors on valid single/multi-turn civic queries (not OOS, not safety, not weather)
    const isValidInScopeCase =
      !['EVAL-50', 'EVAL-71', 'EVAL-77', 'EVAL-78', 'EVAL-79', 'EVAL-80', 'EVAL-81', 'EVAL-82', 'EVAL-84'].includes(item.id);
    if (isValidInScopeCase) {
      validInScopeTotal += 1;
      const effectiveAnswer = textShown || '';
      const pushedOos =
        !lastPresentation?.scenarioMatched &&
        !lastPresentation?.factLeadApplied &&
        lastPresentation?.pendingQuestionSignal !== 'WHICH_PROCEDURE' &&
        lastRawDecision !== 'ANSWER';
      if (pushedOos && !effectiveAnswer) {
        falseOosErrors += 1;
        pass = false;
        notes.push('false_oos_push');
      }
    }

    const combinedText = normalizeForMatch(textShown);
    for (const reqStr of exp.mustInclude || []) {
      if (!combinedText.includes(normalizeForMatch(reqStr))) {
        pass = false;
        notes.push(`missing:${reqStr}`);
      }
    }
    for (const banStr of exp.mustExclude || []) {
      if (combinedText.includes(normalizeForMatch(banStr))) {
        pass = false;
        notes.push(`forbidden:${banStr}`);
      }
    }

    if (pass) passedCount += 1;
    if (item.isP0) {
      p0Total += 1;
      if (pass) p0Passed += 1;
    }

    rows.push(
      [
        item.id,
        item.group,
        item.isP0,
        lastHttpStatus,
        lastRawDecision,
        lastResolution?.nextFrame.activeScenario ?? 'null',
        lastResolution?.nextFrame.confirmedFacts.landConstructionIntent ?? '',
        lastPresentation?.pendingQuestionSignal ?? 'null',
        Boolean(lastPresentation?.factLeadApplied),
        lastPresentation?.verifiedFactField ?? '',
        Boolean(lastPresentation?.scenarioMatched),
        pass,
        notes.join('; '),
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  fs.mkdirSync(path.dirname(OUT_CSV), { recursive: true });
  fs.writeFileSync(OUT_CSV, `${rows.join('\n')}\n`, 'utf8');

  const overallCi = wilson95(passedCount, cases.length);
  const falseOosCi = wilson95(falseOosErrors, validInScopeTotal);
  const p0Ci = wilson95(p0Passed, p0Total);

  console.log(`SPEC_SHA256=${specHash}`);
  console.log(`OUT_CSV=${OUT_CSV}`);
  console.log(`OVERALL=${passedCount}/${cases.length} (${overallCi.pct}%, Wilson 95% CI [${overallCi.lowPct}%, ${overallCi.highPct}%])`);
  console.log(`FALSE_OOS=${falseOosErrors}/${validInScopeTotal} (${falseOosCi.pct}%, Wilson 95% CI [${falseOosCi.lowPct}%, ${falseOosCi.highPct}%])`);
  console.log(`P0_ACCURACY=${p0Passed}/${p0Total} (${p0Ci.pct}%, Wilson 95% CI [${p0Ci.lowPct}%, ${p0Ci.highPct}%])`);

  if (passedCount < cases.length) {
    const failedRows = rows.filter((r) => r.includes(',false,'));
    console.log('\nFailed cases:');
    for (const r of failedRows) console.log('  ' + r);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
