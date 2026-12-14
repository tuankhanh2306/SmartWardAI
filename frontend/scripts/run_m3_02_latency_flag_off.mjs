/**
 * run_m3_02_latency_flag_off.mjs — Measures 30-query Flag-OFF latency (Cold vs Warm)
 * against isolated M3 JAR backend (`18094`, SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false)
 * and exports blind 30-pair comparison CSVs (`m3_02_blind_30_sheet.csv` & `m3_02_blind_30_key.csv`,
 * leaving real Gemini Flag-ON arm marked PENDING_USER_APPROVAL_REAL_GEMINI).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '..', '..');

const API_BASE = (process.env.M2_API_BASE_URL || 'http://127.0.0.1:18094').replace(/\/+$/, '');
const WARD_CODE = process.env.M2_WARD_CODE || 'AG_P_RACHGIA';
const OUT_LATENCY_CSV = path.join(repoRoot, 'docs', 'testing', 'evidence', 'm3_02_latency_flag_off_30.csv');
const OUT_BLIND_SHEET = path.join(repoRoot, 'docs', 'testing', 'evidence', 'm3_02_blind_30_sheet.csv');
const OUT_BLIND_KEY = path.join(repoRoot, 'docs', 'testing', 'evidence', 'm3_02_blind_30_key.csv');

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
  { id: 'LAT-29', category: 'Khẩn cấp P0', q: 'Có tai nạn giao thông ngoài đường khẩn cấp gọi số nào?' },
  { id: 'LAT-30', category: 'Đăng ký môi trường / Mơ hồ', q: 'Xin cái giấy cho bà' },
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

// Deterministic mulberry32 seeded PRNG (seed=20261214)
function createRng(seed) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function callOne(item, passLabel) {
  const t0 = Date.now();
  let status = 0;
  let d = null;
  let timedOut = false;
  try {
    const resp = await fetch(`${API_BASE}/api/v1/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: item.q, wardCode: WARD_CODE }),
      signal: AbortSignal.timeout(15000),
    });
    status = resp.status;
    const json = await resp.json().catch(() => null);
    d = json?.data ?? json;
  } catch (err) {
    timedOut = String(err?.name || err).toLowerCase().includes('timeout');
  }
  const clientMs = Date.now() - t0;
  const rawDecision = d?.display?.rawDecision || (d?.hitlQueued ? 'HITL' : d?.needsClarification ? 'CLARIFY' : d?.abstained ? 'ABSTAIN' : 'ANSWER');
  const steps = Array.isArray(d?.steps) ? d.steps : [];
  const stepLatencySumMs = steps.reduce((acc, s) => acc + (Number(s?.latencyMs) || 0), 0);
  return {
    id: item.id,
    pass: passLabel,
    category: item.category,
    q: item.q,
    httpStatus: status,
    timedOut,
    clientMs,
    backendTotalMs: d?.totalLatencyMs ?? '',
    stepLatencySumMs,
    cached: Boolean(d?.display?.cached ?? d?.cached),
    fallbackUsed: Boolean(d?.display?.fallbackUsed ?? d?.fallbackUsed),
    answerOrigin: d?.display?.answerOrigin || '',
    rawDecision,
    resolvedProcedureCode: d?.resolvedProcedureCode || '',
    answerPreview: String(d?.display?.displayText || d?.answer || '').replace(/\s+/g, ' ').slice(0, 400),
  };
}

async function main() {
  const coldRows = [];
  const warmRows = [];

  for (const item of QUERIES_30) coldRows.push(await callOne(item, 'COLD'));
  for (const item of QUERIES_30) warmRows.push(await callOne(item, 'WARM'));

  const allRows = [...coldRows, ...warmRows];
  const header = 'id,pass,category,httpStatus,timedOut,clientMs,backendTotalMs,stepLatencySumMs,cached,fallbackUsed,answerOrigin,rawDecision,resolvedProcedureCode,query';
  const lines = [header];
  for (const r of allRows) {
    lines.push(
      [
        r.id, r.pass, r.category, r.httpStatus, r.timedOut, r.clientMs, r.backendTotalMs,
        r.stepLatencySumMs, r.cached, r.fallbackUsed, r.answerOrigin, r.rawDecision, r.resolvedProcedureCode, r.q,
      ].map(csvEscape).join(',')
    );
  }
  fs.mkdirSync(path.dirname(OUT_LATENCY_CSV), { recursive: true });
  fs.writeFileSync(OUT_LATENCY_CSV, `${lines.join('\n')}\n`, 'utf8');

  const calcStats = (arr) => {
    const ms = arr.map((x) => x.clientMs).sort((a, b) => a - b);
    return {
      p50: percentile(ms, 50),
      p95: percentile(ms, 95),
      cacheHits: arr.filter((x) => x.cached).length,
      fallbacks: arr.filter((x) => x.fallbackUsed).length,
      http429: arr.filter((x) => x.httpStatus === 429).length,
      http503: arr.filter((x) => x.httpStatus === 503).length,
      timeouts: arr.filter((x) => x.timedOut).length,
      errors: arr.filter((x) => x.httpStatus !== 200).length,
    };
  };

  console.log('COLD_STATS:', JSON.stringify(calcStats(coldRows)));
  console.log('WARM_STATS:', JSON.stringify(calcStats(warmRows)));
  console.log(`LATENCY_CSV=${OUT_LATENCY_CSV}`);

  // Build seeded 30 blind comparison sheet & key (seed=20261214)
  const rng = createRng(20261214);
  const sheetLines = ['pairId,category,query,optionA,optionB,winnerChoice(A/B/TIE),notes'];
  const keyLines = ['pairId,seed,optionAMode,optionBMode,flagOnStatus,flagOffDecision,flagOffOrigin'];
  for (let i = 0; i < coldRows.length; i++) {
    const r = coldRows[i];
    const flagOffText = r.answerPreview || `[${r.rawDecision}]`;
    const flagOnPlaceholder = '[PENDING_USER_APPROVAL_REAL_GEMINI: Chưa chạy Gemini thật do chờ Khánh phê duyệt bật smartward.chat.llm-answer.enabled=true trên môi trường thử]';
    const putOffFirst = rng() < 0.5;
    const optionA = putOffFirst ? flagOffText : flagOnPlaceholder;
    const optionB = putOffFirst ? flagOnPlaceholder : flagOffText;
    const optionAMode = putOffFirst ? 'FLAG_OFF_M3_01' : 'FLAG_ON_GEMINI_PENDING';
    const optionBMode = putOffFirst ? 'FLAG_ON_GEMINI_PENDING' : 'FLAG_OFF_M3_01';
    sheetLines.push([r.id, r.category, r.q, optionA, optionB, '', ''].map(csvEscape).join(','));
    keyLines.push([r.id, 20261214, optionAMode, optionBMode, 'PENDING_USER_APPROVAL_REAL_GEMINI', r.rawDecision, r.answerOrigin].map(csvEscape).join(','));
  }
  fs.writeFileSync(OUT_BLIND_SHEET, `${sheetLines.join('\n')}\n`, 'utf8');
  fs.writeFileSync(OUT_BLIND_KEY, `${keyLines.join('\n')}\n`, 'utf8');
  console.log(`BLIND_SHEET=${OUT_BLIND_SHEET}`);
  console.log(`BLIND_KEY=${OUT_BLIND_KEY}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
