/**
 * test_verify02_ab_runner_mock.mjs — End-to-end mock proof for two-mode A/B VERIFY-02 runner (Section B.3/B.4).
 * Uses two loopback mock HTTP servers (OFF vs ON with LLM_PRESET, LLM, TEMPLATE_REJECTED, FALLBACK_PROVIDER)
 * without calling real Gemini or touching core infra.
 */

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runVerify02, QUERIES_30 } from './run_verify02_latency_and_blind.mjs';

function makeMockInspectMap(runOff, runOn, portOff, portOn) {
  return {
    [`smartward-bench-api-${runOff}`]: {
      Config: {
        Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-api', 'smartward.bench.run': runOff, 'smartward.jar.sha256': 'MOCK-JAR' },
        Env: [`SPRING_PROFILES_ACTIVE=dev`, `DB_HOST=smartward-bench-pg-${runOff}`, `DB_NAME=smartward_bench_db`, `REDIS_HOST=smartward-bench-redis-${runOff}`, `SIDECAR_URL=http://smartward-bench-sidecar-${runOff}:8000`, `EMBEDDING_PROVIDER=sidecar`, `SMARTWARD_AGENT_LLM_PLANNER_ENABLED=false`, `SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false`],
      },
      NetworkSettings: { Networks: { [`smartward-bench-net-${runOff}`]: {} }, Ports: { '8080/tcp': [{ HostPort: String(portOff) }] } },
    },
    [`smartward-bench-pg-${runOff}`]: { Config: { Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-postgres', 'smartward.bench.run': runOff } }, NetworkSettings: { Networks: { [`smartward-bench-net-${runOff}`]: {} } } },
    [`smartward-bench-redis-${runOff}`]: { Config: { Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-redis', 'smartward.bench.run': runOff } }, NetworkSettings: { Networks: { [`smartward-bench-net-${runOff}`]: {} } } },
    [`smartward-bench-sidecar-${runOff}`]: { Config: { Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-sidecar', 'smartward.bench.run': runOff } }, NetworkSettings: { Networks: { [`smartward-bench-net-${runOff}`]: {} } } },
    [`smartward-bench-api-${runOn}`]: {
      Config: {
        Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-api', 'smartward.bench.run': runOn, 'smartward.jar.sha256': 'MOCK-JAR' },
        Env: [`SPRING_PROFILES_ACTIVE=dev`, `DB_HOST=smartward-bench-pg-${runOn}`, `DB_NAME=smartward_bench_db`, `REDIS_HOST=smartward-bench-redis-${runOn}`, `SIDECAR_URL=http://smartward-bench-sidecar-${runOn}:8000`, `EMBEDDING_PROVIDER=sidecar`, `SMARTWARD_AGENT_LLM_PLANNER_ENABLED=false`, `SMARTWARD_CHAT_LLM_ANSWER_ENABLED=true`],
      },
      NetworkSettings: { Networks: { [`smartward-bench-net-${runOn}`]: {} }, Ports: { '8080/tcp': [{ HostPort: String(portOn) }] } },
    },
    [`smartward-bench-pg-${runOn}`]: { Config: { Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-postgres', 'smartward.bench.run': runOn } }, NetworkSettings: { Networks: { [`smartward-bench-net-${runOn}`]: {} } } },
    [`smartward-bench-redis-${runOn}`]: { Config: { Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-redis', 'smartward.bench.run': runOn } }, NetworkSettings: { Networks: { [`smartward-bench-net-${runOn}`]: {} } } },
    [`smartward-bench-sidecar-${runOn}`]: { Config: { Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-sidecar', 'smartward.bench.run': runOn } }, NetworkSettings: { Networks: { [`smartward-bench-net-${runOn}`]: {} } } },
  };
}

function startMockApi(mode) {
  let count = 0;
  const seen = new Set();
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
      const body = JSON.parse(raw || '{}');
      const isWarm = seen.has(body.message);
      seen.add(body.message);
      const idx = count++;
      let renderMode = 'LEGACY';
      let origin = 'TEMPLATE_VERIFIED';
      if (mode === 'ON') {
        const mod = idx % 4;
        if (mod === 0) { renderMode = 'LLM_PRESET'; origin = 'TEMPLATE_VERIFIED'; }
        else if (mod === 1) { renderMode = 'LLM'; origin = 'LLM_GENERATED'; }
        else if (mod === 2) { renderMode = 'TEMPLATE_REJECTED'; origin = 'TEMPLATE_VERIFIED'; }
        else { renderMode = 'FALLBACK_PROVIDER'; origin = 'TEMPLATE_VERIFIED'; }
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        answer: `${mode} response #${idx} for ${body.message}`,
        abstained: false,
        needsClarification: false,
        hitlQueued: false,
        cached: isWarm,
        resolvedProcedureCode: 'TTHC-HT-01',
        plannerLatencyMs: 1,
        ragLatencyMs: isWarm ? 3 : 20,
        wordingLatencyMs: mode === 'ON' && !isWarm ? 150 : null,
        totalLatencyMs: isWarm ? 4 : mode === 'ON' ? 171 : 21,
        display: {
          rawDecision: 'ANSWER',
          renderMode,
          answerOrigin: origin,
          cached: isWarm,
          fallbackUsed: renderMode === 'FALLBACK_PROVIDER',
          displayText: `${mode} response #${idx}`,
        },
      }));
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })));
}

async function main() {
  const offSrv = await startMockApi('OFF');
  const onSrv = await startMockApi('ON');
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'verify02-ab-mock-'));
  try {
    const runOff = 'mock-off-01';
    const runOn = 'mock-on-01';
    const inspectMap = makeMockInspectMap(runOff, runOn, offSrv.port, onSrv.port);
    const { summary, sheetFile, keyFile } = await runVerify02({
      runMode: 'AB_COMPARE',
      apiBaseOff: `http://127.0.0.1:${offSrv.port}`,
      verifyContainerOff: `smartward-bench-api-${runOff}`,
      apiBaseOn: `http://127.0.0.1:${onSrv.port}`,
      verifyContainerOn: `smartward-bench-api-${runOn}`,
      expectedRunIdOn: runOn,
      inspectFn: (n) => inspectMap[n],
      offPacingMs: 0,
      onPacingMs: 0,
      outDir: tmpOut,
      queries: QUERIES_30.slice(0, 8),
    });

    if (summary.runMode !== 'AB_COMPARE') throw new Error('Expected AB_COMPARE runMode');
    if (summary.cold.providerCalls !== 0) throw new Error('Flag-OFF cold must have 0 providerCalls');
    if (summary.flagOnCold.providerCalls !== 6) throw new Error(`Expected 6 providerCalls on 8 ON queries (2 fallback), got ${summary.flagOnCold.providerCalls}`);
    if (summary.flagOnCold.presetSelectedCount !== 2 || summary.flagOnCold.llmGeneratedCount !== 2 || summary.flagOnCold.rejectedCount !== 2 || summary.flagOnCold.fallbackCount !== 2) {
      throw new Error(`Unexpected ON mode distribution: ${JSON.stringify(summary.flagOnCold)}`);
    }
    if (!sheetFile.endsWith('verify02_blind_30_REAL_sheet.csv') || !fs.existsSync(sheetFile) || !fs.existsSync(keyFile)) {
      throw new Error('Missing REAL blind sheet/key files');
    }
    const sheetText = fs.readFileSync(sheetFile, 'utf8');
    if (sheetText.includes('PENDING_USER_APPROVAL_REAL_GEMINI')) {
      throw new Error('REAL blind sheet must not contain placeholder text');
    }
    console.log('ALL VERIFY-02 TWO-MODE A/B MOCK TESTS PASSED (8 paired cold+warm queries, LLM_PRESET/LLM/REJECTED/FALLBACK separated).');
  } finally {
    fs.rmSync(tmpOut, { recursive: true, force: true });
    offSrv.server.close();
    onSrv.server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
