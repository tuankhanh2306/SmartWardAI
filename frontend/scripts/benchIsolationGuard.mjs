/**
 * benchIsolationGuard.mjs — Strict air-gap isolation guard for Section A (Post-R2 Review).
 * Ensures benchmark/eval targets NEVER hit core smartward-postgres, core smartward-redis,
 * core smartward-backend, core docker networks, unverified port bindings, or enabled planner.
 */

import { execFileSync } from 'node:child_process';

function defaultInspectFn(containerName) {
  const raw = execFileSync('docker', ['inspect', containerName], { encoding: 'utf8' });
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error(`ABORTED (A-guard): Container "${containerName}" not found.`);
  }
  return parsed[0];
}

async function defaultHttpGetFn(url) {
  const resp = await fetch(url, { method: 'GET' });
  const text = await resp.text();
  return { status: resp.status, body: text };
}

function parseEnvMap(envArr) {
  const map = {};
  for (const entry of envArr || []) {
    const idx = String(entry).indexOf('=');
    if (idx > 0) {
      map[entry.slice(0, idx)] = entry.slice(idx + 1);
    }
  }
  return map;
}

export async function assertIsolatedBenchEnvironment({
  verifyContainer,
  apiBase,
  expectedRunId = process.env.BENCH_RUN_ID || '',
  inspectFn = defaultInspectFn,
  httpGetFn = defaultHttpGetFn,
}) {
  if (!verifyContainer || verifyContainer === 'smartward-backend') {
    throw new Error(`ABORTED (A-guard): Refusing target container "${verifyContainer}".`);
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(apiBase);
  } catch {
    throw new Error(`ABORTED (A-guard): Invalid apiBase URL "${apiBase}".`);
  }
  if (!['127.0.0.1', 'localhost'].includes(parsedUrl.hostname)) {
    throw new Error(`ABORTED (A-guard): API URL "${apiBase}" must bind loopback only.`);
  }
  const urlPort = parsedUrl.port || (parsedUrl.protocol === 'https:' ? '443' : '80');

  const apiInfo = inspectFn(verifyContainer);
  const apiLabels = apiInfo?.Config?.Labels || {};
  const benchRun = apiLabels['smartward.bench.run'] || '';

  if (apiLabels['smartward.project'] !== 'smartward-bench' || apiLabels['smartward.role'] !== 'ephemeral-benchmark-api' || !benchRun) {
    throw new Error(
      `ABORTED (A-guard): Container "${verifyContainer}" lacks ephemeral-benchmark-api project/run labels.`
    );
  }
  if (expectedRunId && benchRun !== expectedRunId) {
    throw new Error(
      `ABORTED (A-guard): Container "${verifyContainer}" runId "${benchRun}" != expected "${expectedRunId}".`
    );
  }

  const expectedNet = `smartward-bench-net-${benchRun}`;
  const apiNetworks = Object.keys(apiInfo?.NetworkSettings?.Networks || {});
  if (apiNetworks.length !== 1 || apiNetworks[0] !== expectedNet) {
    throw new Error(
      `ABORTED (A-guard): Container "${verifyContainer}" networks=${JSON.stringify(apiNetworks)} must strictly be [${expectedNet}].`
    );
  }

  const portBindings = apiInfo?.NetworkSettings?.Ports?.['8080/tcp'];
  const boundHostPorts = Array.isArray(portBindings) ? portBindings.map((b) => String(b?.HostPort || '')) : [];
  if (!boundHostPorts.includes(String(urlPort))) {
    throw new Error(
      `ABORTED (A-guard): Request URL "${apiBase}" port (${urlPort}) does NOT match "${verifyContainer}" mapped 8080/tcp ports ${JSON.stringify(boundHostPorts)}.`
    );
  }

  const envMap = parseEnvMap(apiInfo?.Config?.Env);
  const dbHost = (envMap.DB_HOST || '').trim();
  const dbName = (envMap.DB_NAME || '').trim();
  const redisHost = (envMap.REDIS_HOST || '').trim();
  const sidecarUrl = (envMap.SIDECAR_URL || '').trim();
  const embeddingProvider = (envMap.EMBEDDING_PROVIDER || '').trim();
  const plannerEnabled = (envMap.SMARTWARD_AGENT_LLM_PLANNER_ENABLED || '').trim().toLowerCase();

  const expectedPg = `smartward-bench-pg-${benchRun}`;
  const expectedRedis = `smartward-bench-redis-${benchRun}`;
  const expectedSidecar = `smartward-bench-sidecar-${benchRun}`;

  if (!dbHost || dbHost === 'postgres' || dbHost === 'smartward-postgres' || dbHost !== expectedPg) {
    throw new Error(`ABORTED (A-guard): "${verifyContainer}" DB_HOST="${dbHost}" is NOT isolated ${expectedPg}. Core PostgreSQL protected.`);
  }
  if (!dbName || dbName === 'smartward_db') {
    throw new Error(`ABORTED (A-guard): "${verifyContainer}" DB_NAME="${dbName}" points to core smartward_db.`);
  }
  if (!redisHost || redisHost === 'redis' || redisHost === 'smartward-redis' || redisHost !== expectedRedis) {
    throw new Error(`ABORTED (A-guard): "${verifyContainer}" REDIS_HOST="${redisHost}" is NOT isolated ${expectedRedis}. Core Redis protected.`);
  }
  if (sidecarUrl !== `http://${expectedSidecar}:8000`) {
    throw new Error(`ABORTED (A-guard): "${verifyContainer}" SIDECAR_URL="${sidecarUrl}" does NOT point to isolated ${expectedSidecar}.`);
  }
  if (embeddingProvider !== 'sidecar' || plannerEnabled !== 'false') {
    throw new Error(
      `ABORTED (A-guard): Requires EMBEDDING_PROVIDER=sidecar and SMARTWARD_AGENT_LLM_PLANNER_ENABLED=false (got provider="${embeddingProvider}", planner="${plannerEnabled}").`
    );
  }

  for (const [depName, expectedRole] of [
    [expectedPg, 'ephemeral-benchmark-postgres'],
    [expectedRedis, 'ephemeral-benchmark-redis'],
    [expectedSidecar, 'ephemeral-benchmark-sidecar'],
  ]) {
    const depInfo = inspectFn(depName);
    const depLabels = depInfo?.Config?.Labels || {};
    const depNets = Object.keys(depInfo?.NetworkSettings?.Networks || {});
    if (
      depLabels['smartward.project'] !== 'smartward-bench' ||
      depLabels['smartward.role'] !== expectedRole ||
      depLabels['smartward.bench.run'] !== benchRun
    ) {
      throw new Error(`ABORTED (A-guard): Dependency "${depName}" failed project/role/run label check.`);
    }
    if (depNets.length !== 1 || depNets[0] !== expectedNet) {
      throw new Error(`ABORTED (A-guard): Dependency "${depName}" networks=${JSON.stringify(depNets)} leaked outside ${expectedNet}.`);
    }
  }

  const healthUrl = `${apiBase.replace(/\/+$/, '')}/api/v1/health`;
  const health = await httpGetFn(healthUrl);
  if (health.status !== 200) {
    throw new Error(`ABORTED (A-guard): Readiness probe failed on ${healthUrl} (status=${health.status}).`);
  }
  let healthJson = {};
  try {
    healthJson = JSON.parse(health.body || '{}');
  } catch {
    throw new Error(`ABORTED (A-guard): Readiness probe returned invalid JSON on ${healthUrl}.`);
  }
  const healthData = healthJson?.data ?? healthJson;
  const ragIndex = healthData?.ragIndex;
  if (healthData?.status !== 'UP') {
    throw new Error(`ABORTED (A-guard): Readiness status is not UP on ${healthUrl} (got ${healthData?.status}).`);
  }
  if (
    !ragIndex ||
    ragIndex.status !== 'READY' ||
    ragIndex.syncComplete !== true ||
    ragIndex.failedChunks !== 0 ||
    ragIndex.hasError === true ||
    ragIndex.activeModel !== 'bkai_pho_bert_ft_v1'
  ) {
    throw new Error(
      `ABORTED (A-guard): RAG vector index is not READY on ${healthUrl} (status=${ragIndex?.status}, syncComplete=${ragIndex?.syncComplete}, failedChunks=${ragIndex?.failedChunks}, hasError=${ragIndex?.hasError}, activeModel=${ragIndex?.activeModel}).`
    );
  }

  return {
    benchRun,
    verifyContainer,
    apiBase,
    mappedPort: urlPort,
    network: expectedNet,
    postgresContainer: expectedPg,
    postgresDb: dbName,
    redisContainer: expectedRedis,
    sidecarContainer: expectedSidecar,
    profile: envMap.SPRING_PROFILES_ACTIVE || '',
    llmAnswerEnabled: (envMap.SMARTWARD_CHAT_LLM_ANSWER_ENABLED || 'false').toLowerCase() === 'true',
    llmPlannerEnabled: false,
    embeddingProvider,
    jarSha256: apiLabels['smartward.jar.sha256'] || process.env.R2_JAR_SHA256 || 'unknown',
    ragIndexStatus: ragIndex.status,
    ragIndexActiveModel: ragIndex.activeModel,
    ragIndexSyncComplete: true,
    readinessVerified: true,
  };
}
