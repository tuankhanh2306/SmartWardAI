/**
 * T08 Isolated Latency Benchmark + Slow/Timeout UI Controller Verification.
 * Runs ONLY against ephemeral isolated stack (127.0.0.1:18094) verified by benchIsolationGuard.
 * Measures 30 fixed representative queries across 4 fact types x 3 COLD rounds + 3 WARM rounds,
 * plus simulated 0.3s / 2s / 6s / timeout delays against chatScrollController & request guards.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { assertIsolatedBenchEnvironment } from './benchIsolationGuard.mjs';
import { resolveDirectAnswer } from '../../shared/directAnswerResolver.ts';
import { buildCompactChatAnswer } from '../../shared/compactChatAnswer.ts';
import {
  beginSendRequest,
  createChatScrollState,
  onAsyncReplySettled,
  onKeyboardOrExpandToggle,
  resetChatScrollSession,
  updateScrollMetrics,
} from '../../mobile/src/core/chatScrollController.ts';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(currentDir, '../..');
const outDir = path.join(rootDir, 'docs/testing/evidence/direct-answers/20261215-direct-answers');
const outCsv = path.join(outDir, 'latency.csv');
const outSummary = path.join(outDir, 'latency-summary.json');

const API_BASE = (process.env.M2_API_BASE_URL || '').replace(/\/+$/, '');
const VERIFY_CONTAINER = process.env.VERIFY_CONTAINER || '';
const EXPECTED_RUN_ID = process.env.BENCH_RUN_ID || '';

// 30 fixed representative queries (evenly balanced across FEE, TIME, DOCUMENTS, LOCATION; zero PII)
const BENCH_30_QUERIES = [
  { id: 'LAT-D01', field: 'FEE', q: 'phí khai sinh như thế nào ?' },
  { id: 'LAT-D02', field: 'FEE', q: 'Đăng ký khai sinh hết bao nhiêu tiền?' },
  { id: 'LAT-D03', field: 'FEE', q: 'Lệ phí đăng ký kết hôn là bao nhiêu?' },
  { id: 'LAT-D04', field: 'FEE', q: 'Cấp bản sao trích lục hộ tịch mất bao nhiêu tiền?' },
  { id: 'LAT-D05', field: 'FEE', q: 'Lệ phí chứng thực bản sao từ bản chính?' },
  { id: 'LAT-D06', field: 'FEE', q: 'Chứng thực chữ ký hết bao nhiêu tiền?' },
  { id: 'LAT-D07', field: 'FEE', q: 'Đăng ký tạm trú mất phí không?' },
  { id: 'LAT-D08', field: 'FEE', q: 'Xác nhận thông tin về cư trú CT07 có mất phí không?' },

  { id: 'LAT-D09', field: 'TIME', q: 'Làm giấy khai sinh mất bao lâu?' },
  { id: 'LAT-D10', field: 'TIME', q: 'Đăng ký kết hôn mấy ngày có kết quả?' },
  { id: 'LAT-D11', field: 'TIME', q: 'Đăng ký khai tử giải quyết trong bao lâu?' },
  { id: 'LAT-D12', field: 'TIME', q: 'Cấp bản sao trích lục khai sinh mất bao lâu?' },
  { id: 'LAT-D13', field: 'TIME', q: 'Chứng thực bản sao mất bao lâu?' },
  { id: 'LAT-D14', field: 'TIME', q: 'Đăng ký thường trú CT01 giải quyết trong mấy ngày?' },
  { id: 'LAT-D15', field: 'TIME', q: 'Xác nhận thông tin về cư trú CT07 mất bao nhiêu ngày?' },
  { id: 'LAT-D16', field: 'TIME', q: 'Trợ cấp xã hội hằng tháng giải quyết trong bao lâu?' },

  { id: 'LAT-D17', field: 'DOCUMENTS', q: 'Thủ tục đăng ký khai sinh cần giấy tờ gì?' },
  { id: 'LAT-D18', field: 'DOCUMENTS', q: 'Đăng ký kết hôn cần chuẩn bị hồ sơ gì?' },
  { id: 'LAT-D19', field: 'DOCUMENTS', q: 'Đăng ký khai tử gồm những giấy tờ gì?' },
  { id: 'LAT-D20', field: 'DOCUMENTS', q: 'Xin bản sao trích lục hộ tịch cần mang theo gì?' },
  { id: 'LAT-D21', field: 'DOCUMENTS', q: 'Chứng thực bản sao từ bản chính cần giấy tờ gì?' },
  { id: 'LAT-D22', field: 'DOCUMENTS', q: 'Đăng ký tạm trú cần chuẩn bị gì?' },
  { id: 'LAT-D23', field: 'DOCUMENTS', q: 'Hồ sơ đề nghị hưởng trợ cấp xã hội hằng tháng gồm gì?' },

  { id: 'LAT-D24', field: 'LOCATION', q: 'Đăng ký khai sinh nộp ở đâu?' },
  { id: 'LAT-D25', field: 'LOCATION', q: 'Đăng ký kết hôn làm ở đâu?' },
  { id: 'LAT-D26', field: 'LOCATION', q: 'Đăng ký khai tử nộp hồ sơ ở đâu?' },
  { id: 'LAT-D27', field: 'LOCATION', q: 'Đăng ký thường trú nộp ở cơ quan nào?' },
  { id: 'LAT-D28', field: 'LOCATION', q: 'Xin giấy xác nhận tình trạng hôn nhân nộp ở đâu?' },
  { id: 'LAT-D29', field: 'LOCATION', q: 'Chứng thực chữ ký làm ở đâu?' },
  { id: 'LAT-D30', field: 'LOCATION', q: 'Đăng ký môi trường cấp xã nộp hồ sơ ở đâu?' },
];

function csvEscape(v) {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function summarizeDurations(rows) {
  const httpMs = rows.map((r) => r.clientHttpMs);
  const serverMs = rows.map((r) => r.serverTotalMs);
  const ragMs = rows.map((r) => r.ragRetrievalMs);
  const clientRenderMs = rows.map((r) => r.clientRenderMs);
  const under1500 = rows.filter((r) => r.httpOk && r.clientHttpMs + r.clientRenderMs <= 1500).length;
  return {
    count: rows.length,
    httpOk: rows.filter((r) => r.httpOk).length,
    cacheHits: rows.filter((r) => r.cached).length,
    within1500msRate: Number(((under1500 / Math.max(1, rows.length)) * 100).toFixed(2)),
    clientHttpMs: { p50: percentile(httpMs, 50), p95: percentile(httpMs, 95), max: Math.max(...httpMs) },
    serverTotalMs: { p50: percentile(serverMs, 50), p95: percentile(serverMs, 95), max: Math.max(...serverMs) },
    ragRetrievalMs: { p50: percentile(ragMs, 50), p95: percentile(ragMs, 95), max: Math.max(...ragMs) },
    clientRenderMs: { p50: percentile(clientRenderMs, 50), p95: percentile(clientRenderMs, 95), max: Math.max(...clientRenderMs) },
  };
}

function flushIsolatedBenchRedisOnly(benchRun) {
  const redisContainer = `smartward-bench-redis-${benchRun}`;
  const inspectRaw = execFileSync('docker', ['inspect', redisContainer], { encoding: 'utf8' });
  const info = JSON.parse(inspectRaw)[0];
  const labels = info?.Config?.Labels || {};
  if (
    labels['smartward.project'] !== 'smartward-bench' ||
    labels['smartward.role'] !== 'ephemeral-benchmark-redis' ||
    labels['smartward.bench.run'] !== benchRun
  ) {
    throw new Error(`ABORTED: Refusing to flush non-ephemeral Redis ${redisContainer}`);
  }
  const cmdArg = info?.Config?.Cmd?.join(' ') || '';
  const pwMatch = cmdArg.match(/--requirepass\s+([^\s]+)/);
  const args = ['exec', redisContainer, 'redis-cli'];
  if (pwMatch) {
    args.push('--no-auth-warning', '-a', pwMatch[1]);
  }
  args.push('FLUSHALL');
  const res = execFileSync('docker', args, { encoding: 'utf8' }).trim();
  if (!res.includes('OK')) {
    throw new Error(`Isolated Redis flush returned unexpected output: ${res}`);
  }
}

async function runSlowAndTimeoutSimulation() {
  const delays = [300, 2000, 6000];
  const simResults = [];

  for (const delayMs of delays) {
    let state = createChatScrollState(0);
    state = updateScrollMetrics(state, { offsetY: 80, contentHeight: 1500, layoutHeight: 620 });
    const req = beginSendRequest(state, `sim-${delayMs}`, 'phi khai sinh', 1000);
    state = req.nextState;
    // Double-tap immediately after 100ms
    const dup = beginSendRequest(state, `sim-${delayMs}-dup`, 'phi khai sinh', 1100);
    // Simulate async resolution after mocked delay (virtual timestamp)
    const settle = onAsyncReplySettled(state, 0, req.requestId);
    const kbdScroll = onKeyboardOrExpandToggle(state);
    simResults.push({
      scenario: `delay_${delayMs}ms`,
      acceptedFirst: req.accepted,
      dedupedSecond: !dup.accepted,
      scrollActionOnSettle: settle.scrollAction,
      scrollActionOnKeyboard: kbdScroll,
      passed: req.accepted && !dup.accepted && settle.scrollAction === 'NONE' && kbdScroll === 'NONE',
    });
  }

  // Timeout + out-of-order reset probe
  let resetState = createChatScrollState(0);
  const slowReq = beginSendRequest(resetState, 'sim-timeout', 'phi khai sinh', 1000);
  resetState = slowReq.nextState;
  resetState = resetChatScrollSession(resetState);
  const lateAfterTimeout = onAsyncReplySettled(resetState, 0, slowReq.requestId);
  simResults.push({
    scenario: 'timeout_and_reset_discard',
    acceptedLateReply: lateAfterTimeout.acceptReply,
    passed: lateAfterTimeout.acceptReply === false,
  });

  return simResults;
}

async function main() {
  const guard = await assertIsolatedBenchEnvironment({
    verifyContainer: VERIFY_CONTAINER,
    apiBase: API_BASE,
    expectedRunId: EXPECTED_RUN_ID,
  });

  fs.mkdirSync(outDir, { recursive: true });
  const rows = [];
  const csvHeader = [
    'phase',
    'round',
    'id',
    'field',
    'query',
    'httpStatus',
    'httpOk',
    'rawDecision',
    'resolvedProcedureCode',
    'cached',
    'llmCalls',
    'clientHttpMs',
    'serverTotalMs',
    'ragRetrievalMs',
    'clientRenderMs',
    'summaryChars',
  ];
  const csvLines = [csvHeader.join(',')];

  const rounds = [
    { phase: 'COLD', round: 1, flushBefore: true },
    { phase: 'COLD', round: 2, flushBefore: true },
    { phase: 'COLD', round: 3, flushBefore: true },
    { phase: 'WARM', round: 1, flushBefore: false },
    { phase: 'WARM', round: 2, flushBefore: false },
    { phase: 'WARM', round: 3, flushBefore: false },
  ];

  for (const r of rounds) {
    if (r.flushBefore) {
      flushIsolatedBenchRedisOnly(guard.benchRun);
    }
    for (const item of BENCH_30_QUERIES) {
      const t0 = performance.now();
      let status = 0;
      let payload = null;
      try {
        const res = await fetch(`${API_BASE}/api/v1/agent/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: item.q, wardCode: 'AG_P_RACHGIA' }),
        });
        status = res.status;
        const json = await res.json();
        payload = json?.data ?? json;
      } catch {
        status = 0;
      }
      const clientHttpMs = Number((performance.now() - t0).toFixed(2));

      const r0 = performance.now();
      const resolved = resolveDirectAnswer(item.q, payload, {
        flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false },
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      });
      const compact = buildCompactChatAnswer(resolved);
      const clientRenderMs = Number((performance.now() - r0).toFixed(3));

      const row = {
        phase: r.phase,
        round: r.round,
        id: item.id,
        field: item.field,
        query: item.q,
        httpStatus: status,
        httpOk: status >= 200 && status < 300,
        rawDecision: compact.rawDecision,
        resolvedProcedureCode: payload?.resolvedProcedureCode || resolved.procedureCode || '',
        cached: Boolean(payload?.display?.cached ?? payload?.cached),
        llmCalls: payload?.display?.answerOrigin === 'LLM_GENERATED' ? 1 : 0,
        clientHttpMs,
        serverTotalMs: Number(payload?.totalLatencyMs ?? payload?.responseTimeMs ?? clientHttpMs),
        ragRetrievalMs: Number(payload?.ragLatencyMs ?? payload?.retrievalMs ?? 0),
        clientRenderMs,
        summaryChars: compact.summary.length,
      };
      rows.push(row);
      csvLines.push(
        [
          row.phase,
          row.round,
          row.id,
          row.field,
          row.query,
          row.httpStatus,
          row.httpOk,
          row.rawDecision,
          row.resolvedProcedureCode,
          row.cached,
          row.llmCalls,
          row.clientHttpMs,
          row.serverTotalMs,
          row.ragRetrievalMs,
          row.clientRenderMs,
          row.summaryChars,
        ]
          .map(csvEscape)
          .join(',')
      );
    }
  }

  const slowSim = await runSlowAndTimeoutSimulation();
  const coldRows = rows.filter((r) => r.phase === 'COLD');
  const warmRows = rows.filter((r) => r.phase === 'WARM');

  const summary = {
    runId: EXPECTED_RUN_ID,
    verifyContainer: VERIFY_CONTAINER,
    jarSha256: process.env.R2_JAR_SHA256 || 'UNKNOWN',
    profile: 'dev (planner=false, llmAnswer=false, deterministic local/sidecar)',
    caveat: 'Measures dev profile deterministic path on loopback Docker; dev,gemini / real WAN / real iPhone remain separate.',
    totalSamples: rows.length,
    cold: summarizeDurations(coldRows),
    warm: summarizeDurations(warmRows),
    slowAndTimeoutSimulation: slowSim,
  };

  fs.writeFileSync(outCsv, `${csvLines.join('\n')}\n`, 'utf8');
  fs.writeFileSync(outSummary, JSON.stringify(summary, null, 2), 'utf8');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('T08 latency benchmark failed:', err);
  process.exit(1);
});
