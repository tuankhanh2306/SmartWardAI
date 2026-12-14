/**
 * run_m2_05_regression_112.mjs — Runs the exact 112 M0 baseline queries:
 *   - 80 queries from data-pipeline/rag-dataset/ground-truth.json
 *   - 32 queries from data-pipeline/rag-dataset/hard-traps-out-of-scope.json
 *   (NEVER accesses real-holdout-30.json.)
 *
 * Calls isolated live API (default http://127.0.0.1:18094/api/v1/agent/chat, ward AG_P_RACHGIA),
 * logs rawDecision, resolvedProcedureCode, citationCodes, cached, answerOrigin, httpStatus, latencyMs
 * to CSV (default docs/testing/evidence/m2_05_regression_112.csv or M2_OUT_CSV).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '..', '..');

const API_BASE = (process.env.M2_API_BASE_URL || 'http://127.0.0.1:18094').replace(/\/+$/, '');
const WARD_CODE = process.env.M2_WARD_CODE || 'AG_P_RACHGIA';
const OUT_CSV = process.env.M2_OUT_CSV
  ? path.resolve(repoRoot, process.env.M2_OUT_CSV)
  : path.join(repoRoot, 'docs', 'testing', 'evidence', 'm2_05_regression_112.csv');

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function loadDataset() {
  const gtPath = path.join(repoRoot, 'data-pipeline', 'rag-dataset', 'ground-truth.json');
  const htPath = path.join(repoRoot, 'data-pipeline', 'rag-dataset', 'hard-traps-out-of-scope.json');
  const gt = JSON.parse(fs.readFileSync(gtPath, 'utf8'));
  const ht = JSON.parse(fs.readFileSync(htPath, 'utf8'));
  const rows = [];
  for (const item of gt.questions || []) {
    rows.push({
      id: item.questionId,
      sourceSet: 'GROUND_TRUTH_80',
      questionType: item.questionType || '',
      expectedBehavior: item.expectedBehavior || (item.isInScope === false ? 'ABSTAIN' : 'ANSWER'),
      expectedProcedureCode: item.procedureCode || '',
      question: item.question,
    });
  }
  for (const item of ht.questions || []) {
    rows.push({
      id: item.questionId,
      sourceSet: 'HARD_TRAPS_32',
      questionType: item.split || 'hard_trap',
      expectedBehavior: 'ABSTAIN',
      expectedProcedureCode: '',
      question: item.question,
    });
  }
  if (rows.length !== 112) {
    throw new Error(`Expected 112 queries (80+32), got ${rows.length}`);
  }
  return rows;
}

function deriveRawDecision(agentData) {
  if (!agentData) return 'ERROR';
  if (agentData.display?.rawDecision) return agentData.display.rawDecision;
  if (agentData.hitlQueued) return 'HITL';
  if (agentData.needsClarification) return 'CLARIFY';
  if (agentData.abstained) return 'ABSTAIN';
  return 'ANSWER';
}

async function main() {
  const dataset = loadDataset();
  fs.mkdirSync(path.dirname(OUT_CSV), { recursive: true });

  const header = [
    'id',
    'sourceSet',
    'questionType',
    'expectedBehavior',
    'expectedProcedureCode',
    'httpStatus',
    'rawDecision',
    'resolvedProcedureCode',
    'citationCodes',
    'cached',
    'answerOrigin',
    'hitlRecordStatus',
    'maxSimilarity',
    'abstentionReason',
    'latencyMs',
    'matchesExpectedBehavior',
    'matchesExpectedProcedure',
  ];
  const csvLines = [header.join(',')];

  let httpErrors = 0;
  let cacheHits = 0;
  let behaviorMatches = 0;
  const anomalies = [];

  for (let i = 0; i < dataset.length; i++) {
    const item = dataset[i];
    const t0 = Date.now();
    let httpStatus = 0;
    let payload = null;
    try {
      const resp = await fetch(`${API_BASE}/api/v1/agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: item.question,
          wardCode: WARD_CODE,
        }),
      });
      httpStatus = resp.status;
      const json = await resp.json().catch(() => null);
      payload = json?.data ?? json;
    } catch (err) {
      httpStatus = 0;
      payload = { abstentionReason: String(err?.message || err) };
    }
    const latencyMs = Date.now() - t0;
    if (httpStatus !== 200) httpErrors += 1;

    const rawDecision = httpStatus === 200 ? deriveRawDecision(payload) : `HTTP_${httpStatus}`;
    const resolvedProc = payload?.resolvedProcedureCode || '';
    const citations = Array.isArray(payload?.citations) ? payload.citations : [];
    const citationCodes = citations.map((c) => c.procedureCode).filter(Boolean).join(';');
    const cached = Boolean(payload?.display?.cached ?? payload?.cached);
    if (cached) cacheHits += 1;
    const answerOrigin = payload?.display?.answerOrigin || '';
    const hitlRecordStatus = payload?.display?.hitlRecordStatus || '';
    const maxSim = payload?.maxSimilarity ?? '';
    const reason = payload?.abstentionReason || '';

    let behaviorOk = false;
    if (item.expectedBehavior === 'ANSWER') {
      behaviorOk = rawDecision === 'ANSWER';
    } else if (item.expectedBehavior === 'ABSTAIN') {
      behaviorOk = rawDecision === 'ABSTAIN' || rawDecision === 'HITL' || rawDecision === 'CLARIFY';
    }
    // Strict HTRAP vs ABSTAIN: record separately whether hard-trap yielded ANSWER (false accept) vs ABSTAIN/HITL
    if (item.sourceSet === 'HARD_TRAPS_32') {
      behaviorOk = rawDecision !== 'ANSWER';
    }
    if (behaviorOk) behaviorMatches += 1;

    const procOk =
      !item.expectedProcedureCode ||
      resolvedProc === item.expectedProcedureCode ||
      citations.some((c) => c.procedureCode === item.expectedProcedureCode);

    if (httpStatus !== 200 || !behaviorOk || (!procOk && item.expectedProcedureCode)) {
      anomalies.push({
        id: item.id,
        httpStatus,
        expectedBehavior: item.expectedBehavior,
        rawDecision,
        expectedProcedureCode: item.expectedProcedureCode,
        resolvedProc,
        citationCodes,
        reason,
      });
    }

    csvLines.push(
      [
        item.id,
        item.sourceSet,
        item.questionType,
        item.expectedBehavior,
        item.expectedProcedureCode,
        httpStatus,
        rawDecision,
        resolvedProc,
        citationCodes,
        cached,
        answerOrigin,
        hitlRecordStatus,
        maxSim,
        reason,
        latencyMs,
        behaviorOk,
        procOk,
      ]
        .map(csvEscape)
        .join(',')
    );

    if ((i + 1) % 20 === 0 || i + 1 === dataset.length) {
      console.log(`Progress: ${i + 1}/${dataset.length} (cacheHits=${cacheHits}, httpErrors=${httpErrors})`);
    }
  }

  fs.writeFileSync(OUT_CSV, `${csvLines.join('\n')}\n`, 'utf8');
  console.log(`\nSaved 112-query regression results to: ${OUT_CSV}`);
  console.log(`Summary: total=${dataset.length}, behaviorOk=${behaviorMatches}/${dataset.length}, httpErrors=${httpErrors}, cacheHits=${cacheHits}`);
  console.log(`Anomalies (${anomalies.length}):`);
  for (const a of anomalies) {
    console.log(`  - ${a.id}: HTTP=${a.httpStatus} decision=${a.rawDecision} (exp ${a.expectedBehavior}) proc=${a.resolvedProc || a.citationCodes} (exp ${a.expectedProcedureCode}) reason=${a.reason}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
