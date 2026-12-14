/**
 * test_bench_isolation_guard.mjs — Negative & positive verification for Section A full isolation guard.
 */

import { assertIsolatedBenchEnvironment } from './benchIsolationGuard.mjs';

function makeValidFixtures(runId = '20261214999999-abc123') {
  const net = `smartward-bench-net-${runId}`;
  return {
    [`smartward-bench-api-${runId}`]: {
      Config: {
        Labels: {
          'smartward.project': 'smartward-bench',
          'smartward.role': 'ephemeral-benchmark-api',
          'smartward.bench.run': runId,
          'smartward.jar.sha256': '3D9D847F',
        },
        Env: [
          'SPRING_PROFILES_ACTIVE=dev',
          `DB_HOST=smartward-bench-pg-${runId}`,
          'DB_NAME=smartward_bench_db',
          `REDIS_HOST=smartward-bench-redis-${runId}`,
          `SIDECAR_URL=http://smartward-bench-sidecar-${runId}:8000`,
          'EMBEDDING_PROVIDER=sidecar',
          'SMARTWARD_AGENT_LLM_PLANNER_ENABLED=false',
          'SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false',
        ],
      },
      NetworkSettings: {
        Networks: { [net]: {} },
        Ports: { '8080/tcp': [{ HostIp: '127.0.0.1', HostPort: '18094' }] },
      },
    },
    [`smartward-bench-pg-${runId}`]: {
      Config: { Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-postgres', 'smartward.bench.run': runId } },
      NetworkSettings: { Networks: { [net]: {} } },
    },
    [`smartward-bench-redis-${runId}`]: {
      Config: { Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-redis', 'smartward.bench.run': runId } },
      NetworkSettings: { Networks: { [net]: {} } },
    },
    [`smartward-bench-sidecar-${runId}`]: {
      Config: { Labels: { 'smartward.project': 'smartward-bench', 'smartward.role': 'ephemeral-benchmark-sidecar', 'smartward.bench.run': runId } },
      NetworkSettings: { Networks: { [net]: {} } },
    },
  };
}

async function expectReject(name, fn, expectedSubstr) {
  let threw = null;
  try {
    await fn();
  } catch (err) {
    threw = err;
  }
  if (!threw) {
    throw new Error(`FAIL: "${name}" should have rejected but succeeded`);
  }
  if (!String(threw.message).includes(expectedSubstr)) {
    throw new Error(`FAIL: "${name}" expected "${expectedSubstr}", got "${threw.message}"`);
  }
  console.log(`  ✓ [PASS] Rejects ${name}`);
}

async function main() {
  const runId = '20261214999999-abc123';
  const okHttp = async () => ({
    status: 200,
    body: JSON.stringify({
      data: {
        status: 'UP',
        ragIndex: {
          status: 'READY',
          activeModel: 'bkai_pho_bert_ft_v1',
          syncComplete: true,
          syncedChunks: 105,
          pendingChunks: 0,
          failedChunks: 0,
          hasError: false,
        },
      },
    }),
  });

  // 1. Valid manifest passes
  const validMap = makeValidFixtures(runId);
  const res = await assertIsolatedBenchEnvironment({
    verifyContainer: `smartward-bench-api-${runId}`,
    apiBase: 'http://127.0.0.1:18094',
    expectedRunId: runId,
    inspectFn: (n) => validMap[n],
    httpGetFn: okHttp,
  });
  if (res.benchRun !== runId || !res.readinessVerified || !res.ragIndexSyncComplete) throw new Error('Valid isolation check failed');
  console.log('  ✓ [PASS] Accepts valid air-gapped ephemeral stack');

  // 2. Rejects core PostgreSQL
  await expectReject('core PostgreSQL DB_HOST=postgres', () => {
    const f = makeValidFixtures(runId);
    f[`smartward-bench-api-${runId}`].Config.Env = f[`smartward-bench-api-${runId}`].Config.Env.map((e) =>
      e.startsWith('DB_HOST=') ? 'DB_HOST=postgres' : e
    );
    return assertIsolatedBenchEnvironment({ verifyContainer: `smartward-bench-api-${runId}`, apiBase: 'http://127.0.0.1:18094', expectedRunId: runId, inspectFn: (n) => f[n], httpGetFn: okHttp });
  }, 'DB_HOST');

  // 3. Rejects core DB_NAME=smartward_db
  await expectReject('core DB_NAME=smartward_db', () => {
    const f = makeValidFixtures(runId);
    f[`smartward-bench-api-${runId}`].Config.Env = f[`smartward-bench-api-${runId}`].Config.Env.map((e) =>
      e.startsWith('DB_NAME=') ? 'DB_NAME=smartward_db' : e
    );
    return assertIsolatedBenchEnvironment({ verifyContainer: `smartward-bench-api-${runId}`, apiBase: 'http://127.0.0.1:18094', expectedRunId: runId, inspectFn: (n) => f[n], httpGetFn: okHttp });
  }, 'smartward_db');

  // 4. Rejects core Redis
  await expectReject('core Redis REDIS_HOST=redis', () => {
    const f = makeValidFixtures(runId);
    f[`smartward-bench-api-${runId}`].Config.Env = f[`smartward-bench-api-${runId}`].Config.Env.map((e) =>
      e.startsWith('REDIS_HOST=') ? 'REDIS_HOST=redis' : e
    );
    return assertIsolatedBenchEnvironment({ verifyContainer: `smartward-bench-api-${runId}`, apiBase: 'http://127.0.0.1:18094', expectedRunId: runId, inspectFn: (n) => f[n], httpGetFn: okHttp });
  }, 'REDIS_HOST');

  // 5. Rejects wrong runId label on dependency
  await expectReject('mismatched bench.run label on Postgres', () => {
    const f = makeValidFixtures(runId);
    f[`smartward-bench-pg-${runId}`].Config.Labels['smartward.bench.run'] = 'other-run';
    return assertIsolatedBenchEnvironment({ verifyContainer: `smartward-bench-api-${runId}`, apiBase: 'http://127.0.0.1:18094', expectedRunId: runId, inspectFn: (n) => f[n], httpGetFn: okHttp });
  }, 'label check');

  // 6. Rejects URL port mismatch against VERIFY_CONTAINER
  await expectReject('URL port mismatch vs VERIFY_CONTAINER mapped port', () => {
    const f = makeValidFixtures(runId);
    return assertIsolatedBenchEnvironment({ verifyContainer: `smartward-bench-api-${runId}`, apiBase: 'http://127.0.0.1:8080', expectedRunId: runId, inspectFn: (n) => f[n], httpGetFn: okHttp });
  }, 'does NOT match');

  // 7. Rejects core network attachment
  await expectReject('core network attachment smartwardai_smartward-internal', () => {
    const f = makeValidFixtures(runId);
    f[`smartward-bench-api-${runId}`].NetworkSettings.Networks['smartwardai_smartward-internal'] = {};
    return assertIsolatedBenchEnvironment({ verifyContainer: `smartward-bench-api-${runId}`, apiBase: 'http://127.0.0.1:18094', expectedRunId: runId, inspectFn: (n) => f[n], httpGetFn: okHttp });
  }, 'networks=');

  // 8. Rejects planner enabled or non-UP readiness
  await expectReject('SMARTWARD_AGENT_LLM_PLANNER_ENABLED=true', () => {
    const f = makeValidFixtures(runId);
    f[`smartward-bench-api-${runId}`].Config.Env = f[`smartward-bench-api-${runId}`].Config.Env.map((e) =>
      e.startsWith('SMARTWARD_AGENT_LLM_PLANNER_ENABLED=') ? 'SMARTWARD_AGENT_LLM_PLANNER_ENABLED=true' : e
    );
    return assertIsolatedBenchEnvironment({ verifyContainer: `smartward-bench-api-${runId}`, apiBase: 'http://127.0.0.1:18094', expectedRunId: runId, inspectFn: (n) => f[n], httpGetFn: okHttp });
  }, 'PLANNER');

  await expectReject('missing /api/v1/health 200 UP', () => {
    const f = makeValidFixtures(runId);
    return assertIsolatedBenchEnvironment({
      verifyContainer: `smartward-bench-api-${runId}`,
      apiBase: 'http://127.0.0.1:18094',
      expectedRunId: runId,
      inspectFn: (n) => f[n],
      httpGetFn: async () => ({ status: 503, body: '{}' }),
    });
  }, 'Readiness probe failed');

  // 10. Rejects /api/v1/health UP while ragIndex is IN_PROGRESS or DEGRADED
  await expectReject('ragIndex IN_PROGRESS mid-backfill', () => {
    const f = makeValidFixtures(runId);
    return assertIsolatedBenchEnvironment({
      verifyContainer: `smartward-bench-api-${runId}`,
      apiBase: 'http://127.0.0.1:18094',
      expectedRunId: runId,
      inspectFn: (n) => f[n],
      httpGetFn: async () => ({
        status: 200,
        body: JSON.stringify({
          data: {
            status: 'UP',
            ragIndex: {
              status: 'IN_PROGRESS',
              activeModel: 'bkai_pho_bert_ft_v1',
              syncComplete: false,
              syncedChunks: 40,
              pendingChunks: 65,
              failedChunks: 0,
              hasError: false,
            },
          },
        }),
      }),
    });
  }, 'RAG vector index is not READY');

  console.log('\nALL BENCH ISOLATION GUARD TESTS PASSED (10/10).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
