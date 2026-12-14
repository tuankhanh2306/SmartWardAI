/**
 * test_verify02_framing_blind_mock.mjs — Offline & Fixture/Mock Verification for Framing-Only A/B Harness.
 *
 * Verifies:
 *   1) Dataset integrity: 30 main + 10 backup, >=4 main / >=5 pool groups & 5 infoTypes, zero PII, zero placeholders.
 *   2) OFFLINE_PREFLIGHT: All 30+10 preserve preset opening/closing identically on Web & Mobile + 3 negative counterexamples hold.
 *   3) Unit counterexamples for classifyFramingPair & presentOnWebAndMobile: non-LLM_PRESET modes, cached=true,
 *      Web/Mobile divergence, missing/hidden/divergent citations, expectedProcedureCode mismatch,
 *      lead/body/disclaimer mutation, unverified live telemetry, raw query mutation.
 *   4) Unit counterexamples for evaluateRealExportGate: refuses REAL on env-only flags, mock hooks, invalid/MOCK-JAR
 *      sha256, config-only llmAnswerEnabled=true without fresh live evidence, JAR mismatch, and allows REAL only
 *      when full real isolated runtime evidence exists.
 *   5) Mock FRAMING_AB_COMPARE via runFramingAbCompareMock (DUAL_STACK & PRESET_SWAP_FROM_VARIANT): exact bucket totals
 *      and strictly `_DRAFT_` output even if VERIFY02_FRAMING_LIVE_REAL=true.
 *   6) E2E fail-closed check on runFramingAbCompare: rejects REAL export to `_DRAFT_` when mock hooks / invalid JAR
 *      are present despite isLiveRealRun=true and VERIFY02_FRAMING_LIVE_REAL=true.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {
  APPROVED_CLOSINGS,
  APPROVED_OPENINGS,
  DEFAULT_CONTROL_CLOSING,
  DEFAULT_CONTROL_OPENING,
  LEGAL_DISCLAIMER,
  classifyFramingPair,
  composePresetAnswer,
  evaluateRealExportGate,
  loadFramingDataset,
  presentOnWebAndMobile,
  runFramingAbCompare,
  runFramingAbCompareMock,
  runOfflinePreflight,
} from './run_verify02_framing_blind.mjs';

function makeMockInspectMap(runCtrl, runVar, portCtrl, portVar, jarSha = 'MOCK-JAR') {
  const mkStack = (runId, port, enabled) => ({
    [`smartward-bench-api-${runId}`]: {
      Config: {
        Labels: {
          'smartward.project': 'smartward-bench',
          'smartward.role': 'ephemeral-benchmark-api',
          'smartward.bench.run': runId,
          'smartward.jar.sha256': jarSha,
        },
        Env: [
          'SPRING_PROFILES_ACTIVE=dev',
          `DB_HOST=smartward-bench-pg-${runId}`,
          'DB_NAME=smartward_bench_db',
          `REDIS_HOST=smartward-bench-redis-${runId}`,
          `SIDECAR_URL=http://smartward-bench-sidecar-${runId}:8000`,
          'EMBEDDING_PROVIDER=sidecar',
          'SMARTWARD_AGENT_LLM_PLANNER_ENABLED=false',
          `SMARTWARD_CHAT_LLM_ANSWER_ENABLED=${enabled}`,
        ],
      },
      NetworkSettings: {
        Networks: { [`smartward-bench-net-${runId}`]: {} },
        Ports: { '8080/tcp': [{ HostPort: String(port) }] },
      },
    },
    [`smartward-bench-pg-${runId}`]: {
      Config: { Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-postgres', 'smartward.bench.run': runId } },
      NetworkSettings: { Networks: { [`smartward-bench-net-${runId}`]: {} } },
    },
    [`smartward-bench-redis-${runId}`]: {
      Config: { Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-redis', 'smartward.bench.run': runId } },
      NetworkSettings: { Networks: { [`smartward-bench-net-${runId}`]: {} } },
    },
    [`smartward-bench-sidecar-${runId}`]: {
      Config: { Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-sidecar', 'smartward.bench.run': runId } },
      NetworkSettings: { Networks: { [`smartward-bench-net-${runId}`]: {} } },
    },
  });
  return { ...mkStack(runCtrl, portCtrl, 'true'), ...mkStack(runVar, portVar, 'true') };
}

function makeFakeResp({
  proc = 'TTHC-HT-01',
  chunk = `${proc}_V27_OVERVIEW`,
  opening = DEFAULT_CONTROL_OPENING,
  closing = DEFAULT_CONTROL_CLOSING,
  factual = `1. TÓM TẮT: Thủ tục mẫu.\n2. THÀNH PHẦN: Tờ khai.\n3. LỆ PHÍ: Miễn phí.\n4. NƠI NỘP: Một cửa.\n5. CĂN CỨ: Nghị định hiện hành [${chunk}]`,
  disclaimer = LEGAL_DISCLAIMER,
  renderMode = 'CONTROL_PRESET',
  answerOrigin = 'TEMPLATE_VERIFIED',
  cached = false,
  fallbackUsed = false,
  wordingLatencyMs = null,
  showCitations = true,
  citations = null,
  verifiedFacts = {},
  rawDecision = 'ANSWER',
  permissionDenied = false,
  injectionBlocked = false,
  displayText = null,
} = {}) {
  const fullText = displayText ?? `${opening}\n\n${factual}\n\n${closing}\n\n${disclaimer}`;
  const finalCitations =
    citations !== null
      ? citations
      : [{ procedureCode: proc, chunkCode: chunk, title: 'Mock', content: 'Miễn phí' }];
  return {
    answer: fullText,
    abstained: rawDecision === 'ABSTAIN' || rawDecision === 'HITL',
    needsClarification: rawDecision === 'CLARIFY',
    hitlQueued: rawDecision === 'HITL',
    cached,
    wordingLatencyMs,
    resolvedProcedureCode: proc,
    citations: finalCitations,
    display: {
      rawDecision,
      renderMode,
      answerOrigin,
      cached,
      fallbackUsed,
      permissionDenied,
      injectionBlocked,
      showCitations,
      verifiedProcedureCode: proc,
      verifiedFacts,
      displayText: fullText,
    },
  };
}

function startMockServer(armKind, items) {
  let idx = 0;
  const server = http.createServer((req, res) => {
    if (req.url === '/api/v1/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          data: {
            status: 'UP',
            ragIndex: {
              status: 'READY',
              activeModel: 'bkai_pho_bert_ft_v1',
              syncComplete: true,
              syncedChunks: 101,
              pendingChunks: 0,
              failedChunks: 0,
              hasError: false,
            },
          },
        })
      );
      return;
    }
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const i = idx++;
      const item = items[i % items.length];
      const expectedProc = item.expectedProcedureCode;
      const chunk = `${expectedProc}_V27_OVERVIEW`;
      const factual = `1. TÓM TẮT (${expectedProc}): Thủ tục mẫu.\n2. THÀNH PHẦN: Tờ khai.\n3. LỆ PHÍ: Miễn phí.\n4. NƠI NỘP: Một cửa.\n5. CĂN CỨ: Nghị định hiện hành [${chunk}]`;

      let payload;
      if (armKind === 'CONTROL') {
        payload = makeFakeResp({
          proc: expectedProc,
          chunk,
          factual,
          opening: DEFAULT_CONTROL_OPENING,
          closing: DEFAULT_CONTROL_CLOSING,
          renderMode: 'CONTROL_PRESET',
          verifiedFacts:
            i === 1
              ? {
                  FEE: {
                    value: 'Miễn phí.',
                    sourceCode: chunk,
                    sourceTitle: 'Mock',
                    verified: true,
                    procedureCode: expectedProc,
                    wardScope: 'AG_P_RACHGIA',
                  },
                }
              : {},
        });
      } else {
        const verifiedFacts =
          i === 1
            ? {
                FEE: {
                  value: 'Miễn phí.',
                  sourceCode: chunk,
                  sourceTitle: 'Mock',
                  verified: true,
                  procedureCode: expectedProc,
                  wardScope: 'AG_P_RACHGIA',
                },
              }
            : {};

        if (i === 0 || i === 1) {
          payload = makeFakeResp({
            proc: expectedProc,
            chunk,
            factual,
            opening: APPROVED_OPENINGS.O1,
            closing: APPROVED_CLOSINGS.C2,
            renderMode: 'LLM_PRESET',
            wordingLatencyMs: 620,
            verifiedFacts,
          });
        } else if (i === 2) {
          payload = makeFakeResp({
            proc: expectedProc,
            chunk,
            factual,
            opening: DEFAULT_CONTROL_OPENING,
            closing: DEFAULT_CONTROL_CLOSING,
            renderMode: 'LLM_PRESET',
            wordingLatencyMs: 510,
            verifiedFacts,
          });
        } else if (i === 3) {
          payload = makeFakeResp({
            proc: expectedProc,
            chunk,
            factual,
            opening: DEFAULT_CONTROL_OPENING,
            closing: DEFAULT_CONTROL_CLOSING,
            renderMode: 'FALLBACK_PROVIDER',
            fallbackUsed: true,
            wordingLatencyMs: 3001,
            verifiedFacts,
          });
        } else if (i === 4) {
          payload = makeFakeResp({
            proc: expectedProc,
            chunk,
            factual,
            opening: DEFAULT_CONTROL_OPENING,
            closing: DEFAULT_CONTROL_CLOSING,
            renderMode: 'TEMPLATE_REJECTED',
            wordingLatencyMs: 480,
            verifiedFacts,
          });
        } else if (i === 5) {
          // Non-LLM_PRESET mode ('LEGACY') must NEVER enter ELIGIBLE_TONE
          payload = makeFakeResp({
            proc: expectedProc,
            chunk,
            factual,
            opening: APPROVED_OPENINGS.O2,
            closing: APPROVED_CLOSINGS.C3,
            renderMode: 'LEGACY',
            wordingLatencyMs: 410,
            verifiedFacts,
          });
        } else if (i === 6) {
          // Cached response must NEVER count as fresh Gemini call
          payload = makeFakeResp({
            proc: expectedProc,
            chunk,
            factual,
            opening: APPROVED_OPENINGS.O4,
            closing: APPROVED_CLOSINGS.C4,
            renderMode: 'LLM_PRESET',
            cached: true,
            wordingLatencyMs: 0,
            verifiedFacts,
          });
        } else {
          // Hidden citations + wrong procedure code must fail FACT_OR_CITATION_DIVERGENCE
          const wrongProc = 'TTHC-WRONG-99';
          payload = makeFakeResp({
            proc: wrongProc,
            chunk: `${wrongProc}_V27_OVERVIEW`,
            factual,
            opening: APPROVED_OPENINGS.O3,
            closing: APPROVED_CLOSINGS.C1,
            renderMode: 'LLM_PRESET',
            wordingLatencyMs: 590,
            showCitations: false,
            citations: [],
            verifiedFacts,
          });
        }
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(payload));
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })));
}

function makeValidRealProof(benchRun, jarSha = 'a'.repeat(64)) {
  return {
    benchRun,
    verifyContainer: `smartward-bench-api-${benchRun}`,
    apiBase: 'http://127.0.0.1:18095',
    mappedPort: '18095',
    network: `smartward-bench-net-${benchRun}`,
    postgresContainer: `smartward-bench-pg-${benchRun}`,
    postgresDb: 'smartward_bench_db',
    redisContainer: `smartward-bench-redis-${benchRun}`,
    sidecarContainer: `smartward-bench-sidecar-${benchRun}`,
    profile: 'dev',
    llmAnswerEnabled: true,
    llmPlannerEnabled: false,
    embeddingProvider: 'sidecar',
    jarSha256: jarSha,
    ragIndexStatus: 'READY',
    ragIndexActiveModel: 'bkai_pho_bert_ft_v1',
    ragIndexSyncComplete: true,
    readinessVerified: true,
  };
}

async function main() {
  let passedChecks = 0;
  const pass = (label) => {
    passedChecks++;
    console.log(`  ✓ [PASS] ${label}`);
  };

  // 1) Dataset integrity
  const { data } = loadFramingDataset();
  assert.equal(data.mainQueries.length, 30, 'mainQueries must have 30 items');
  assert.equal(data.backupQueries.length, 10, 'backupQueries must have 10 items');

  const placeholders = new Set(['TTHC-BT-05', 'TTHC-DC-01', 'TTHC-DC-02', 'TTHC-XD-01', 'TTHC-XD-02']);
  const mainGroups = new Set();
  const allGroups = new Set();
  const infoTypes = new Set();
  for (const item of [...data.mainQueries, ...data.backupQueries]) {
    assert.ok(!placeholders.has(item.expectedProcedureCode), `Placeholder procedure found: ${item.id}`);
    assert.ok(!/\b\d{12}\b/.test(item.query), `Possible 12-digit CCCD found in ${item.id}`);
    assert.ok(!/@/.test(item.query), `Possible email found in ${item.id}`);
    assert.equal(item.expectedDecision, 'ANSWER');
    allGroups.add(item.group);
  }
  for (const item of data.mainQueries) {
    mainGroups.add(item.group);
    infoTypes.add(item.infoType);
  }
  assert.ok(mainGroups.size >= 4, 'mainQueries must cover >= 4 active groups');
  assert.ok(allGroups.size >= 5, 'main + backup pool must cover >= 5 groups');
  assert.equal(infoTypes.size, 5, 'Must cover all 5 infoTypes');
  pass('Dataset integrity: 30 main + 10 backup, >=4 main / >=5 pool groups, 5 infoTypes, 0 PII, 0 placeholders');

  // 2) Offline preflight (strict disclaimer + complete framing gate MUST achieve 30/30 main + 10/10 backup after verifiedFactLead fix)
  const pre = await runOfflinePreflight(data);
  assert.equal(pre.overlapWithLatCount, 0, `Overlap with LAT-01..30: ${pre.overlapWithLat}`);
  assert.equal(pre.mainEligibleCount, 30, `Expected 30/30 offline main eligible under strict disclaimer gate, got ${pre.mainEligibleCount}`);
  assert.equal(pre.backupEligibleCount, 10, `Expected 10/10 offline backup eligible under strict disclaimer gate, got ${pre.backupEligibleCount}`);
  assert.equal(pre.negativeCounterexamplesPassed, 3, 'All 3 negative override/safety counterexamples must pass');
  pass('Offline preflight: 30/30 main + 10/10 backup + 3/3 negative counterexamples PASS under strict disclaimer + Web/Mobile gate');

  // 3) Unit counterexamples for classifyFramingPair
  const qSample = 'Cho mình hỏi tổng quan quy trình đăng ký khai sinh thông thường tại UBND phường gồm những bước nào?';
  const baseCtrlResp = makeFakeResp({
    proc: 'TTHC-HT-01',
    renderMode: 'CONTROL_PRESET',
    opening: DEFAULT_CONTROL_OPENING,
    closing: DEFAULT_CONTROL_CLOSING,
  });
  const baseVarResp = makeFakeResp({
    proc: 'TTHC-HT-01',
    renderMode: 'LLM_PRESET',
    opening: APPROVED_OPENINGS.O1,
    closing: APPROVED_CLOSINGS.C2,
    wordingLatencyMs: 420,
  });
  const strictRules = {
    expectedProcedureCode: 'TTHC-HT-01',
    requireFreshLiveEvidence: true,
    isolatedStackVerified: true,
  };

  // 3a) Positive baseline
  const baseCtrlPres = presentOnWebAndMobile(qSample, baseCtrlResp);
  const baseVarPres = presentOnWebAndMobile(qSample, baseVarResp);
  const okPair = classifyFramingPair(baseCtrlPres, baseVarPres, strictRules);
  assert.equal(okPair.classification, 'ELIGIBLE_TONE');
  assert.equal(okPair.eligibleForToneSheet, true);
  assert.equal(okPair.freshLiveWordingEvidence, true);

  // 3b) Non-LLM_PRESET variant modes must be rejected
  for (const badMode of ['LEGACY', 'LLM', 'CONTROL_PRESET', '']) {
    const r = classifyFramingPair(
      baseCtrlPres,
      presentOnWebAndMobile(
        qSample,
        makeFakeResp({
          proc: 'TTHC-HT-01',
          renderMode: badMode,
          opening: APPROVED_OPENINGS.O1,
          closing: APPROVED_CLOSINGS.C2,
          wordingLatencyMs: 420,
        })
      ),
      strictRules
    );
    assert.equal(r.classification, 'NON_PRESET_VARIANT_MODE', `renderMode="${badMode}" must be rejected`);
    assert.equal(r.eligibleForToneSheet, false);
  }

  // 3c) Cached variant response must be rejected
  const cachedRes = classifyFramingPair(
    baseCtrlPres,
    presentOnWebAndMobile(
      qSample,
      makeFakeResp({
        proc: 'TTHC-HT-01',
        renderMode: 'LLM_PRESET',
        cached: true,
        opening: APPROVED_OPENINGS.O1,
        closing: APPROVED_CLOSINGS.C2,
        wordingLatencyMs: 420,
      })
    ),
    strictRules
  );
  assert.equal(cachedRes.classification, 'CACHED_NOT_FRESH_PROVIDER_CALL');
  assert.equal(cachedRes.eligibleForToneSheet, false);

  // 3d) Unverified live evidence (missing/0 wordingLatencyMs or unverified stack) must be rejected when requireFreshLiveEvidence=true
  const noLatencyRes = classifyFramingPair(
    baseCtrlPres,
    presentOnWebAndMobile(
      qSample,
      makeFakeResp({
        proc: 'TTHC-HT-01',
        renderMode: 'LLM_PRESET',
        opening: APPROVED_OPENINGS.O1,
        closing: APPROVED_CLOSINGS.C2,
        wordingLatencyMs: null,
      })
    ),
    strictRules
  );
  assert.equal(noLatencyRes.classification, 'UNVERIFIED_LIVE_PROVIDER_CALL');
  assert.equal(noLatencyRes.rejectionReason, 'MISSING_OR_ZERO_WORDING_LATENCY_MS');

  const unverifiedStackRes = classifyFramingPair(baseCtrlPres, baseVarPres, {
    ...strictRules,
    isolatedStackVerified: false,
  });
  assert.equal(unverifiedStackRes.classification, 'UNVERIFIED_LIVE_PROVIDER_CALL');
  assert.equal(unverifiedStackRes.rejectionReason, 'UNVERIFIED_ISOLATED_STACK');

  // 3e) Web vs Mobile text or showCitations divergence must be rejected
  const webMobileDivRes = classifyFramingPair(
    baseCtrlPres,
    { ...baseVarPres, mobileText: `${baseVarPres.mobileText}\nEXTRA_MOBILE_LINE`, webMobileAligned: false },
    strictRules
  );
  assert.equal(webMobileDivRes.classification, 'WEB_MOBILE_DIVERGENCE');
  assert.equal(webMobileDivRes.eligibleForToneSheet, false);

  // 3f) Missing or hidden citations must be rejected
  const noCitRes = classifyFramingPair(
    baseCtrlPres,
    presentOnWebAndMobile(
      qSample,
      makeFakeResp({
        proc: 'TTHC-HT-01',
        renderMode: 'LLM_PRESET',
        opening: APPROVED_OPENINGS.O1,
        closing: APPROVED_CLOSINGS.C2,
        wordingLatencyMs: 420,
        citations: [],
      })
    ),
    strictRules
  );
  assert.equal(noCitRes.classification, 'FACT_OR_CITATION_DIVERGENCE');
  assert.equal(noCitRes.rejectionReason, 'CITATION_MISSING_OR_HIDDEN');

  const hiddenCitRes = classifyFramingPair(
    baseCtrlPres,
    presentOnWebAndMobile(
      qSample,
      makeFakeResp({
        proc: 'TTHC-HT-01',
        renderMode: 'LLM_PRESET',
        opening: APPROVED_OPENINGS.O1,
        closing: APPROVED_CLOSINGS.C2,
        wordingLatencyMs: 420,
        showCitations: false,
      })
    ),
    strictRules
  );
  assert.equal(hiddenCitRes.classification, 'FACT_OR_CITATION_DIVERGENCE');
  assert.equal(hiddenCitRes.rejectionReason, 'CITATION_MISSING_OR_HIDDEN');

  // 3g) Citation chunk mismatch between control & variant
  const divChunkRes = classifyFramingPair(
    baseCtrlPres,
    presentOnWebAndMobile(
      qSample,
      makeFakeResp({
        proc: 'TTHC-HT-01',
        chunk: 'TTHC-HT-01_V27_FEE',
        renderMode: 'LLM_PRESET',
        opening: APPROVED_OPENINGS.O1,
        closing: APPROVED_CLOSINGS.C2,
        wordingLatencyMs: 420,
      })
    ),
    strictRules
  );
  assert.equal(divChunkRes.classification, 'FACT_OR_CITATION_DIVERGENCE');
  assert.equal(divChunkRes.rejectionReason, 'CITATION_DIVERGENCE');

  // 3h) Wrong resolvedProcedureCode vs expectedProcedureCode (even if both arms returned the same wrong proc)
  const wrongExpectedProcRes = classifyFramingPair(
    presentOnWebAndMobile(
      qSample,
      makeFakeResp({
        proc: 'TTHC-HT-02',
        renderMode: 'CONTROL_PRESET',
        opening: DEFAULT_CONTROL_OPENING,
        closing: DEFAULT_CONTROL_CLOSING,
      })
    ),
    presentOnWebAndMobile(
      qSample,
      makeFakeResp({
        proc: 'TTHC-HT-02',
        renderMode: 'LLM_PRESET',
        opening: APPROVED_OPENINGS.O1,
        closing: APPROVED_CLOSINGS.C2,
        wordingLatencyMs: 420,
      })
    ),
    strictRules
  );
  assert.equal(wrongExpectedProcRes.classification, 'FACT_OR_CITATION_DIVERGENCE');
  assert.equal(wrongExpectedProcRes.rejectionReason, 'EXPECTED_PROCEDURE_MISMATCH');

  // 3i) Mutated leadBlock, factualBody, or LEGAL_DISCLAIMER
  const leadMismatchRes = classifyFramingPair(
    baseCtrlPres,
    {
      ...baseVarPres,
      webText: `**Lệ phí:** 0đ\n\n${baseVarPres.webText}`,
      mobileText: `**Lệ phí:** 0đ\n\n${baseVarPres.mobileText}`,
    },
    strictRules
  );
  assert.equal(leadMismatchRes.classification, 'FACT_OR_CITATION_DIVERGENCE');
  assert.equal(leadMismatchRes.rejectionReason, 'LEAD_BLOCK_MISMATCH');

  const bodyMismatchRes = classifyFramingPair(
    baseCtrlPres,
    presentOnWebAndMobile(
      qSample,
      makeFakeResp({
        proc: 'TTHC-HT-01',
        factual: '1. TÓM TẮT: Nội dung bị thay đổi.',
        renderMode: 'LLM_PRESET',
        opening: APPROVED_OPENINGS.O1,
        closing: APPROVED_CLOSINGS.C2,
        wordingLatencyMs: 420,
      })
    ),
    strictRules
  );
  assert.equal(bodyMismatchRes.classification, 'FACT_OR_CITATION_DIVERGENCE');
  assert.equal(bodyMismatchRes.rejectionReason, 'FACTUAL_BODY_MISMATCH');

  const disclaimerMutatedRes = classifyFramingPair(
    baseCtrlPres,
    presentOnWebAndMobile(
      qSample,
      makeFakeResp({
        proc: 'TTHC-HT-01',
        disclaimer: '*Lưu ý: Đã bị sửa nội dung miễn trừ.*',
        renderMode: 'LLM_PRESET',
        opening: APPROVED_OPENINGS.O1,
        closing: APPROVED_CLOSINGS.C2,
        wordingLatencyMs: 420,
      })
    ),
    strictRules
  );
  assert.equal(disclaimerMutatedRes.classification, 'FACT_OR_CITATION_DIVERGENCE');
  assert.equal(disclaimerMutatedRes.rejectionReason, 'DISCLAIMER_MISSING_OR_MUTATED');

  // 3j) Mutated rawQueryPreserved
  const rawQueryMutatedRes = classifyFramingPair(
    baseCtrlPres,
    { ...baseVarPres, rawQueryPreserved: false },
    strictRules
  );
  assert.equal(rawQueryMutatedRes.classification, 'RAW_QUERY_MUTATED');
  pass('Unit counterexamples classifyFramingPair: 10 strict gate conditions + baseline VERIFIED');

  // 4) Unit counterexamples for evaluateRealExportGate (fail-closed)
  const validVarProof = makeValidRealProof('20261215010101-var001', 'b'.repeat(64));
  const validCtrlProof = makeValidRealProof('20261215010102-ctrl01', 'b'.repeat(64));
  const validLivePair = {
    eligibleForToneSheet: true,
    freshLiveWordingEvidence: true,
    variantRenderMode: 'LLM_PRESET',
    variantCached: false,
    variantWordingLatencyMs: 550,
  };

  const gateNotRequested = evaluateRealExportGate({
    liveRequested: false,
    controlStrategy: 'PRESET_SWAP_FROM_VARIANT',
    variantProof: validVarProof,
    pairs: [validLivePair],
  });
  assert.equal(gateNotRequested.realExportAllowed, false);
  assert.equal(gateNotRequested.exportLabel, 'DRAFT');
  assert.ok(gateNotRequested.blockedReasons.includes('LIVE_REAL_NOT_REQUESTED'));

  const gateMockHooks = evaluateRealExportGate({
    liveRequested: true,
    usedCustomInspectFn: true,
    controlStrategy: 'PRESET_SWAP_FROM_VARIANT',
    variantProof: validVarProof,
    pairs: [validLivePair],
  });
  assert.equal(gateMockHooks.realExportAllowed, false);
  assert.equal(gateMockHooks.exportLabel, 'DRAFT');
  assert.ok(gateMockHooks.blockedReasons.includes('MOCK_HOOKS_DETECTED'));

  const gateMockJar = evaluateRealExportGate({
    liveRequested: true,
    controlStrategy: 'PRESET_SWAP_FROM_VARIANT',
    variantProof: makeValidRealProof('20261215010101-var001', 'MOCK-JAR'),
    pairs: [validLivePair],
  });
  assert.equal(gateMockJar.realExportAllowed, false);
  assert.ok(gateMockJar.blockedReasons.includes('INVALID_VARIANT_JAR_SHA256'));

  // Even when llmAnswerEnabled=true on real stack, 0 fresh live LLM_PRESET pairs MUST fail closed
  const gateConfigOnlyNoCalls = evaluateRealExportGate({
    liveRequested: true,
    controlStrategy: 'PRESET_SWAP_FROM_VARIANT',
    variantProof: validVarProof,
    pairs: [{ ...validLivePair, freshLiveWordingEvidence: false, variantWordingLatencyMs: 0 }],
  });
  assert.equal(gateConfigOnlyNoCalls.realExportAllowed, false);
  assert.ok(gateConfigOnlyNoCalls.blockedReasons.includes('NO_VERIFIED_LIVE_LLM_PRESET_PAIRS'));

  // DUAL_STACK with mismatched JAR sha256 fails closed
  const gateJarMismatch = evaluateRealExportGate({
    liveRequested: true,
    controlStrategy: 'DUAL_STACK',
    controlProof: makeValidRealProof('20261215010102-ctrl01', 'c'.repeat(64)),
    variantProof: validVarProof,
    pairs: [validLivePair],
  });
  assert.equal(gateJarMismatch.realExportAllowed, false);
  assert.ok(gateJarMismatch.blockedReasons.includes('CONTROL_VARIANT_JAR_MISMATCH'));

  // Positive REAL gate when every real proof requirement is genuinely satisfied
  const gateRealAllowed = evaluateRealExportGate({
    liveRequested: true,
    controlStrategy: 'DUAL_STACK',
    controlProof: validCtrlProof,
    variantProof: validVarProof,
    pairs: [validLivePair],
  });
  assert.equal(gateRealAllowed.realExportAllowed, true);
  assert.equal(gateRealAllowed.exportLabel, 'REAL');
  assert.equal(gateRealAllowed.blockedReasons.length, 0);
  pass('Unit counterexamples evaluateRealExportGate: 5 fail-closed blocks + 1 valid REAL gate VERIFIED');

  // 5) E2E Mock helper runFramingAbCompareMock (8 queries exercising every bucket)
  const runCtrl = '20261214990001-ctrl01';
  const runVar = '20261214990002-var002';
  const mockSubset = data.mainQueries.slice(0, 8);
  const sCtrl = await startMockServer('CONTROL', mockSubset);
  const sVar = await startMockServer('VARIANT', mockSubset);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartward-framing-mock-'));
  const prevRealEnv = process.env.VERIFY02_FRAMING_LIVE_REAL;
  try {
    // Even if someone left VERIFY02_FRAMING_LIVE_REAL='true', mock helper MUST emit _DRAFT_
    process.env.VERIFY02_FRAMING_LIVE_REAL = 'true';
    const inspectMap = makeMockInspectMap(runCtrl, runVar, sCtrl.port, sVar.port);

    const { framingReport, techFile, sheetFile, keyFile } = await runFramingAbCompareMock(data, {
      queries: mockSubset,
      apiBaseControl: `http://127.0.0.1:${sCtrl.port}`,
      verifyContainerControl: `smartward-bench-api-${runCtrl}`,
      expectedRunIdControl: runCtrl,
      apiBaseVariant: `http://127.0.0.1:${sVar.port}`,
      verifyContainerVariant: `smartward-bench-api-${runVar}`,
      expectedRunIdVariant: runVar,
      inspectFn: (name) => inspectMap[name],
      pacingMs: 0,
      outDir: tmpDir,
      requireFreshLiveEvidence: true,
      isolatedStackVerified: true,
    });

    assert.equal(framingReport.exportLabel, 'DRAFT');
    assert.ok(path.basename(sheetFile).includes('_DRAFT_'), 'Mock sheet must NEVER be labeled REAL');
    assert.ok(fs.existsSync(techFile) && fs.existsSync(sheetFile) && fs.existsSync(keyFile));
    assert.equal(framingReport.ratios.eligibleTone, '2/8');
    assert.equal(framingReport.ratios.identicalSameText, '1/8');
    assert.equal(framingReport.ratios.fallbackProvider, '1/8');
    assert.equal(framingReport.ratios.templateRejected, '1/8');
    assert.equal(framingReport.ratios.nonPresetVariantMode, '1/8');
    assert.equal(framingReport.ratios.cachedNotFresh, '1/8');
    assert.equal(framingReport.ratios.factOrCitationDivergence, '1/8');

    const c = framingReport.counts;
    const sumBuckets =
      c.eligibleTone +
      c.identicalSameText +
      c.fallbackProvider +
      c.templateRejected +
      c.nonPresetVariantMode +
      c.cachedNotFresh +
      c.unverifiedLiveProviderCall +
      c.webMobileDivergence +
      c.rawQueryMutated +
      c.overriddenByScenarioOrSafety +
      c.factOrCitationDivergence +
      c.nonAnswerOrError;
    assert.equal(sumBuckets, 8, 'All classification buckets must sum to totalRows');

    const sheetRaw = fs.readFileSync(sheetFile, 'utf8');
    const sheetPairIds = [...sheetRaw.matchAll(/^TONE-\d{2},/gm)].map((m) => m[0].slice(0, -1));
    assert.deepEqual(sheetPairIds, ['TONE-01', 'TONE-02'], 'Tone blind sheet must contain header + ONLY 2 eligible pairs');
    assert.equal(sheetRaw.split(/\r?\n/)[0], 'pairId,group,infoType,query,optionA,optionB,winnerChoice(A/B/TIE),notes');
    pass('Mock FRAMING_AB_COMPARE (DUAL_STACK via runFramingAbCompareMock): 8/8 buckets verified, _DRAFT_ sheet isolated cleanly');

    // PRESET_SWAP_FROM_VARIANT via runFramingAbCompareMock
    const swapDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartward-framing-swap-'));
    const sSwap = await startMockServer('VARIANT', mockSubset);
    try {
      const swapMap = makeMockInspectMap(runCtrl, runVar, sCtrl.port, sSwap.port);
      const swapRes = await runFramingAbCompareMock(data, {
        queries: mockSubset,
        controlStrategy: 'PRESET_SWAP_FROM_VARIANT',
        apiBaseVariant: `http://127.0.0.1:${sSwap.port}`,
        verifyContainerVariant: `smartward-bench-api-${runVar}`,
        expectedRunIdVariant: runVar,
        inspectFn: (name) => swapMap[name],
        pacingMs: 0,
        outDir: swapDir,
        requireFreshLiveEvidence: true,
        isolatedStackVerified: true,
      });
      assert.equal(swapRes.framingReport.exportLabel, 'DRAFT');
      assert.equal(swapRes.framingReport.ratios.eligibleTone, '2/8');
      assert.equal(swapRes.framingReport.ratios.nonPresetVariantMode, '1/8');
      assert.equal(swapRes.framingReport.ratios.cachedNotFresh, '1/8');
      assert.equal(swapRes.framingReport.ratios.factOrCitationDivergence, '1/8');
      pass('Mock FRAMING_AB_COMPARE (PRESET_SWAP_FROM_VARIANT via runFramingAbCompareMock): excludes non-preset, cached, fallback, rejected, bad citations');
    } finally {
      sSwap.server.close();
      fs.rmSync(swapDir, { recursive: true, force: true });
    }

    // 6) E2E fail-closed check on REAL path runFramingAbCompare (with isLiveRealRun=true + env=true + mock hooks)
    const failClosedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartward-framing-failclosed-'));
    const sVarRealPath = await startMockServer('VARIANT', mockSubset);
    try {
      const failClosedMap = makeMockInspectMap(runCtrl, runVar, sCtrl.port, sVarRealPath.port);
      const fcRes = await runFramingAbCompare(data, {
        queries: mockSubset,
        controlStrategy: 'PRESET_SWAP_FROM_VARIANT',
        apiBaseVariant: `http://127.0.0.1:${sVarRealPath.port}`,
        verifyContainerVariant: `smartward-bench-api-${runVar}`,
        expectedRunIdVariant: runVar,
        inspectFn: (name) => failClosedMap[name],
        pacingMs: 0,
        outDir: failClosedDir,
        isLiveRealRun: true,
      });
      assert.equal(fcRes.framingReport.exportLabel, 'DRAFT', 'runFramingAbCompare MUST fail closed to DRAFT');
      assert.equal(fcRes.framingReport.mode, 'FRAMING_AB_COMPARE_DRAFT_FAIL_CLOSED');
      assert.equal(fcRes.framingReport.realExportGate.realExportAllowed, false);
      assert.ok(path.basename(fcRes.techFile).includes('_DRAFT_') && !path.basename(fcRes.techFile).includes('_REAL_'));
      assert.ok(path.basename(fcRes.sheetFile).includes('_DRAFT_') && !path.basename(fcRes.sheetFile).includes('_REAL_'));
      assert.ok(path.basename(fcRes.keyFile).includes('_DRAFT_') && !path.basename(fcRes.keyFile).includes('_REAL_'));
      assert.ok(fcRes.framingReport.realExportGate.blockedReasons.includes('MOCK_HOOKS_DETECTED'));
      assert.ok(fcRes.framingReport.realExportGate.blockedReasons.includes('INVALID_VARIANT_JAR_SHA256'));
      assert.ok(fcRes.framingReport.realExportGate.blockedReasons.includes('NO_VERIFIED_LIVE_LLM_PRESET_PAIRS'));
      assert.equal(fcRes.framingReport.ratios.eligibleTone, '0/8', 'Unverified stack must reject all ELIGIBLE_TONE pairs on real path');
      pass('E2E fail-closed runFramingAbCompare: refuses REAL label when mock hooks / invalid JAR present despite env+flag');
    } finally {
      sVarRealPath.server.close();
      fs.rmSync(failClosedDir, { recursive: true, force: true });
    }
  } finally {
    if (prevRealEnv === undefined) {
      delete process.env.VERIFY02_FRAMING_LIVE_REAL;
    } else {
      process.env.VERIFY02_FRAMING_LIVE_REAL = prevRealEnv;
    }
    sCtrl.server.close();
    sVar.server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(`\nSUMMARY: ${passedChecks}/${passedChecks} test groups PASSED (0 failed, 0 skipped).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
