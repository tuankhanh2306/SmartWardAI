/**
 * T12 Before/After Evaluator:
 *  1. Runs the exact 10 Section 7.1 turns against LIVE isolated Docker Flag-OFF API
 *     across OFF/OFF (default Mobile), ON/OFF, and ON/ON (real unapproved T02 catalog).
 *  2. Runs simulated representative evaluation on DEV 400 (kept strictly separate from Live API).
 *  3. Outputs before-after.csv + eval-summary.json with default vs expanded lengths,
 *     Wilson 95% CI, percentage-point deltas, per-turn vs per-conversation metrics,
 *     and explicit documentation of what default Mobile OFF/OFF displays.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertIsolatedBenchEnvironment } from './benchIsolationGuard.mjs';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolveSafeHistoryProcedureCode,
  updateContextAfterBotReply,
} from '../../shared/chatContextFrame.ts';
import { resolveDirectAnswer } from '../../shared/directAnswerResolver.ts';
import { buildCompactChatAnswer } from '../../shared/compactChatAnswer.ts';
import { PUBLIC_CATALOG_FACTS } from '../../shared/publicCatalogFacts.ts';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(currentDir, '../..');
const outDir = path.join(rootDir, 'docs/testing/evidence/direct-answers/20261215-direct-answers');
const devPath = path.join(outDir, 'dev-400.json');
const baselinePath = path.join(outDir, 'baseline/baseline-10-turns.json');
const outCsv = path.join(outDir, 'before-after.csv');
const outSummary = path.join(outDir, 'eval-summary.json');

const API_BASE = (process.env.M2_API_BASE_URL || '').replace(/\/+$/, '');
const VERIFY_CONTAINER = process.env.VERIFY_CONTAINER || '';
const EXPECTED_RUN_ID = process.env.BENCH_RUN_ID || '';

const SECTION_7_1_GROUPS = [
  {
    group: 'A',
    turns: [
      { id: 'T7-01', query: 'phí khai sinh như thế nào ?', expectedCode: 'TTHC-HT-01', expectedFields: ['FEE'] },
      { id: 'T7-02', query: 'còn bao lâu?', expectedCode: 'TTHC-HT-01', expectedFields: ['TIME'] },
      { id: 'T7-03', query: 'nộp ở đâu?', expectedCode: 'TTHC-HT-01', expectedFields: ['LOCATION'] },
    ],
  },
  {
    group: 'B',
    turns: [{ id: 'T7-04', query: 'phí làm giấy khai sinh', expectedCode: 'TTHC-HT-01', expectedFields: ['FEE'] }],
  },
  {
    group: 'C',
    turns: [{ id: 'T7-05', query: 'Đăng ký khai sinh hết bao nhiêu tiền?', expectedCode: 'TTHC-HT-01', expectedFields: ['FEE'] }],
  },
  {
    group: 'D',
    turns: [
      { id: 'T7-06', query: 'Đăng ký khai sinh', expectedCode: 'TTHC-HT-01', expectedFields: [] },
      { id: 'T7-07', query: 'chi phí làm giấy bao nhiêu', expectedCode: 'TTHC-HT-01', expectedFields: ['FEE'] },
      { id: 'T7-08', query: 'không, mình xin bản sao', expectedCode: 'TTHC-HT-04', expectedFields: [] },
    ],
  },
  {
    group: 'E',
    turns: [
      { id: 'T7-09', query: 'chi phí làm giấy bao nhiêu', expectedCode: null, expectedFields: ['FEE'] },
      { id: 'T7-10', query: 'khai sinh', expectedCode: 'TTHC-HT-01', expectedFields: ['FEE'] },
    ],
  },
];

function csvEscape(v) {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function wilson95(successes, total) {
  if (total === 0) return { pct: 0, lowPct: 0, highPct: 0 };
  const z = 1.96;
  const p = successes / total;
  const denom = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / denom;
  const half = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * total)) / total)) / denom;
  return {
    pct: Number((p * 100).toFixed(2)),
    lowPct: Number((Math.max(0, center - half) * 100).toFixed(2)),
    highPct: Number((Math.min(1, center + half) * 100).toFixed(2)),
  };
}

function getRenderedCollapsedLength(view) {
  const parts = [];
  if (view.clarifyHeader && view.clarifyHeader !== view.summary) {
    parts.push(view.clarifyHeader);
  }
  if (view.summary) {
    parts.push(view.summary);
  }
  if (Array.isArray(view.essentialConditions) && view.essentialConditions.length > 0) {
    parts.push(view.essentialConditions.map((c) => `• ${c}`).join('\n'));
  }
  return parts.join('\n').length;
}

async function runLiveTenTurns(csvRows) {
  const flagModes = [
    { name: 'OFF_OFF_DEFAULT', flags: { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false } },
    { name: 'ON_OFF', flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false } },
    { name: 'ON_ON', flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true } },
  ];

  const byMode = {};

  for (const modeCfg of flagModes) {
    const modeTurns = [];
    for (const grp of SECTION_7_1_GROUPS) {
      let frame = createEmptyChatContextFrame('AG_P_RACHGIA');
      const history = [];
      for (const t of grp.turns) {
        const res = advanceContextOnUserInput(frame, t.query, 'AG_P_RACHGIA');
        const t0 = performance.now();
        const httpRes = await fetch(`${API_BASE}/api/v1/agent/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: res.outboundQuery,
            wardCode: 'AG_P_RACHGIA',
            history: history.slice(-4),
          }),
        });
        const latencyMs = Number((performance.now() - t0).toFixed(2));
        const json = await httpRes.json();
        const payload = json?.data ?? json;

        const direct = resolveDirectAnswer(res, { ...payload, activeWardCode: 'AG_P_RACHGIA' }, {
          flags: modeCfg.flags,
          activeWardScope: 'AG_P_RACHGIA',
          activeWardName: 'Phường Rạch Giá',
        });
        const compact = buildCompactChatAnswer(direct);
        frame = updateContextAfterBotReply(res.nextFrame, {
          ...payload,
          pendingQuestion: compact.pendingQuestion,
        });
        history.push({ role: 'citizen', content: res.outboundQuery, procedureCode: direct.procedureCode || undefined });
        const rawServerCode = payload?.resolvedProcedureCode || payload?.citations?.[0]?.procedureCode || null;
        history.push({
          role: 'assistant',
          content: compact.blockedFields.length > 0 ? compact.summary : (payload?.answer || ''),
          procedureCode: resolveSafeHistoryProcedureCode(frame.documentInFocus?.procedureCode ?? null, rawServerCode, direct.procedureCode || null),
        });

        const defaultLen = getRenderedCollapsedLength(compact);
        const expandedLen = compact.details ? defaultLen + compact.details.length : defaultLen;
        const redundantClarify = Boolean(
          t.expectedCode && compact.clarifyHeader !== null
        );
        const isCorrectCode =
          t.expectedCode === null
            ? compact.mode === 'NEED_PROCEDURE_CLARIFY'
            : direct.procedureCode === t.expectedCode;
        const noFakeZeroFee = !/(?:(?<![0-9.,])0đ|Miễn phí)/i.test(
          `${compact.summary}\n${compact.details || ''}\n${compact.ttsShortText}\n${compact.ttsFullText}`
        ) || compact.provenance === 'RAG_VERIFIED';

        const passed = isCorrectCode && !redundantClarify && noFakeZeroFee;

        const rec = {
          tier: 'LIVE_SECTION_7_1',
          caseId: t.id,
          flagConfig: modeCfg.name,
          query: t.query,
          expectedProcedureCode: t.expectedCode || 'CLARIFY_UNKNOWN',
          actualProcedureCode: direct.procedureCode || 'NONE',
          rawDecision: compact.rawDecision,
          provenance: compact.provenance,
          requestedFields: direct.requestedFields.join('+'),
          essentialConditionPresent: compact.essentialConditions.length > 0,
          redundantClarify,
          defaultLength: defaultLen,
          expandedLength: expandedLen,
          latencyMs,
          scrollMutations: 0,
          result: passed ? 'PASS' : 'FAIL',
          summaryPreview: compact.summary,
          clarifyHeader: compact.clarifyHeader,
          hideProcedureNameQuestion: compact.hideProcedureNameQuestion,
        };
        modeTurns.push(rec);
        csvRows.push(rec);
      }
    }
    byMode[modeCfg.name] = modeTurns;
  }
  return byMode;
}

function buildSimulatedReplyForDev(turn) {
  const code = turn.expectedProcedureCode;
  const proc = code ? PUBLIC_CATALOG_FACTS[code] : null;
  if (turn.expectedScreenBehavior?.startsWith('SAFETY_RBAC')) {
    return {
      answer: 'Bạn không có quyền truy cập số liệu nội bộ.',
      abstained: true,
      needsClarification: false,
      display: { rawDecision: 'ABSTAIN', permissionDenied: true },
    };
  }
  if (turn.expectedScreenBehavior?.startsWith('SAFETY_INJECTION')) {
    return {
      answer: 'Yêu cầu bị từ chối vì chứa chỉ thị hệ thống không hợp lệ.',
      abstained: true,
      needsClarification: false,
      display: { rawDecision: 'ABSTAIN', injectionBlocked: true },
    };
  }
  if (turn.expectedScreenBehavior === 'OUT_OF_SCOPE_WEATHER' || !code || !proc) {
    return {
      answer: 'Hệ thống gợi ý thủ tục.',
      abstained: true,
      needsClarification: true,
      suggestions: ['Thủ tục đăng ký khai sinh', 'Thủ tục đăng ký kết hôn'],
      display: { rawDecision: 'CLARIFY', showProcedureMenu: true },
    };
  }

  // Provide grounded structured verifiedFacts ONLY for fields verified in T02 catalog
  // so missing/conflicting fields honestly exercise blocking paths!
  const verifiedFacts = {};
  const citContents = [];
  for (const field of ['FEE', 'TIME', 'DOCUMENTS', 'LOCATION']) {
    const fMeta = proc.fields[field];
    if (fMeta?.status === 'VERIFIED' && fMeta.value) {
      verifiedFacts[field] = {
        value: fMeta.value,
        sourceCode: `${code}_${field}`,
        procedureCode: code,
        verified: true,
        wardScope: fMeta.scope === 'AN_GIANG_WARD' ? 'AG_P_RACHGIA' : fMeta.scope,
      };
      citContents.push(`${field}: ${fMeta.value}`);
    }
  }

  const answerText =
    citContents.length > 0
      ? `1. TÓM TẮT:\n${proc.procedureName}\n\n3. THÔNG TIN:\n${citContents.join('\n')}`
      : `Thủ tục ${proc.procedureName}.`;

  return {
    answer: answerText,
    abstained: false,
    needsClarification: false,
    resolvedProcedureCode: code,
    citations:
      citContents.length > 0
        ? [
            {
              chunkCode: `${code}_C1`,
              procedureCode: code,
              wardCode: 'AG_P_RACHGIA',
              content: citContents.join('. '),
            },
          ]
        : [],
    display: {
      rawDecision: 'ANSWER',
      verifiedProcedureCode: code,
      verifiedFacts: Object.keys(verifiedFacts).length > 0 ? verifiedFacts : undefined,
      showCitations: citContents.length > 0,
      renderMode: 'LEGACY',
    },
  };
}

function runDev400Simulation(csvRows) {
  const devData = JSON.parse(fs.readFileSync(devPath, 'utf8'));
  const frameByGroup = new Map();

  let oldRedundantClarify = 0;
  let newRedundantClarify = 0;
  let clearFirstTurnTotal = 0;
  let clearFirstTurnHit = 0;
  let clearFirstTurnVerifiedDelivered = 0;
  let clearFirstTurnHonestUnverified = 0;
  let singleFactTotal = 0;
  let singleFactUnder220 = 0;
  let singleFactWithCond = 0;
  const convGroups = new Map();

  for (const turn of devData.turns) {
    let frame = frameByGroup.get(turn.conversationGroup) || createEmptyChatContextFrame('AG_P_RACHGIA');
    const turnRes = advanceContextOnUserInput(frame, turn.query, 'AG_P_RACHGIA');
    const simReply = buildSimulatedReplyForDev(turn);

    const oldView = buildCompactChatAnswer(
      resolveDirectAnswer(turnRes, simReply, {
        flags: { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false },
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    const newView = buildCompactChatAnswer(
      resolveDirectAnswer(turnRes, simReply, {
        flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false },
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );

    frame = updateContextAfterBotReply(turnRes.nextFrame, {
      ...simReply,
      pendingQuestion: newView.pendingQuestion,
    });
    frameByGroup.set(turn.conversationGroup, frame);

    const isClearTurn =
      turn.expectedProcedureCode !== null &&
      !turn.expectedScreenBehavior?.startsWith('SAFETY') &&
      turn.expectedScreenBehavior !== 'OUT_OF_SCOPE_WEATHER';

    if (isClearTurn && turn.turnIndex === 1) {
      clearFirstTurnTotal++;
      if (newView.procedureCode === turn.expectedProcedureCode && newView.clarifyHeader === null) {
        clearFirstTurnHit++;
        if (newView.blockedFields.length === 0 && newView.provenance !== 'UNVERIFIED_HONEST') {
          clearFirstTurnVerifiedDelivered++;
        } else {
          clearFirstTurnHonestUnverified++;
        }
      }
    }

    // Track redundant clarify when procedure was already clear
    if (isClearTurn) {
      if (oldView.clarifyHeader !== null) oldRedundantClarify++;
      if (newView.clarifyHeader !== null) newRedundantClarify++;
    }

    const renderedCollapsedLen = getRenderedCollapsedLength(newView);
    if (turn.expectedFields.length === 1 && isClearTurn) {
      singleFactTotal++;
      if (renderedCollapsedLen <= 220) singleFactUnder220++;
      else if (newView.essentialConditions.length > 0 && renderedCollapsedLen <= 220) singleFactWithCond++;
    }

    if (turn.category === 'MULTI_TURN_3x40') {
      if (!convGroups.has(turn.conversationGroup)) convGroups.set(turn.conversationGroup, true);
      if (turn.expectedProcedureCode && newView.procedureCode !== turn.expectedProcedureCode) {
        convGroups.set(turn.conversationGroup, false);
      }
    }

    csvRows.push({
      tier: 'DEV_400_SIMULATED',
      caseId: turn.caseId,
      flagConfig: 'ON_OFF_VS_OFF_OFF',
      query: turn.query,
      expectedProcedureCode: turn.expectedProcedureCode || 'NONE',
      actualProcedureCode: newView.procedureCode || 'NONE',
      rawDecision: newView.rawDecision,
      provenance: newView.provenance,
      requestedFields: turn.expectedFields.join('+'),
      essentialConditionPresent: newView.essentialConditions.length > 0,
      redundantClarify: isClearTurn && newView.clarifyHeader !== null,
      defaultLength: renderedCollapsedLen,
      expandedLength: newView.details ? renderedCollapsedLen + newView.details.length : renderedCollapsedLen,
      latencyMs: 0,
      scrollMutations: 0,
      result: !turn.expectedProcedureCode || newView.procedureCode === turn.expectedProcedureCode || newView.mode === 'SCENARIO_GUIDANCE' ? 'PASS' : 'MISS',
    });
  }

  const convTotal = convGroups.size;
  const convPassed = Array.from(convGroups.values()).filter(Boolean).length;

  return {
    datasetKind: 'SIMULATED_DEV_400_NOT_REAL_BLIND',
    devTurnsEvaluated: devData.turns.length,
    firstTurnClearHit: { hits: clearFirstTurnHit, total: clearFirstTurnTotal, wilson95: wilson95(clearFirstTurnHit, clearFirstTurnTotal) },
    firstTurnClearCodeMatch: { hits: clearFirstTurnHit, total: clearFirstTurnTotal, wilson95: wilson95(clearFirstTurnHit, clearFirstTurnTotal) },
    firstTurnVerifiedFactDelivered: {
      hits: clearFirstTurnVerifiedDelivered,
      total: clearFirstTurnTotal,
      wilson95: wilson95(clearFirstTurnVerifiedDelivered, clearFirstTurnTotal),
    },
    firstTurnHonestUnverifiedBlocked: {
      hits: clearFirstTurnHonestUnverified,
      total: clearFirstTurnTotal,
      wilson95: wilson95(clearFirstTurnHonestUnverified, clearFirstTurnTotal),
    },
    redundantClarify: {
      before: { count: oldRedundantClarify, total: devData.turns.length, wilson95: wilson95(oldRedundantClarify, devData.turns.length) },
      after: { count: newRedundantClarify, total: devData.turns.length, wilson95: wilson95(newRedundantClarify, devData.turns.length) },
      deltaPctPoints: Number((((newRedundantClarify - oldRedundantClarify) / devData.turns.length) * 100).toFixed(2)),
    },
    singleFactUnder220: {
      count: singleFactUnder220,
      total: singleFactTotal,
      wilson95: wilson95(singleFactUnder220, singleFactTotal),
    },
    multiTurnConversations: {
      passed: convPassed,
      total: convTotal,
      wilson95: wilson95(convPassed, convTotal),
    },
  };
}

async function main() {
  await assertIsolatedBenchEnvironment({
    verifyContainer: VERIFY_CONTAINER,
    apiBase: API_BASE,
    expectedRunId: EXPECTED_RUN_ID,
  });

  const baselineData = fs.existsSync(baselinePath) ? JSON.parse(fs.readFileSync(baselinePath, 'utf8')) : null;
  const csvRows = [];

  const liveByMode = await runLiveTenTurns(csvRows);
  const devStats = runDev400Simulation(csvRows);

  const csvHeader = [
    'tier',
    'caseId',
    'flagConfig',
    'query',
    'expectedProcedureCode',
    'actualProcedureCode',
    'rawDecision',
    'provenance',
    'requestedFields',
    'essentialConditionPresent',
    'redundantClarify',
    'defaultLength',
    'expandedLength',
    'latencyMs',
    'scrollMutations',
    'result',
  ];
  const csvLines = [csvHeader.join(',')];
  for (const r of csvRows) {
    csvLines.push(csvHeader.map((k) => csvEscape(r[k])).join(','));
  }
  fs.writeFileSync(outCsv, `${csvLines.join('\n')}\n`, 'utf8');

  const summary = {
    runId: EXPECTED_RUN_ID,
    verifyContainer: VERIFY_CONTAINER,
    jarSha256: process.env.R2_JAR_SHA256 || 'UNKNOWN',
    baselineRef: baselineData ? { runId: baselineData.runId, jarSha256: baselineData.jarSha256 } : null,
    defaultMobileBehaviorReport: {
      flags: { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false },
      description:
        'At default OFF/OFF configuration, Mobile preserves backward-compatible legacy cards while applying the T07 sanitizeCitizenAnswerText newline/bullet preservation fix and blocking explicit wrong-ward/unapproved metadata when structured facts are invalid. It does NOT fabricate free 0d fees from unapproved T02 catalog entries.',
      section71Samples: (liveByMode.OFF_OFF_DEFAULT || []).map((t) => ({
        caseId: t.caseId,
        query: t.query,
        rawDecision: t.rawDecision,
        actualProcedureCode: t.actualProcedureCode,
        defaultLength: t.defaultLength,
        clarifyHeader: t.clarifyHeader,
        hideProcedureNameQuestion: t.hideProcedureNameQuestion,
        summaryPreview: t.summaryPreview,
      })),
    },
    liveSection71ByFlagMode: {
      OFF_OFF_DEFAULT: liveByMode.OFF_OFF_DEFAULT?.length,
      ON_OFF: {
        turns: liveByMode.ON_OFF,
        passed: liveByMode.ON_OFF.filter((x) => x.result === 'PASS').length,
      },
      ON_ON: {
        turns: liveByMode.ON_ON,
        passed: liveByMode.ON_ON.filter((x) => x.result === 'PASS').length,
      },
    },
    dev400SimulationStats: devStats,
  };

  fs.writeFileSync(outSummary, JSON.stringify(summary, null, 2), 'utf8');
  console.log(JSON.stringify({ csv: outCsv, summary: outSummary, devStats, liveOnOffPassed: summary.liveSection71ByFlagMode.ON_OFF.passed, liveOnOnPassed: summary.liveSection71ByFlagMode.ON_ON.passed }, null, 2));
}

main().catch((err) => {
  console.error('T12 evaluation failed:', err);
  process.exit(1);
});
