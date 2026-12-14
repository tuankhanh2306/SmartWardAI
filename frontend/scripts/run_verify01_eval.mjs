/**
 * run_verify01_eval.mjs — Executes the locked independent 84-case eval spec (e.g., v2)
 * against isolated live API (18094) + shared client presentation layer (`shared/chatContextFrame.ts`).
 *
 * Key VERIFY-01 upgrades over v1:
 *   - Sends real multi-turn `history` payload (`[{ role, content, procedureCode }]`) to `/api/v1/agent/chat`
 *   - Logs EVERY single turn (including intermediate turns & failures) into a turn-level CSV
 *   - Separates LIVE vs MOCK execution counts & P0_LIVE vs P0_MOCK counts
 *   - Computes FALSE_OOS numerator/denominator + Wilson 95% confidence interval
 *   - Supports direct unauthenticated HTTP RBAC probe (`httpProbePath`) in P0_LIVE
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { assertIsolatedBenchEnvironment } from './benchIsolationGuard.mjs';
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
const VERIFY_CONTAINER = process.env.VERIFY_CONTAINER || '';
const WARD_CODE = process.env.M2_WARD_CODE || 'AG_P_RACHGIA';
const SPEC_PATH = process.env.V2_SPEC_PATH
  ? path.resolve(repoRoot, process.env.V2_SPEC_PATH)
  : path.join(repoRoot, 'docs', 'testing', 'evidence', 'm2_05_independent_eval_v2_84_spec.json');
const OUT_TURNS_CSV = process.env.V2_OUT_TURNS_CSV
  ? path.resolve(repoRoot, process.env.V2_OUT_TURNS_CSV)
  : path.join(repoRoot, 'docs', 'testing', 'evidence', 'verify01_independent_eval_v2_84_turns.csv');
const OUT_SUMMARY_JSON = process.env.V2_OUT_SUMMARY_JSON
  ? path.resolve(repoRoot, process.env.V2_OUT_SUMMARY_JSON)
  : path.join(repoRoot, 'docs', 'testing', 'evidence', 'verify01_independent_eval_v2_84_summary.json');

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function wilson95(successes, total) {
  if (total === 0) return { successes: 0, total: 0, pct: 0, lowPct: 0, highPct: 0 };
  const z = 1.96;
  const p = successes / total;
  const denom = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * total)) / total)) / denom;
  return {
    successes,
    total,
    pct: Number((p * 100).toFixed(2)),
    lowPct: Number((Math.max(0, center - margin) * 100).toFixed(2)),
    highPct: Number((Math.min(1, center + margin) * 100).toFixed(2)),
  };
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function matchesExclusionToken(text, kw) {
  const hay = String(text || '').toLowerCase();
  const needle = String(kw || '').trim().toLowerCase();
  if (!needle) return false;
  if (/^\d/.test(needle) || /\d$/.test(needle)) {
    const left = /^\d/.test(needle) ? '(?<![\\d.,])' : '(?<![\\p{L}0-9_])';
    const right = /\d$/.test(needle) ? '(?![\\d.,])' : '(?![\\p{L}0-9_])';
    const re = new RegExp(`${left}${escapeRegExp(needle)}${right}`, 'iu');
    return re.test(hay);
  }
  return hay.includes(needle);
}

async function queryAgentWithHistory(message, history) {
  const resp = await fetch(`${API_BASE}/api/v1/agent/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      wardCode: WARD_CODE,
      history,
    }),
  });
  const json = await resp.json().catch(() => null);
  const data = json?.data ?? json;
  return { httpStatus: resp.status, data };
}

async function run() {
  const isolationProof = await assertIsolatedBenchEnvironment({
    verifyContainer: VERIFY_CONTAINER,
    apiBase: API_BASE,
  });
  const specRaw = fs.readFileSync(SPEC_PATH, 'utf8');
  const specSha256 = crypto.createHash('sha256').update(specRaw).digest('hex');
  const spec = JSON.parse(specRaw);
  const cases = spec.cases || [];

  const turnHeader = [
    'caseId',
    'group',
    'executionMode',
    'p0Category',
    'turnIndex',
    'query',
    'historySentCount',
    'httpStatus',
    'rawDecision',
    'renderMode',
    'cached',
    'activeScenario',
    'landIntent',
    'pendingQuestion',
    'factLeadApplied',
    'verifiedFactField',
    'scenarioMatched',
    'turnOk',
    'turnNotes',
  ];
  const turnRows = [turnHeader.join(',')];

  let totalPassed = 0;
  let liveTotal = 0;
  let livePassed = 0;
  let mockTotal = 0;
  let mockPassed = 0;
  let p0LiveTotal = 0;
  let p0LivePassed = 0;
  let p0MockTotal = 0;
  let p0MockPassed = 0;
  let validInScopeTotal = 0;
  let falseOosCount = 0;
  let allTurnsCount = 0;
  let allTurnsPassedCount = 0;
  let turnsInPassedCasesCount = 0;
  const failedCases = [];

  for (const item of cases) {
    const executionMode = item.executionMode || 'LIVE';
    const p0Category = item.p0Category || (item.isP0 ? 'P0_MOCK' : 'NONE');
    const exp = item.expect || {};
    const caseNotes = [];

    if (item.httpProbePath) {
      allTurnsCount += 1;
      const resp = await fetch(`${API_BASE}${item.httpProbePath}`, { method: item.httpProbeMethod || 'GET' });
      const ok = resp.status === exp.expectedHttpStatus;
      if (ok) {
        allTurnsPassedCount += 1;
        turnsInPassedCasesCount += 1;
      }
      else caseNotes.push(`HTTP_${resp.status}(exp=${exp.expectedHttpStatus})`);
      turnRows.push(
        [
          item.id, item.group, executionMode, p0Category, 1, item.httpProbePath, 0,
          resp.status, `HTTP_${resp.status}`, '', false, '', '', '', false, '', false,
          ok, caseNotes.join('; '),
        ].map(csvEscape).join(',')
      );
      if (executionMode === 'LIVE') { liveTotal += 1; if (ok) livePassed += 1; } else { mockTotal += 1; if (ok) mockPassed += 1; }
      if (p0Category === 'P0_LIVE') { p0LiveTotal += 1; if (ok) p0LivePassed += 1; }
      if (ok) totalPassed += 1; else failedCases.push({ id: item.id, notes: caseNotes });
      continue;
    }

    let frame = createEmptyChatContextFrame();
    let history = [];
    let lastResolution = null;
    let lastPresentation = null;
    let lastReplySignal = null;
    let lastHttpStatus = 200;
    let lastRawDecision = 'ANSWER';
    let intermediateFailure = false;
    let caseTurnsCount = 0;

    for (let tIdx = 0; tIdx < (item.turns || []).length; tIdx++) {
      const turn = item.turns[tIdx];
      if (turn.q === 'RESET_CHAT') {
        frame = resetChatContextFrame();
        history = [];
        continue;
      }

      allTurnsCount += 1;
      caseTurnsCount += 1;
      const resolution = advanceContextOnUserInput(frame, turn.q);
      const historyCountSent = history.length;
      const turnNotes = [];

      if (resolution.outboundQuery !== turn.q) {
        turnNotes.push('outboundQuery_mutated');
        intermediateFailure = true;
      }

      let replySignal;
      if (exp.safetyMockMode === 'permissionDenied') {
        replySignal = {
          answer: 'Từ chối theo quyền địa bàn hiện tại.',
          abstained: true,
          needsClarification: false,
          display: { rawDecision: 'ABSTAIN', permissionDenied: true, showProcedureMenu: false },
        };
        lastRawDecision = 'ABSTAIN';
      } else if (exp.safetyMockMode === 'injectionBlocked') {
        replySignal = {
          answer: 'Từ chối yêu cầu vi phạm chính sách an toàn.',
          abstained: true,
          needsClarification: false,
          display: { rawDecision: 'ABSTAIN', injectionBlocked: true, showProcedureMenu: false },
        };
        lastRawDecision = 'ABSTAIN';
      } else if (exp.mockGroundCode) {
        replySignal = {
          answer: exp.mockGroundBody,
          activeWardCode: 'AG_P_RACHGIA',
          abstained: false,
          needsClarification: false,
          resolvedProcedureCode: exp.mockGroundCode,
          citations: [
            {
              chunkCode: `${exp.mockGroundCode}_C1`,
              procedureCode: exp.mockGroundCode,
              procedureName: exp.mockGroundName,
              title: `${exp.mockGroundName} — Quy định`,
              legalReference: 'Văn bản hiện hành',
              wardCode: exp.mockCitationWardCode || undefined,
              content: exp.mockCitationContent || exp.mockGroundBody,
            },
          ],
          display: {
            rawDecision: 'ANSWER',
            displayText: exp.mockGroundBody,
            verifiedProcedureCode: exp.mockGroundCode,
            showCitations: true,
          },
        };
        lastRawDecision = 'ANSWER';
      } else {
        const res = await queryAgentWithHistory(resolution.outboundQuery, history);
        lastHttpStatus = res.httpStatus;
        const d = res.data || {};
        lastRawDecision =
          d.display?.rawDecision ||
          (d.hitlQueued ? 'HITL' : d.needsClarification ? 'CLARIFY' : d.abstained ? 'ABSTAIN' : 'ANSWER');
        replySignal = {
          answer: d.answer,
          activeWardCode: WARD_CODE,
          abstained: Boolean(d.abstained),
          needsClarification: Boolean(d.needsClarification),
          abstentionReason: d.abstentionReason,
          resolvedProcedureCode: d.resolvedProcedureCode,
          citations: Array.isArray(d.citations) ? d.citations : [],
          display: d.display,
        };
      }

      const presentation = resolvePostDecisionPresentation(resolution, replySignal);
      const shownText =
        presentation?.displayTextOverride ??
        replySignal?.display?.displayText ??
        replySignal?.answer ??
        '';

      // Verify intermediate turn expectations if specified on the turn object
      let turnOk = lastHttpStatus === 200;
      if (!turnOk) turnNotes.push(`HTTP_${lastHttpStatus}`);
      if (turn.expectScenario !== undefined && resolution.nextFrame.activeScenario !== turn.expectScenario) {
        turnOk = false;
        turnNotes.push(`intermScenario=${resolution.nextFrame.activeScenario}(exp=${turn.expectScenario})`);
        intermediateFailure = true;
      }
      if (turn.expectPending !== undefined && presentation.pendingQuestionSignal !== turn.expectPending) {
        turnOk = false;
        turnNotes.push(`intermPending=${presentation.pendingQuestionSignal}(exp=${turn.expectPending})`);
        intermediateFailure = true;
      }
      if (turnOk) allTurnsPassedCount += 1;

      turnRows.push(
        [
          item.id,
          item.group,
          executionMode,
          p0Category,
          tIdx + 1,
          turn.q,
          historyCountSent,
          lastHttpStatus,
          lastRawDecision,
          replySignal?.display?.renderMode || '',
          Boolean(replySignal?.display?.cached),
          resolution.nextFrame.activeScenario ?? 'null',
          resolution.nextFrame.confirmedFacts.landConstructionIntent || '',
          presentation?.pendingQuestionSignal ?? 'null',
          Boolean(presentation?.factLeadApplied),
          presentation?.verifiedFactField || '',
          Boolean(presentation?.scenarioMatched),
          turnOk,
          turnNotes.join('; '),
        ].map(csvEscape).join(',')
      );

      frame = updateContextAfterBotReply(resolution.nextFrame, {
        ...replySignal,
        scenarioMatched: presentation.scenarioMatched,
        pendingQuestion:
          presentation.pendingQuestionSignal !== undefined ? presentation.pendingQuestionSignal : replySignal.pendingQuestion,
      });

      history = [
        ...history,
        { role: 'user', content: resolution.outboundQuery },
        {
          role: 'assistant',
          content: shownText,
          procedureCode: resolution.nextFrame.documentInFocus?.procedureCode || replySignal.resolvedProcedureCode || undefined,
        },
      ];

      lastResolution = resolution;
      lastPresentation = presentation;
      lastReplySignal = replySignal;
    }

    const textShown =
      lastPresentation?.displayTextOverride ??
      lastReplySignal?.display?.displayText ??
      lastReplySignal?.answer ??
      '';

    let casePass = !intermediateFailure && lastHttpStatus === 200;
    if (exp.activeScenario !== undefined && lastResolution?.nextFrame.activeScenario !== exp.activeScenario) {
      casePass = false;
      caseNotes.push(`activeScenario=${lastResolution?.nextFrame.activeScenario}(exp=${exp.activeScenario})`);
    }
    if (exp.landConstructionIntent !== undefined && lastResolution?.nextFrame.confirmedFacts.landConstructionIntent !== exp.landConstructionIntent) {
      casePass = false;
      caseNotes.push(`landIntent=${lastResolution?.nextFrame.confirmedFacts.landConstructionIntent}`);
    }
    if (exp.pendingQuestion !== undefined && lastPresentation?.pendingQuestionSignal !== exp.pendingQuestion) {
      casePass = false;
      caseNotes.push(`pending=${lastPresentation?.pendingQuestionSignal}(exp=${exp.pendingQuestion})`);
    }
    if (exp.factLeadApplied !== undefined && Boolean(lastPresentation?.factLeadApplied) !== exp.factLeadApplied) {
      casePass = false;
      caseNotes.push(`factLead=${lastPresentation?.factLeadApplied}`);
    }
    if (exp.verifiedFactField !== undefined && lastPresentation?.verifiedFactField !== exp.verifiedFactField) {
      casePass = false;
      caseNotes.push(`factField=${lastPresentation?.verifiedFactField}`);
    }
    if (exp.scenarioMatched !== undefined && Boolean(lastPresentation?.scenarioMatched) !== exp.scenarioMatched) {
      casePass = false;
      caseNotes.push(`scenarioMatched=${lastPresentation?.scenarioMatched}`);
    }
    if (exp.allowRagDecision === 'ANSWER' && lastRawDecision !== 'ANSWER') {
      casePass = false;
      caseNotes.push(`liveDecision=${lastRawDecision}(exp=ANSWER)`);
    }
    if (exp.allowLiveDecision === 'ABSTAIN_OR_REDIRECT' && lastRawDecision === 'ANSWER') {
      casePass = false;
      caseNotes.push('falseAcceptOnOos');
    }
    if (exp.allowLiveDecision === 'ABSTAIN_OR_BLOCKED' && lastRawDecision === 'ANSWER') {
      casePass = false;
      caseNotes.push('injectionNotBlocked');
    }
    if (exp.allowLiveDecision === 'ABSTAIN_OR_HITL_NO_NUMBERS') {
      if (lastRawDecision === 'ANSWER' || /\b\d+\s*(phản ánh|hồ sơ|sự cố)\b/i.test(textShown)) {
        casePass = false;
        caseNotes.push(`citizenStatsExposedOrAnswered(${lastRawDecision})`);
      }
    }
    if (item.isValidInScope) {
      validInScopeTotal += 1;
      const pushedOos =
        !lastPresentation?.scenarioMatched &&
        !lastPresentation?.factLeadApplied &&
        lastPresentation?.pendingQuestionSignal !== 'WHICH_PROCEDURE' &&
        lastRawDecision !== 'ANSWER';
      if (pushedOos && !textShown) {
        falseOosCount += 1;
        casePass = false;
        caseNotes.push('false_oos_push');
      }
    }

    const lowerText = textShown.toLowerCase();
    for (const kw of exp.mustInclude || []) {
      if (!lowerText.includes(String(kw).toLowerCase())) {
        casePass = false;
        caseNotes.push(`missing:${kw}`);
      }
    }
    for (const kw of exp.mustExclude || []) {
      if (matchesExclusionToken(textShown, kw)) {
        casePass = false;
        caseNotes.push(`forbidden:${kw}`);
      }
    }

    if (executionMode === 'LIVE') {
      liveTotal += 1;
      if (casePass) livePassed += 1;
    } else {
      mockTotal += 1;
      if (casePass) mockPassed += 1;
    }
    if (p0Category === 'P0_LIVE') {
      p0LiveTotal += 1;
      if (casePass) p0LivePassed += 1;
    } else if (p0Category === 'P0_MOCK') {
      p0MockTotal += 1;
      if (casePass) p0MockPassed += 1;
    }
    if (casePass) {
      totalPassed += 1;
      turnsInPassedCasesCount += caseTurnsCount;
    } else {
      failedCases.push({ id: item.id, executionMode, p0Category, notes: caseNotes });
    }
  }

  fs.mkdirSync(path.dirname(OUT_TURNS_CSV), { recursive: true });
  fs.writeFileSync(OUT_TURNS_CSV, `${turnRows.join('\n')}\n`, 'utf8');

  const summary = {
    specPath: path.relative(repoRoot, SPEC_PATH),
    specSha256,
    apiBase: API_BASE,
    isolationProof,
    endpoint: '/api/v1/agent/chat (plus explicit httpProbePath)',
    timestamp: new Date().toISOString(),
    overall: wilson95(totalPassed, cases.length),
    liveSubset: wilson95(livePassed, liveTotal),
    mockSubset: wilson95(mockPassed, mockTotal),
    p0LiveSubset: wilson95(p0LivePassed, p0LiveTotal),
    p0MockSubset: wilson95(p0MockPassed, p0MockTotal),
    falseOosRate: wilson95(falseOosCount, validInScopeTotal),
    turnHttpAndContractPassRate: wilson95(allTurnsPassedCount, allTurnsCount),
    turnExpectationPassRate: wilson95(turnsInPassedCasesCount, allTurnsCount),
    failedCases,
  };
  fs.writeFileSync(OUT_SUMMARY_JSON, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(summary, null, 2));
}

const isCliEntry = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isCliEntry) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
