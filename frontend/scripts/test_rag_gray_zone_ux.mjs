import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const currentFile = fileURLToPath(import.meta.url);

if (!process.env.SMARTWARD_TSX_ACTIVE) {
  const rootDir = path.resolve(path.dirname(currentFile), '../..');
  const loaderPath = path.resolve(rootDir, 'frontend/node_modules/tsx/dist/loader.mjs');
  if (fs.existsSync(loaderPath)) {
    const res = spawnSync(
      process.execPath,
      ['--import', pathToFileURL(loaderPath).href, currentFile, ...process.argv.slice(2)],
      {
        stdio: 'inherit',
        env: { ...process.env, SMARTWARD_TSX_ACTIVE: '1' },
      }
    );
    process.exit(res.status ?? 0);
  }
}

const { LEGAL_KNOWLEDGE_BASE } = await import('../src/services/legalKnowledgeBase.js');
const { scoreProcedureCatalog, evaluateIntentDecision, isShortOrVagueQuery } = await import(
  '../src/services/intentScoring.js'
);
const { formatCitizenCitationLabel, sanitizeCitizenText } = await import(
  '../src/utils/citizenCitationFormat.js'
);
const { normalizeTextForTts } = await import('../src/utils/ttsTextNormalizer.js');

let passed = 0;
let failed = 0;

function assert(cond, msg, detail = '') {
  if (cond) {
    passed++;
    console.log(`  ✓ PASS: ${msg}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${msg}${detail ? ' -> ' + detail : ''}`);
  }
}

console.log('================================================================');
console.log('SMARTWARD AI WEB — RAG GRAY-ZONE UX & CITATION SANITIZATION SUITE');
console.log('================================================================\n');

for (const q of ['làm giấy', 'giấy', 'hỏi cái này']) {
  assert(isShortOrVagueQuery(q) === true, `Short/vague query "${q}" detected before HITL`);
  const scored = scoreProcedureCatalog(q, LEGAL_KNOWLEDGE_BASE);
  const decision = evaluateIntentDecision(q, scored, 'Phường Rạch Giá');
  assert(decision.needsClarification === true, `"${q}" sets needsClarification=true`);
  assert(
    Array.isArray(decision.clarifyingSuggestions) &&
      decision.clarifyingSuggestions.length >= 4 &&
      decision.clarifyingSuggestions.length <= 6,
    `"${q}" returns 4-6 clarifying suggestions`,
    `Got ${decision.clarifyingSuggestions?.length}`
  );
  assert(
    !/S_max|HITL Queue|ngưỡng|θ/i.test(decision.clarifyingQuestion || ''),
    `"${q}" clarifying text contains zero technical jargon`
  );
}

// Meaningful low-score query (offline abstain must not expose S_max / FALLBACK_THRESHOLD)
const lowQuery = 'xin hỏi điều kiện nhận trợ giúp đặc thù khác';
const lowScored = scoreProcedureCatalog(lowQuery, LEGAL_KNOWLEDGE_BASE);
const lowDecision = evaluateIntentDecision(lowQuery, lowScored, 'Phường Rạch Giá');
assert(lowDecision.status === 'ABSTAIN', `Meaningful low-score query reaches ABSTAIN`);
assert(
  !/S_max|ngưỡng|0\.6|HITL/i.test(lowDecision.abstentionMessage || ''),
  'Abstention citizen message hides S_max/threshold math'
);

// Out-of-scope query
const oosQuery = 'Thủ tục xin hộ chiếu đi nước ngoài';
const oosScored = scoreProcedureCatalog(oosQuery, LEGAL_KNOWLEDGE_BASE);
const oosDecision = evaluateIntentDecision(oosQuery, oosScored, 'Phường Rạch Giá');
assert(oosDecision.status === 'ABSTAIN', 'Out-of-scope passport query abstains cleanly');
assert(
  !/S_max|ngưỡng|HITL/i.test(oosDecision.abstentionMessage || ''),
  'Out-of-scope message hides technical jargon'
);

// Raw citation & TTS sanitization
const rawMsg =
  'Theo căn cứ [TTHC-HT-12_V27_LEGAL_BASIS] (0.42 <= S_max < 0.78) vùng xám độ tin cậy pháp lý tại HITL Queue.';
const cleanMsg = sanitizeCitizenText(rawMsg);
const ttsMsg = normalizeTextForTts(rawMsg);
const badgeLabel = formatCitizenCitationLabel({
  chunkCode: 'TTHC-HT-12_V27_LEGAL_BASIS',
  procedureCode: 'TTHC-HT-12',
  procedureName: 'Cải chính hộ tịch',
  legalReference: 'Điều 27 Luật Hộ tịch 2014',
});

assert(!cleanMsg.includes('TTHC-HT-12_V27_LEGAL_BASIS'), 'sanitizeCitizenText strips raw chunk code');
assert(!cleanMsg.includes('S_max') && !cleanMsg.includes('HITL Queue'), 'sanitizeCitizenText strips S_max & HITL Queue');
assert(!ttsMsg.includes('TTHC-HT-12_V27_LEGAL_BASIS'), 'normalizeTextForTts strips raw chunk code');
assert(!/S_max|HITL|ngưỡng|θ|vùng xám/i.test(ttsMsg), 'normalizeTextForTts strips technical guardrail terms');
assert(
  badgeLabel.includes('Cải chính hộ tịch') && !badgeLabel.includes('_V27_'),
  'formatCitizenCitationLabel renders readable procedure + legal ref',
  badgeLabel
);

// Valid 1-2 word civic queries -> ANSWER (never CLARIFY)
for (const q of ['khai sinh', 'kết hôn', 'khai tử', 'độc thân', 'lệ phí khai sinh']) {
  assert(isShortOrVagueQuery(q) === false, `Valid short query "${q}" is NOT flagged vague`);
  const s = scoreProcedureCatalog(q, LEGAL_KNOWLEDGE_BASE);
  const d = evaluateIntentDecision(q, s, 'Phường Rạch Giá');
  assert(d.status === 'CONFIDENT' && !d.needsClarification, `Valid short query "${q}" returns CONFIDENT ANSWER`, d.status);
}

// "đổi CCCD" -> NOT vague clarify, redirects to Police (Công an)
assert(isShortOrVagueQuery('đổi CCCD') === false, '"đổi CCCD" is NOT flagged vague');
const cccdS = scoreProcedureCatalog('đổi CCCD', LEGAL_KNOWLEDGE_BASE);
const cccdD = evaluateIntentDecision('đổi CCCD', cccdS, 'Phường Rạch Giá');
assert(
  cccdD.status === 'ABSTAIN' && !cccdD.needsClarification && (cccdD.abstentionMessage || '').includes('Công an'),
  '"đổi CCCD" abstains & directs citizen to Công an'
);

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
