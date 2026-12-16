param(
  [string]$JarPath = "E:\SmartWardAI-m2-scenarios\backend\target\smartward-backend-1.0.0-SNAPSHOT.jar",
  [string]$Command = "",
  [int]$HostPort = 18094,
  [string]$LlmAnswerEnabled = "false",
  [string]$RunLabel = "isolated-bench",
  [switch]$LocalOnly
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($Command)) {
  throw "ABORTED: -Command is required so isolated stack never lingers without lifecycle ownership."
}
if (-not (Test-Path $JarPath)) {
  throw "ABORTED: JarPath not found: $JarPath"
}
if ($LocalOnly -and $LlmAnswerEnabled -eq "true") {
  throw "LocalOnly requires LlmAnswerEnabled=false."
}

$runId = (Get-Date).ToUniversalTime().ToString("yyyyMMddHHmmss") + "-" + ([guid]::NewGuid().ToString("N").Substring(0, 6))
$benchNet = "smartward-bench-net-$runId"
$benchPg = "smartward-bench-pg-$runId"
$benchRedis = "smartward-bench-redis-$runId"
$benchSidecar = "smartward-bench-sidecar-$runId"
$benchApi = "smartward-bench-api-$runId"

$ephemeralDbName = "smartward_bench_db"
$ephemeralDbUser = "bench_user"
$ephemeralDbPw = ([guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")).Substring(0, 32)
$ephemeralRedisPw = ([guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")).Substring(0, 32)
$ephemeralVaultKey = ([guid]::NewGuid().ToString("N") + "Ab9x").Substring(0, 32)
$ephemeralJwtSecret = ([guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N"))

$tmpEnv = [System.IO.Path]::GetTempFileName()
$jarHash = (Get-FileHash $JarPath -Algorithm SHA256).Hash

try {
  $networkOptions = @()
  if ($LocalOnly) { $networkOptions += "--internal" }
  # 1. Create air-gapped per-run bridge network (NEVER attached to smartwardai_smartward-internal)
  docker network create `
    --driver bridge `
    @networkOptions `
    --label "smartward.project=smartward-bench" `
    --label "smartward.bench.run=$runId" `
    --label "smartward.bench.label=$RunLabel" `
    $benchNet | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Failed creating isolated network $benchNet" }

  # 2. Start isolated ephemeral PostgreSQL (pgvector/pg16, synthetic Flyway migrations + seed only)
  docker run -d `
    --name $benchPg `
    --network $benchNet `
    -m 320m `
    -e "POSTGRES_DB=$ephemeralDbName" `
    -e "POSTGRES_USER=$ephemeralDbUser" `
    -e "POSTGRES_PASSWORD=$ephemeralDbPw" `
    --label "smartward.project=smartward-bench" `
    --label "smartward.role=ephemeral-benchmark-postgres" `
    --label "smartward.bench.run=$runId" `
    pgvector/pgvector:pg16 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Failed starting isolated postgres $benchPg" }

  # 3. Start isolated ephemeral empty Redis
  docker run -d `
    --name $benchRedis `
    --network $benchNet `
    -m 64m `
    --label "smartward.project=smartward-bench" `
    --label "smartward.role=ephemeral-benchmark-redis" `
    --label "smartward.bench.run=$runId" `
    redis:7.2.5-alpine redis-server --requirepass $ephemeralRedisPw --maxmemory 48mb --maxmemory-policy noeviction | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Failed starting isolated redis $benchRedis" }

  # 4. Start isolated ephemeral AI sidecar on $benchNet (deterministic local PhoBERT embeddings/matcher)
  docker run -d `
    --name $benchSidecar `
    --network $benchNet `
    -m 512m `
    --label "smartward.project=smartward-bench" `
    --label "smartward.role=ephemeral-benchmark-sidecar" `
    --label "smartward.bench.run=$runId" `
    smartwardai-ai-sidecar | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Failed starting isolated sidecar $benchSidecar" }

  # Wait for isolated PostgreSQL & Sidecar readiness before booting API
  $pgReady = $false
  for ($i = 0; $i -lt 45; $i++) {
    docker exec $benchPg pg_isready -U $ephemeralDbUser -d $ephemeralDbName 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $pgReady = $true; break }
    Start-Sleep -Seconds 1
  }
  if (-not $pgReady) { throw "Isolated PostgreSQL $benchPg not ready within 45s" }

  $sidecarReady = $false
  for ($i = 0; $i -lt 45; $i++) {
    docker exec $benchSidecar curl -sf http://127.0.0.1:8000/health 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $sidecarReady = $true; break }
    Start-Sleep -Seconds 1
  }
  if (-not $sidecarReady) { throw "Isolated AI sidecar $benchSidecar not ready within 45s" }

  # 5. Build STRICT explicit allowlist env file (ZERO inspection or copying of core smartward-backend env/secrets;
  #    GEMINI_API_KEY is injected solely via process environment variable `-e GEMINI_API_KEY`, never written to disk or argv)
  $isFlagOn = ($LlmAnswerEnabled.Trim().ToLowerInvariant() -eq "true")
  $geminiKey = "mock-key-for-local-testing"
  if ($isFlagOn) {
    $procBenchKey = [Environment]::GetEnvironmentVariable("BENCH_GEMINI_API_KEY", "Process")
    $userBenchKey = if ([string]::IsNullOrWhiteSpace($procBenchKey)) { [Environment]::GetEnvironmentVariable("BENCH_GEMINI_API_KEY", "User") } else { $null }
    $resolvedBenchKey = if (-not [string]::IsNullOrWhiteSpace($procBenchKey)) { $procBenchKey } else { $userBenchKey }
    if (-not [string]::IsNullOrWhiteSpace($resolvedBenchKey)) {
      $geminiKey = $resolvedBenchKey.Trim()
    }
  }

  $allowlistEnv = @(
    "SPRING_PROFILES_ACTIVE=dev"
    "DB_HOST=$benchPg"
    "DB_PORT=5432"
    "DB_NAME=$ephemeralDbName"
    "DB_USER=$ephemeralDbUser"
    "DB_PASS=$ephemeralDbPw"
    "REDIS_HOST=$benchRedis"
    "REDIS_PORT=6379"
    "REDIS_PASSWORD=$ephemeralRedisPw"
    "SIDECAR_ENABLED=true"
    "SIDECAR_URL=http://${benchSidecar}:8000"
    "SIDECAR_TIMEOUT_MS=15000"
    "EMBEDDING_PROVIDER=sidecar"
    "MINIO_ENDPOINT=http://127.0.0.1:19999"
    "MINIO_ACCESS_KEY=bench_disabled"
    "MINIO_SECRET_KEY=bench_disabled_secret_32bytes_min"
    "MINIO_BUCKET_NAME=smartward-bench-disabled"
    "VAULT_ENCRYPTION_KEY=$ephemeralVaultKey"
    "VAULT_FAIL_CLOSED=true"
    "JWT_SECRET=$ephemeralJwtSecret"
    "JWT_REVOCATION_FAIL_CLOSED=true"
    "SMARTWARD_AGENT_LLM_PLANNER_ENABLED=false"
    "SMARTWARD_CHAT_LLM_ANSWER_ENABLED=$LlmAnswerEnabled"
    "SMARTWARD_AI_LOCAL_ONLY=$($LocalOnly.IsPresent.ToString().ToLowerInvariant())"
    "GEMINI_MODEL=gemini-3.5-flash-lite"
    "RAG_DEFAULT_THRESHOLD=0.78"
    "RAG_THETA_LOWER=0.42"
    "SMARTWARD_RAG_SEEDER_DELAY_MS=0"
    "SMARTWARD_RAG_SEEDER_ASYNC=false"
    "RATE_LIMIT_RPM=600"
    "SPRINGDOC_API_DOCS_ENABLED=false"
    "SPRINGDOC_SWAGGER_UI_ENABLED=false"
  )
  $allowlistEnv | Set-Content -Path $tmpEnv -Encoding UTF8

  # 6. Boot isolated API bound strictly to loopback 127.0.0.1:$HostPort on $benchNet ONLY
  $env:GEMINI_API_KEY = $geminiKey
  try {
    docker run -d `
      --name $benchApi `
      --network $benchNet `
      -m 640m `
      -p "127.0.0.1:${HostPort}:8080" `
      -v "${JarPath}:/app/app.jar:ro" `
      --label "smartward.project=smartward-bench" `
      --label "smartward.role=ephemeral-benchmark-api" `
      --label "smartward.bench.run=$runId" `
      --label "smartward.bench.label=$RunLabel" `
      --label "smartward.jar.sha256=$jarHash" `
      -e GEMINI_API_KEY `
      --env-file $tmpEnv `
      smartwardai-backend | Out-Null
    $dockerRunExit = $LASTEXITCODE
  } finally {
    Remove-Item Env:GEMINI_API_KEY -ErrorAction SilentlyContinue
  }
  if ($dockerRunExit -ne 0) { throw "Failed starting isolated API $benchApi" }
  Remove-Item $tmpEnv -Force -ErrorAction SilentlyContinue

  # Verify Flyway + synthetic seeder + full ragIndex vector backfill READY directly via /api/v1/health
  $apiReady = $false
  $readyRagIndex = $null
  $healthUrl = "http://127.0.0.1:${HostPort}/api/v1/health"
  for ($i = 0; $i -lt 120; $i++) {
    Start-Sleep -Seconds 2
    try {
      if ($LocalOnly) {
        $internalHealth = docker exec $benchSidecar curl -fsS --max-time 3 "http://${benchApi}:8080/api/v1/health" 2>$null
        if ($LASTEXITCODE -ne 0) { continue }
        $health = $internalHealth | ConvertFrom-Json
      } else {
        $health = Invoke-RestMethod -Uri $healthUrl -Method GET -TimeoutSec 3 -UseBasicParsing
      }
      $hData = $health.data
      $ragIdx = $hData.ragIndex
      if ($ragIdx -and ($ragIdx.status -eq "ERROR" -or $ragIdx.status -eq "DEGRADED" -or $ragIdx.hasError -eq $true)) {
        docker logs $benchApi --tail 80 2>&1 | Write-Output
        throw "ABORTED: Isolated API $benchApi reported ragIndex status=$($ragIdx.status) failedChunks=$($ragIdx.failedChunks) hasError=$($ragIdx.hasError)"
      }
      if ($hData.status -eq "UP" `
          -and $ragIdx `
          -and $ragIdx.status -eq "READY" `
          -and $ragIdx.syncComplete -eq $true `
          -and [int]$ragIdx.failedChunks -eq 0 `
          -and $ragIdx.hasError -eq $false `
          -and $ragIdx.activeModel -eq "bkai_pho_bert_ft_v1") {
        $apiReady = $true
        $readyRagIndex = $ragIdx
        break
      }
    } catch {
      if ($_.Exception.Message -match "^ABORTED:") { throw }
      # Still booting HTTP listener, running Flyway migrations, or finishing 101-chunk embedding backfill
    }
  }
  if (-not $apiReady) {
    docker logs $benchApi --tail 80 2>&1 | Write-Output
    throw "Isolated API $benchApi failed readiness check (status=UP & ragIndex=READY) on $healthUrl within 240s"
  }

  $manifest = @{
    runId = $runId
    runLabel = $RunLabel
    profile = "dev"
    llmAnswerEnabled = $LlmAnswerEnabled
    llmPlannerEnabled = "false"
    embeddingProvider = "sidecar"
    jarSha256 = $jarHash
    apiBase = "http://127.0.0.1:${HostPort}"
    network = $benchNet
    apiContainer = $benchApi
    postgresContainer = $benchPg
    postgresDb = $ephemeralDbName
    redisContainer = $benchRedis
    sidecarContainer = $benchSidecar
    ragIndex = $readyRagIndex
  } | ConvertTo-Json -Compress -Depth 5
  Write-Output ("BENCH_ENV_READY " + $manifest)

  $env:M2_API_BASE_URL = "http://127.0.0.1:${HostPort}"
  $env:VERIFY_CONTAINER = $benchApi
  $env:VERIFY_SIDECAR_CONTAINER = $benchSidecar
  $env:BENCH_RUN_ID = $runId
  $env:R2_JAR_SHA256 = $jarHash
  Invoke-Expression $Command
  if ($LASTEXITCODE -ne 0) {
    throw "Benchmark command exited with code $LASTEXITCODE"
  }
} finally {
  Remove-Item Env:GEMINI_API_KEY -ErrorAction SilentlyContinue
  if (Test-Path $tmpEnv) { Remove-Item $tmpEnv -Force -ErrorAction SilentlyContinue }
  foreach ($c in @($benchApi, $benchSidecar, $benchRedis, $benchPg)) {
    docker rm -f $c 2>$null | Out-Null
  }
  docker network rm $benchNet 2>$null | Out-Null
  Write-Output ("BENCH_ENV_CLEANED runId=$runId network=$benchNet removedContainers=$benchApi,$benchSidecar,$benchRedis,$benchPg")
}
