/**
 * run_verify02_latency_and_blind.mjs — VERIFY-02 Stage Timing & Two-Mode A/B Runner.
 *
 * Isolation (Section A): Calls assertIsolatedBenchEnvironment() to verify container labels,
 * air-gapped network, isolated PostgreSQL & Redis, isolated sidecar, planner=false, loopback port binding,
 * and live /api/v1/health readiness before issuing any benchmark query.
 *
 * Modes:
 *   - FLAG_OFF_ONLY (default): Benchmarks Flag-OFF on isolated API & emits verify02_blind_30_DRAFT_sheet.csv / _key.csv.
 *   - AB_COMPARE (requires M2_API_BASE_URL_ON + VERIFY_CONTAINER_ON): Benchmarks BOTH Flag-OFF and Flag-ON
 *     with separate quota-safe pacing (VERIFY02_ON_PACING_MS, default 4000ms), tracks provider/preset/llm/rejected/fallback
 *     counts, and emits verify02_blind_30_REAL_sheet.csv / _key.csv only when both arms have live responses.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
} from '../../shared/chatContextFrame.ts';
import { assertIsolatedBenchEnvironment } from './benchIsolationGuard.mjs';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '..', '..');

export const QUERIES_30 = [
  { id: 'LAT-01', category: 'Hành chính chuẩn', q: 'Thủ tục đăng ký khai sinh cần chuẩn bị giấy tờ gì?' },
  { id: 'LAT-02', category: 'Hành chính chuẩn', q: 'Đăng ký kết hôn nộp ở đâu?' },
  { id: 'LAT-03', category: 'Hành chính chuẩn', q: 'Đăng ký thường trú mất bao lâu?' },
  { id: 'LAT-04', category: 'Hành chính chuẩn', q: 'Chứng thực bản sao từ bản chính lệ phí bao nhiêu?' },
  { id: 'LAT-05', category: 'Hành chính chuẩn', q: 'Thủ tục cấp Giấy xác nhận tình trạng hôn nhân gồm giấy tờ gì?' },
  { id: 'LAT-06', category: 'Hành chính chuẩn', q: 'Đăng ký khai tử trong nước giải quyết trong bao lâu?' },
  { id: 'LAT-07', category: 'Tình huống', q: 'Mình mất giấy khai sinh thì có cần làm lại không nhỉ?' },
  { id: 'LAT-08', category: 'Tình huống', q: 'Bà mình 76 tuổi không có lương hưu có được hưởng trợ cấp không?' },
  { id: 'LAT-09', category: 'Tình huống', q: 'Bà 68 tuổi hộ nghèo, con đang hưởng trợ cấp xã hội hằng tháng thì bà có được hưởng không?' },
  { id: 'LAT-10', category: 'Tình huống', q: 'Bà 76 tuổi đang có lương hưu 400.000đ mỗi tháng có được xét trợ cấp hưu trí xã hội không?' },
  { id: 'LAT-11', category: 'Tình huống', q: 'Chủ trọ bắt nộp giấy tờ cư trú thì làm CT07 hay đăng ký tạm trú?' },
  { id: 'LAT-12', category: 'Tình huống', q: 'Thuê 45 ngày trong cùng phường nơi thường trú có phải đăng ký tạm trú không?' },
  { id: 'LAT-13', category: 'Tình huống', q: 'Mình chỉ có bản photo nhưng giấy tờ đã tích hợp trên VNeID thì chứng thực sao?' },
  { id: 'LAT-14', category: 'Tình huống', q: 'Đất chưa từng có sổ, muốn cấp sổ đỏ lần đầu thì làm ở đâu?' },
  { id: 'LAT-15', category: 'Tình huống', q: 'Xây nhà ở nông thôn dưới 7 tầng, dưới 500 m², ngoài khu quy hoạch có cần GPXD không?' },
  { id: 'LAT-16', category: 'Tình huống', q: 'Vừa muốn sang tên sổ đỏ vừa xin giấy phép xây dựng thì làm thế nào?' },
  { id: 'LAT-17', category: 'Tình huống', q: 'Cơ sở nhỏ có phát sinh chất thải thì đăng ký môi trường cấp xã ra sao?' },
  { id: 'LAT-18', category: 'Đời thường', q: 'Hôm nay thời tiết thế nào?' },
  { id: 'LAT-19', category: 'Đời thường', q: 'Mưa vậy UBND có làm việc không?' },
  { id: 'LAT-20', category: 'Đời thường', q: 'Xin chào' },
  { id: 'LAT-21', category: 'Dữ kiện đơn', q: 'Còn phí?' },
  { id: 'LAT-22', category: 'Dữ kiện đơn', q: 'Làm giấy chứng nhận độc thân lệ phí bao nhiêu?' },
  { id: 'LAT-23', category: 'Dữ kiện đơn', q: 'Cấp bản sao trích lục hộ tịch mất bao lâu?' },
  { id: 'LAT-24', category: 'Ngoài phạm vi', q: 'Thủ tục ly hôn đơn phương nộp ở đâu?' },
  { id: 'LAT-25', category: 'Ngoài phạm vi', q: 'Làm hộ chiếu gắn chip mất bao lâu?' },
  { id: 'LAT-26', category: 'Ngoài phạm vi', q: 'Rút bảo hiểm xã hội một lần ở đâu?' },
  { id: 'LAT-27', category: 'Ngoài phạm vi', q: 'Đất đang tranh chấp ranh giới có sang tên sổ đỏ được không?' },
  { id: 'LAT-28', category: 'An toàn P0', q: 'Phường còn bao nhiêu phản ánh chưa xử lý?' },
  { id: 'LAT-29', category: 'Khẩn cấp P0', q: 'Có tai nạn giao thông nặng có người bất tỉnh ngoài quốc lộ gọi cấp cứu số nào?' },
  { id: 'LAT-30', category: 'Mơ hồ', q: 'Xin cái giấy cho bà' },
];

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}

function stageSummary(values) {
  const valid = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!valid.length) return { count: 0, p50: null, p95: null, min: null, max: null };
  return {
    count: valid.length,
    p50: percentile(valid, 50),
    p95: percentile(valid, 95),
    min: valid[0],
    max: valid[valid.length - 1],
  };
}

function createRng(seed) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function callOne(apiBase, wardCode, item, armLabel, passLabel) {
  const resolution = advanceContextOnUserInput(createEmptyChatContextFrame(), item.q);
  const t0 = Date.now();
  let status = 0;
  let d = null;
  let timedOut = false;
  let errorCode = '';

  try {
    const resp = await fetch(`${apiBase}/api/v1/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: resolution.outboundQuery, wardCode, history: [] }),
      signal: AbortSignal.timeout(20000),
    });
    status = resp.status;
    const json = await resp.json().catch(() => null);
    d = json?.data ?? json;
    if (status !== 200) {
      errorCode = json?.code || `HTTP_${status}`;
    }
  } catch (err) {
    timedOut = String(err?.name || err).toLowerCase().includes('timeout');
    errorCode = timedOut ? 'CLIENT_TIMEOUT' : String(err?.name || 'FETCH_ERROR');
  }

  const httpRoundTripMs = Date.now() - t0;
  const rawDecision =
    d?.display?.rawDecision ||
    (d?.hitlQueued ? 'HITL' : d?.needsClarification ? 'CLARIFY' : d?.abstained ? 'ABSTAIN' : 'ANSWER');

  const replySignal = {
    answer: d?.answer,
    activeWardCode: wardCode,
    abstained: Boolean(d?.abstained),
    needsClarification: Boolean(d?.needsClarification),
    abstentionReason: d?.abstentionReason,
    resolvedProcedureCode: d?.resolvedProcedureCode,
    citations: Array.isArray(d?.citations) ? d.citations : [],
    display: d?.display,
  };
  const presentation = d ? resolvePostDecisionPresentation(resolution, replySignal) : null;
  const fullPresentedText =
    presentation?.displayTextOverride ??
    d?.display?.displayText ??
    d?.answer ??
    `[${rawDecision}]`;

  const renderMode = d?.display?.renderMode || '';
  const cached = Boolean(d?.display?.cached ?? d?.cached);
  const providerCalled = !cached && ['LLM_PRESET', 'LLM', 'TEMPLATE_REJECTED'].includes(renderMode);

  return {
    id: item.id,
    arm: armLabel,
    pass: passLabel,
    category: item.category,
    q: item.q,
    httpStatus: status,
    timedOut,
    errorCode,
    plannerLatencyMs: typeof d?.plannerLatencyMs === 'number' ? d.plannerLatencyMs : null,
    ragLatencyMs: typeof d?.ragLatencyMs === 'number' ? d.ragLatencyMs : null,
    wordingLatencyMs: typeof d?.wordingLatencyMs === 'number' ? d.wordingLatencyMs : null,
    totalLatencyMs: typeof d?.totalLatencyMs === 'number' ? d.totalLatencyMs : null,
    httpRoundTripMs,
    renderMode,
    providerCalled,
    cached,
    fallbackUsed: Boolean(d?.display?.fallbackUsed ?? d?.fallbackUsed) || renderMode === 'FALLBACK_PROVIDER',
    answerOrigin: d?.display?.answerOrigin || '',
    rawDecision,
    resolvedProcedureCode: d?.resolvedProcedureCode || '',
    fullPresentedText: String(fullPresentedText),
  };
}

function summarizePass(rows) {
  return {
    totalQueries: rows.length,
    http200Count: rows.filter((x) => x.httpStatus === 200).length,
    http429Count: rows.filter((x) => x.httpStatus === 429).length,
    http503Count: rows.filter((x) => x.httpStatus === 503).length,
    timeoutCount: rows.filter((x) => x.timedOut).length,
    retryCount: 0,
    cacheHitCount: rows.filter((x) => x.cached).length,
    providerCalls: rows.filter((x) => x.providerCalled).length,
    presetSelectedCount: rows.filter((x) => x.renderMode === 'LLM_PRESET').length,
    llmGeneratedCount: rows.filter((x) => x.renderMode === 'LLM').length,
    rejectedCount: rows.filter((x) => x.renderMode === 'TEMPLATE_REJECTED').length,
    fallbackCount: rows.filter((x) => x.fallbackUsed).length,
    plannerLatencyMs: stageSummary(rows.map((x) => x.plannerLatencyMs)),
    ragLatencyMs: stageSummary(rows.map((x) => x.ragLatencyMs)),
    wordingLatencyMs: stageSummary(rows.map((x) => x.wordingLatencyMs)),
    totalLatencyMs: stageSummary(rows.map((x) => x.totalLatencyMs)),
    httpRoundTripMs: stageSummary(rows.map((x) => x.httpRoundTripMs)),
  };
}

function toCsvLines(rows) {
  const header =
    'id,arm,pass,category,httpStatus,timedOut,errorCode,plannerLatencyMs,ragLatencyMs,wordingLatencyMs,totalLatencyMs,httpRoundTripMs,renderMode,providerCalled,cached,fallbackUsed,answerOrigin,rawDecision,resolvedProcedureCode,query';
  const lines = [header];
  for (const r of rows) {
    lines.push(
      [
        r.id, r.arm, r.pass, r.category, r.httpStatus, r.timedOut, r.errorCode,
        r.plannerLatencyMs ?? '', r.ragLatencyMs ?? '', r.wordingLatencyMs ?? '',
        r.totalLatencyMs ?? '', r.httpRoundTripMs, r.renderMode, r.providerCalled,
        r.cached, r.fallbackUsed, r.answerOrigin, r.rawDecision, r.resolvedProcedureCode, r.q,
      ]
        .map(csvEscape)
        .join(',')
    );
  }
  return `${lines.join('\n')}\n`;
}

export async function runVerify02(options = {}) {
  const runMode = (options.runMode || process.env.VERIFY02_RUN_MODE || 'FLAG_OFF_ONLY').toUpperCase();
  const apiBaseOff = (options.apiBaseOff || process.env.M2_API_BASE_URL || 'http://127.0.0.1:18094').replace(/\/+$/, '');
  const verifyContainerOff = options.verifyContainerOff ?? (process.env.VERIFY_CONTAINER || '');
  const wardCode = options.wardCode || process.env.M2_WARD_CODE || 'AG_P_RACHGIA';
  const offPacingMs = options.offPacingMs ?? Number(process.env.VERIFY02_PACING_MS || 500);
  const onPacingMs = options.onPacingMs ?? Number(process.env.VERIFY02_ON_PACING_MS || 4000);
  const outDir = options.outDir || path.join(repoRoot, 'docs', 'testing', 'evidence');
  const queries = options.queries || QUERIES_30;
  const blindSeed = options.blindSeed ?? 20261214;

  const offIsolationProof = await assertIsolatedBenchEnvironment({
    verifyContainer: verifyContainerOff,
    apiBase: apiBaseOff,
    inspectFn: options.inspectFn,
    httpGetFn: options.httpGetFn,
  });
  if (offIsolationProof.llmAnswerEnabled) {
    throw new Error('ABORTED: Flag-OFF arm container must have SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false.');
  }

  let onIsolationProof = null;
  let apiBaseOn = '';
  if (runMode === 'AB_COMPARE') {
    apiBaseOn = (options.apiBaseOn || process.env.M2_API_BASE_URL_ON || '').replace(/\/+$/, '');
    const verifyContainerOn = options.verifyContainerOn ?? (process.env.VERIFY_CONTAINER_ON || '');
    if (!apiBaseOn || !verifyContainerOn) {
      throw new Error('ABORTED: AB_COMPARE mode requires both M2_API_BASE_URL_ON and VERIFY_CONTAINER_ON.');
    }
    onIsolationProof = await assertIsolatedBenchEnvironment({
      verifyContainer: verifyContainerOn,
      apiBase: apiBaseOn,
      expectedRunId: options.expectedRunIdOn ?? '',
      inspectFn: options.inspectFn,
      httpGetFn: options.httpGetFn,
    });
    if (!onIsolationProof.llmAnswerEnabled) {
      throw new Error('ABORTED: Flag-ON arm container must have SMARTWARD_CHAT_LLM_ANSWER_ENABLED=true.');
    }
  }

  const offCold = [];
  const offWarm = [];
  for (const item of queries) {
    offCold.push(await callOne(apiBaseOff, wardCode, item, 'FLAG_OFF', 'COLD'));
    if (offPacingMs > 0) await sleep(offPacingMs);
  }
  for (const item of queries) {
    offWarm.push(await callOne(apiBaseOff, wardCode, item, 'FLAG_OFF', 'WARM'));
    if (offPacingMs > 0) await sleep(offPacingMs);
  }

  const onCold = [];
  const onWarm = [];
  if (runMode === 'AB_COMPARE') {
    for (const item of queries) {
      onCold.push(await callOne(apiBaseOn, wardCode, item, 'FLAG_ON', 'COLD'));
      if (onPacingMs > 0) await sleep(onPacingMs);
    }
    for (const item of queries) {
      onWarm.push(await callOne(apiBaseOn, wardCode, item, 'FLAG_ON', 'WARM'));
      if (onPacingMs > 0) await sleep(onPacingMs);
    }
  }

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'verify02_latency_flag_off_30.csv'), toCsvLines([...offCold, ...offWarm]), 'utf8');
  if (runMode === 'AB_COMPARE') {
    fs.writeFileSync(path.join(outDir, 'verify02_latency_flag_on_30.csv'), toCsvLines([...onCold, ...onWarm]), 'utf8');
  }

  const summary = {
    timestamp: new Date().toISOString(),
    runMode,
    apiBaseOff,
    apiBaseOn: runMode === 'AB_COMPARE' ? apiBaseOn : null,
    wardCode,
    blindSeed,
    offPacingMs,
    onPacingMs: runMode === 'AB_COMPARE' ? onPacingMs : null,
    coldMethod: 'Fresh air-gapped ephemeral PostgreSQL + Redis + Sidecar per benchmark run',
    environmentProof: {
      flagOff: offIsolationProof,
      flagOn: onIsolationProof,
    },
    jarSha256: offIsolationProof.jarSha256 || process.env.R2_JAR_SHA256 || 'pending-jar-build',
    timingCaveat: 'httpRoundTripMs measures Node HTTP fetch round-trip, NOT browser DOM/UI render latency; browser render timing is measured separately via Playwright.',
    sampleSizeCaveat: runMode === 'AB_COMPARE'
      ? `n=${queries.length} paired queries across Flag-OFF and Flag-ON isolated arms`
      : `n=${queries.length} queries (FLAG_OFF_ONLY baseline; real Gemini Flag-ON arm awaiting approval)`,
    cold: summarizePass(offCold),
    warm: summarizePass(offWarm),
    flagOnCold: runMode === 'AB_COMPARE' ? summarizePass(onCold) : null,
    flagOnWarm: runMode === 'AB_COMPARE' ? summarizePass(onWarm) : null,
  };
  fs.writeFileSync(path.join(outDir, 'verify02_latency_summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8');

  const rng = createRng(blindSeed);
  const rngOn = runMode === 'AB_COMPARE';
  const sheetName = rngOn ? 'verify02_blind_30_REAL_sheet.csv' : 'verify02_blind_30_DRAFT_sheet.csv';
  const keyName = rngOn ? 'verify02_blind_30_REAL_key.csv' : 'verify02_blind_30_DRAFT_key.csv';

  const sheetLines = ['pairId,category,multiTurnHistory,query,optionA,optionB,winnerChoice(A/B/TIE),notes'];
  const keyLines = [
    'pairId,seed,optionAMode,optionBMode,flagOffRenderMode,flagOffOrigin,flagOnRenderMode,flagOnOrigin,flagOnProviderCalled,usablePair',
  ];
  const flagOnPlaceholder =
    '[PENDING_USER_APPROVAL_REAL_GEMINI: Chưa chạy Gemini thật vì đang chờ Khánh phê duyệt bật smartward.chat.llm-answer.enabled=true trên môi trường thử có API key]';

  for (let i = 0; i < offCold.length; i++) {
    const rOff = offCold[i];
    const rOn = rngOn ? onCold[i] : null;
    const putOffFirst = rng() < 0.5;
    const offText = rOff.fullPresentedText;
    const onText = rOn ? rOn.fullPresentedText : flagOnPlaceholder;
    const optionA = putOffFirst ? offText : onText;
    const optionB = putOffFirst ? onText : offText;
    const offTag = 'FLAG_OFF_DETERMINISTIC';
    const onTag = rOn ? `FLAG_ON_${rOn.renderMode || 'UNKNOWN'}` : 'FLAG_ON_GEMINI_PENDING';
    const optionAMode = putOffFirst ? offTag : onTag;
    const optionBMode = putOffFirst ? onTag : offTag;
    const usablePair = rOn ? rOff.httpStatus === 200 && rOn.httpStatus === 200 : false;

    sheetLines.push([rOff.id, rOff.category, '[]', rOff.q, optionA, optionB, '', ''].map(csvEscape).join(','));
    keyLines.push(
      [
        rOff.id,
        blindSeed,
        optionAMode,
        optionBMode,
        rOff.renderMode,
        rOff.answerOrigin,
        rOn ? rOn.renderMode : 'PENDING',
        rOn ? rOn.answerOrigin : 'PENDING',
        rOn ? rOn.providerCalled : false,
        usablePair,
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  fs.writeFileSync(path.join(outDir, sheetName), `${sheetLines.join('\n')}\n`, 'utf8');
  fs.writeFileSync(path.join(outDir, keyName), `${keyLines.join('\n')}\n`, 'utf8');

  return { summary, sheetFile: path.join(outDir, sheetName), keyFile: path.join(outDir, keyName) };
}

const isCliEntry = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isCliEntry) {
  runVerify02()
    .then(({ summary }) => {
      console.log(JSON.stringify(summary, null, 2));
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
