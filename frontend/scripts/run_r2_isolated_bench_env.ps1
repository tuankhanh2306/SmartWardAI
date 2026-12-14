param(
  [string]$JarPath = "E:\SmartWardAI-m2-scenarios\backend\target\smartward-backend-1.0.0-SNAPSHOT.jar",
  [string]$Command = "",
  [int]$HostPort = 18094,
  [string]$LlmAnswerEnabled = "false"
)

$ErrorActionPreference = "Stop"
$runId = (Get-Date).ToUniversalTime().ToString("yyyyMMddHHmmss") + "-" + ([guid]::NewGuid().ToString("N").Substring(0, 6))
$benchRedis = "smartward-bench-redis-$runId"
$benchApi = "smartward-m2-verify"
$ephemeralPw = [guid]::NewGuid().ToString("N")
$tmpEnv = [System.IO.Path]::GetTempFileName()

function Get-CoreRedisDbSize {
  $pwLine = docker inspect smartward-backend --format "{{range .Config.Env}}{{println .}}{{end}}" | Select-String "^REDIS_PASSWORD="
  if (-not $pwLine) { return "UNKNOWN" }
  $corePw = $pwLine.ToString().Split("=", 2)[1].Trim()
  $out = docker exec smartward-redis redis-cli --no-auth-warning -a $corePw DBSIZE 2>$null
  return ($out | Out-String).Trim()
}

try {
  $dbSizeBefore = Get-CoreRedisDbSize
  $jarHash = (Get-FileHash $JarPath -Algorithm SHA256).Hash

  # 1. Start brand-new empty ephemeral benchmark Redis (NEVER touches smartward-redis)
  docker rm -f $benchApi 2>$null | Out-Null
  docker rm -f $benchRedis 2>$null | Out-Null
  docker run -d `
    --name $benchRedis `
    --network smartwardai_smartward-internal `
    -m 64m `
    --label "smartward.role=ephemeral-benchmark-redis" `
    --label "smartward.bench.run=$runId" `
    redis:7-alpine redis-server --requirepass $ephemeralPw --maxmemory 48mb --maxmemory-policy noeviction | Out-Null

  # 2. Extract base env from smartward-backend EXCEPT overriding Redis + rate limit + LLM flag + key
  $envLines = docker inspect smartward-backend --format "{{range .Config.Env}}{{println .}}{{end}}"
  $filteredEnv = $envLines | Where-Object {
    $_ -ne "" -and
    $_ -notmatch "^REDIS_HOST=" -and
    $_ -notmatch "^REDIS_PASSWORD=" -and
    $_ -notmatch "^SMARTWARD_CHAT_LLM_ANSWER_ENABLED=" -and
    $_ -notmatch "^RATE_LIMIT_RPM=" -and
    $_ -notmatch "^SPRING_PROFILES_ACTIVE="
  }
  $filteredEnv += "REDIS_HOST=$benchRedis"
  $filteredEnv += "REDIS_PASSWORD=$ephemeralPw"
  $filteredEnv += "SPRING_PROFILES_ACTIVE=dev"
  $filteredEnv += "SMARTWARD_CHAT_LLM_ANSWER_ENABLED=$LlmAnswerEnabled"
  $filteredEnv += "RATE_LIMIT_RPM=600"
  $filteredEnv | Set-Content -Path $tmpEnv -Encoding UTF8

  # 3. Boot isolated verification API container wired ONLY to $benchRedis
  docker run -d `
    --name $benchApi `
    --network smartwardai_smartward-internal `
    -m 640m `
    -p "127.0.0.1:${HostPort}:8080" `
    -v "${JarPath}:/app/app.jar:ro" `
    --label "smartward.role=ephemeral-benchmark-api" `
    --label "smartward.bench.run=$runId" `
    --env-file $tmpEnv `
    smartwardai-backend | Out-Null
  Remove-Item $tmpEnv -Force -ErrorAction SilentlyContinue

  # Confirm REDIS_HOST wiring on started container
  $wiredHost = ((docker inspect $benchApi --format "{{range .Config.Env}}{{println .}}{{end}}" | Select-String "^REDIS_HOST=").ToString().Split("=", 2)[1]).Trim()
  if ($wiredHost -ne $benchRedis) {
    throw "ABORTED: $benchApi REDIS_HOST=$wiredHost does not match ephemeral $benchRedis"
  }

  $ready = $false
  for ($i = 0; $i -lt 90; $i++) {
    Start-Sleep -Seconds 1
    $logs = docker logs $benchApi --tail 80 2>&1 | Out-String
    if ($logs -match "Started SmartWardApplication" -and $logs -match "Non-destructive procedure seeding completed") {
      $ready = $true
      break
    }
  }
  if (-not $ready) {
    throw "Container $benchApi failed to become ready within 90s"
  }

  Write-Output "BENCH_ENV_READY runId=$runId benchRedis=$benchRedis wiredHost=$wiredHost api=http://127.0.0.1:${HostPort} jarSha256=$jarHash coreRedisDbSizeBefore=$dbSizeBefore"

  if ($Command -and $Command.Trim().Length -gt 0) {
    $env:M2_API_BASE_URL = "http://127.0.0.1:${HostPort}"
    $env:VERIFY_CONTAINER = $benchApi
    $env:R2_JAR_SHA256 = $jarHash
    $env:CORE_REDIS_DBSIZE_PROOF = "core_smartward_redis_dbsize_before=$dbSizeBefore"
    Invoke-Expression $Command
    if ($LASTEXITCODE -ne 0) {
      throw "Benchmark command exited with code $LASTEXITCODE"
    }
  }
} finally {
  if (Test-Path $tmpEnv) { Remove-Item $tmpEnv -Force -ErrorAction SilentlyContinue }
  if ($Command -and $Command.Trim().Length -gt 0) {
    docker rm -f $benchApi 2>$null | Out-Null
    docker rm -f $benchRedis 2>$null | Out-Null
    $dbSizeAfter = Get-CoreRedisDbSize
    Write-Output "BENCH_ENV_CLEANED runId=$runId coreRedisDbSizeBefore=$dbSizeBefore coreRedisDbSizeAfter=$dbSizeAfter"
  }
}
