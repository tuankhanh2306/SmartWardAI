/**
 * run_verify02_latency_and_blind.mjs — VERIFY-02 Stage Timing (Cold vs Warm, 30 Queries)
 * & Un-truncated 30-Pair Blind Grading Draft Export.
 *
 * Precondition (ISOLATED BENCHMARK ONLY — NEVER touches core smartward-redis):
 *   Use frontend/scripts/run_r2_isolated_bench_env.ps1 which provisions a brand-new empty
 *   ephemeral Redis container (`smartward-bench-redis-<runId>`, label
 *   `smartward.role=ephemeral-benchmark-redis`) wired into `smartward-m2-verify` (port 18094).
 *
 * Captures per-query:
 *   plannerLatencyMs, ragLatencyMs, wordingLatencyMs, totalLatencyMs, httpRoundTripMs,
 *   renderMode, cached, fallbackUsed, httpStatus, http429, http503, timeouts, errorCode.
 *
 * Note: Timeout configuration is NOT altered (uses observation timeout 20000ms).
 *       httpRoundTripMs measures HTTP round-trip only (NOT browser DOM/UI render latency).
 *       Benchmark container runs with RATE_LIMIT_RPM=600 (documented in summary JSON).
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
} from '../../shared/chatContextFrame.ts';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '..', '..');

const API_BASE = (process.env.M2_API_BASE_URL || 'http://127.0.0.1:18094').replace(/\/+$/, '');
const VERIFY_CONTAINER = process.env.VERIFY_CONTAINER || 'smartward-m2-verify';
const WARD_CODE = process.env.M2_WARD_CODE || 'AG_P_RACHGIA';
const PACING_MS = Number(process.env.VERIFY02_PACING_MS || 500);
const OUT_LATENCY_CSV = path.join(repoRoot, 'docs', 'testing', 'evidence', 'verify02_latency_flag_off_30.csv');
const OUT_SUMMARY_JSON = path.join(repoRoot, 'docs', 'testing', 'evidence', 'verify02_latency_summary.json');
const OUT_BLIND_SHEET = path.join(repoRoot, 'docs', 'testing', 'evidence', 'verify02_blind_30_DRAFT_sheet.csv');
const OUT_BLIND_KEY = path.join(repoRoot, 'docs', 'testing', 'evidence', 'verify02_blind_30_DRAFT_key.csv');

function assertIsolatedBenchmarkRedis() {
  const apiEnvRaw = execFileSync(
    'docker',
    ['inspect', VERIFY_CONTAINER, '--format', '{{range .Config.Env}}{{println .}}{{end}}'],
    { encoding: 'utf8' }
  );
  let redisHost = '';
  for (const line of apiEnvRaw.split(/\r?\n/)) {
    if (line.startsWith('REDIS_HOST=')) {
      redisHost = line.slice('REDIS_HOST='.length).trim();
    }
  }
  if (!redisHost || redisHost === 'smartward-redis' || redisHost === 'redis' || !redisHost.startsWith('smartward-bench-redis-')) {
    throw new Error(
      `ABORTED (R2-03 guard): Container "${VERIFY_CONTAINER}" REDIS_HOST="${redisHost}" is NOT an isolated ephemeral benchmark Redis (must start with "smartward-bench-redis-"). Core Redis is protected.`
    );
  }
  const labelsRaw = execFileSync(
    'docker',
    ['inspect', redisHost, '--format', '{{json .Config.Labels}}'],
    { encoding: 'utf8' }
  ).trim();
  const labels = JSON.parse(labelsRaw || '{}');
  if (labels['smartward.role'] !== 'ephemeral-benchmark-redis' || !labels['smartward.bench.run']) {
    throw new Error(
      `ABORTED (R2-03 guard): Redis container "${redisHost}" lacks required ephemeral labels (smartward.role=ephemeral-benchmark-redis & smartward.bench.run).`
    );
  }
  return {
    verifyContainer: VERIFY_CONTAINER,
    redisContainer: redisHost,
    benchRunId: labels['smartward.bench.run'],
    benchRoleLabel: labels['smartward.role'],
    coreRedisUntouchedProof: process.env.CORE_REDIS_DBSIZE_PROOF || 'verified-by-harness',
  };
}

const QUERIES_30 = [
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

async function callOne(item, passLabel) {
  const resolution = advanceContextOnUserInput(createEmptyChatContextFrame(), item.q);
  const t0 = Date.now();
  let status = 0;
  let d = null;
  let timedOut = false;
  let errorCode = '';

  try {
    const resp = await fetch(`${API_BASE}/api/v1/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: resolution.outboundQuery, wardCode: WARD_CODE, history: [] }),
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
    activeWardCode: WARD_CODE,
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

  return {
    id: item.id,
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
    renderMode: d?.display?.renderMode || '',
    cached: Boolean(d?.display?.cached ?? d?.cached),
    fallbackUsed: Boolean(d?.display?.fallbackUsed ?? d?.fallbackUsed),
    answerOrigin: d?.display?.answerOrigin || '',
    rawDecision,
    resolvedProcedureCode: d?.resolvedProcedureCode || '',
    fullBackendDisplayText: String(d?.display?.displayText || d?.answer || ''),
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
    cacheHitCount: rows.filter((x) => x.cached).length,
    fallbackCount: rows.filter((x) => x.fallbackUsed).length,
    plannerLatencyMs: stageSummary(rows.map((x) => x.plannerLatencyMs)),
    ragLatencyMs: stageSummary(rows.map((x) => x.ragLatencyMs)),
    wordingLatencyMs: stageSummary(rows.map((x) => x.wordingLatencyMs)),
    totalLatencyMs: stageSummary(rows.map((x) => x.totalLatencyMs)),
    httpRoundTripMs: stageSummary(rows.map((x) => x.httpRoundTripMs)),
  };
}

async function main() {
  const envProof = assertIsolatedBenchmarkRedis();
  const coldRows = [];
  const warmRows = [];

  for (const item of QUERIES_30) {
    coldRows.push(await callOne(item, 'COLD'));
    if (PACING_MS > 0) await sleep(PACING_MS);
  }
  for (const item of QUERIES_30) {
    warmRows.push(await callOne(item, 'WARM'));
    if (PACING_MS > 0) await sleep(PACING_MS);
  }

  const allRows = [...coldRows, ...warmRows];
  const header =
    'id,pass,category,httpStatus,timedOut,errorCode,plannerLatencyMs,ragLatencyMs,wordingLatencyMs,totalLatencyMs,httpRoundTripMs,renderMode,cached,fallbackUsed,answerOrigin,rawDecision,resolvedProcedureCode,query';
  const csvLines = [header];
  for (const r of allRows) {
    csvLines.push(
      [
        r.id,
        r.pass,
        r.category,
        r.httpStatus,
        r.timedOut,
        r.errorCode,
        r.plannerLatencyMs ?? '',
        r.ragLatencyMs ?? '',
        r.wordingLatencyMs ?? '',
        r.totalLatencyMs ?? '',
        r.httpRoundTripMs,
        r.renderMode,
        r.cached,
        r.fallbackUsed,
        r.answerOrigin,
        r.rawDecision,
        r.resolvedProcedureCode,
        r.q,
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  fs.mkdirSync(path.dirname(OUT_LATENCY_CSV), { recursive: true });
  fs.writeFileSync(OUT_LATENCY_CSV, `${csvLines.join('\n')}\n`, 'utf8');

  const summary = {
    timestamp: new Date().toISOString(),
    apiBase: API_BASE,
    wardCode: WARD_CODE,
    pacingMs: PACING_MS,
    coldMethod: 'Fresh empty ephemeral Redis container per benchmark run (ZERO FLUSHALL on core smartward-redis)',
    coldReproCommand: 'powershell -File frontend/scripts/run_r2_isolated_bench_env.ps1 -Command "node frontend/node_modules/tsx/dist/cli.mjs frontend/scripts/run_verify02_latency_and_blind.mjs"',
    environmentProof: envProof,
    containerConfigNote:
      'smartward-m2-verify (-m 640m, SPRING_PROFILES_ACTIVE=dev, SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false, RATE_LIMIT_RPM=600, timeout config unchanged)',
    jarSha256: process.env.R2_JAR_SHA256 || 'pending-jar-build',
    timingCaveat: 'httpRoundTripMs measures Node HTTP fetch round-trip, NOT browser DOM/UI render latency; browser render timing is measured separately via Playwright.',
    sampleSizeCaveat: 'n=30 queries (small benchmark sample; real Gemini Flag-ON arm NOT executed yet)',
    cold: summarizePass(coldRows),
    warm: summarizePass(warmRows),
  };
  fs.writeFileSync(OUT_SUMMARY_JSON, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');

  // Un-truncated 30-pair DRAFT sheet & key (seed=20261214; strictly draft until real Gemini M3-02 runs)
  const rng = createRng(20261214);
  const sheetLines = ['pairId,category,multiTurnHistory,query,optionA,optionB,winnerChoice(A/B/TIE),notes'];
  const keyLines = ['pairId,seed,optionAMode,optionBMode,draftStatus,flagOffDecision,flagOffOrigin,flagOffRenderMode'];
  const flagOnPlaceholder =
    '[PENDING_USER_APPROVAL_REAL_GEMINI: Chưa chạy Gemini thật vì đang chờ Khánh phê duyệt bật smartward.chat.llm-answer.enabled=true trên môi trường thử có API key]';

  for (const r of coldRows) {
    const putOffFirst = rng() < 0.5;
    const flagOffFull = r.fullPresentedText;
    const optionA = putOffFirst ? flagOffFull : flagOnPlaceholder;
    const optionB = putOffFirst ? flagOnPlaceholder : flagOffFull;
    const optionAMode = putOffFirst ? 'FLAG_OFF_M3_01' : 'FLAG_ON_GEMINI_PENDING';
    const optionBMode = putOffFirst ? 'FLAG_ON_GEMINI_PENDING' : 'FLAG_OFF_M3_01';
    sheetLines.push([r.id, r.category, '[]', r.q, optionA, optionB, '', ''].map(csvEscape).join(','));
    keyLines.push(
      [r.id, 20261214, optionAMode, optionBMode, 'PENDING_USER_APPROVAL_REAL_GEMINI', r.rawDecision, r.answerOrigin, r.renderMode]
        .map(csvEscape)
        .join(',')
    );
  }
  fs.writeFileSync(OUT_BLIND_SHEET, `${sheetLines.join('\n')}\n`, 'utf8');
  fs.writeFileSync(OUT_BLIND_KEY, `${keyLines.join('\n')}\n`, 'utf8');

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
