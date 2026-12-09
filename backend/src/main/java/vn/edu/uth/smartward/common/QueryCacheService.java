package vn.edu.uth.smartward.common;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Properties;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Distributed Semantic Query Cache on Redis.
 * Caches repeated citizen legal queries while protecting Redis {@code noeviction}
 * headroom reserved for security-critical Vault OTT, JWT revocation, and rate-limit keys.
 */
@Slf4j
@Service
public class QueryCacheService {

    private final StringRedisTemplate stringRedisTemplate;
    private final ObjectMapper objectMapper;

    private static final String LEGACY_CACHE_PREFIX = "smartward:cache:rag:";
    private static final String CACHE_PREFIX = "smartward:cache:rag:v2:";
    static final String CACHE_INDEX_KEY = "smartward:cache:rag:v2:_idx";
    private static final long DEFAULT_TTL_SECONDS = 3600; // 1 hour
    private static final long ESTIMATED_REDIS_ENTRY_OVERHEAD_BYTES = 512L;
    private static final long FORCE_PROBE_WRITE_BYTES = 64L * 1024L;
    private static final int MAX_EVICT_PER_WRITE = 64;

    @Value("${smartward.rag.cache.max-redis-memory-ratio:0.65}")
    private double maxRedisMemoryRatio = 0.65;

    @Value("${smartward.rag.cache.max-entry-bytes:32768}")
    private int maxEntryBytes = 32 * 1024;

    @Value("${smartward.rag.cache.max-entries:1000}")
    private int maxEntries = 1000;

    @Value("${smartward.rag.cache.evict-batch-size:16}")
    private int evictBatchSize = 16;

    @Value("${smartward.rag.cache.memory-probe-interval-ms:2000}")
    private long memoryProbeIntervalMs = 2000L;

    private volatile long lastMemoryProbeAtMs = 0L;
    private volatile long cachedUsedMemoryBytes = -1L;
    private volatile long cachedMaxMemoryBytes = 0L;
    private final AtomicLong bytesWrittenSinceProbe = new AtomicLong(0L);
    private final AtomicLong skippedDueToMemoryPressure = new AtomicLong(0L);
    private final AtomicLong skippedOversizeEntries = new AtomicLong(0L);
    private final AtomicLong evictedEntriesCount = new AtomicLong(0L);

    @Autowired
    public QueryCacheService(StringRedisTemplate stringRedisTemplate, ObjectMapper objectMapper) {
        this.stringRedisTemplate = stringRedisTemplate;
        this.objectMapper = objectMapper;
    }

    /**
     * Package-private hook for deterministic quota/headroom tests.
     */
    void configureLimits(double maxRedisMemoryRatio,
                         int maxEntryBytes,
                         int maxEntries,
                         int evictBatchSize,
                         long memoryProbeIntervalMs) {
        this.maxRedisMemoryRatio = maxRedisMemoryRatio;
        this.maxEntryBytes = maxEntryBytes;
        this.maxEntries = maxEntries;
        this.evictBatchSize = Math.max(1, evictBatchSize);
        this.memoryProbeIntervalMs = Math.max(0L, memoryProbeIntervalMs);
        resetMemoryProbeCache();
    }

    void resetMemoryProbeCache() {
        this.lastMemoryProbeAtMs = 0L;
        this.cachedUsedMemoryBytes = -1L;
        this.cachedMaxMemoryBytes = 0L;
        this.bytesWrittenSinceProbe.set(0L);
    }

    public long getSkippedDueToMemoryPressure() {
        return skippedDueToMemoryPressure.get();
    }

    public long getSkippedOversizeEntries() {
        return skippedOversizeEntries.get();
    }

    public long getEvictedEntriesCount() {
        return evictedEntriesCount.get();
    }

    /**
     * Retrieves cached RAG response for a query.
     */
    public <T> Optional<T> getCachedResponse(String query, Class<T> targetClass) {
        if (stringRedisTemplate == null || objectMapper == null) {
            return Optional.empty();
        }
        String cacheKey = buildCacheKey(query);
        try {
            String jsonVal = stringRedisTemplate.opsForValue().get(cacheKey);
            if (jsonVal != null && !jsonVal.isBlank()) {
                log.info("RAG Cache HIT for query: '{}' (Key: {})", truncate(query), cacheKey);
                return Optional.of(objectMapper.readValue(jsonVal, targetClass));
            }
        } catch (Exception e) {
            log.warn("Cache read failed for key {}: {}", cacheKey, e.getMessage());
        }
        return Optional.empty();
    }

    /**
     * Stores a response in Redis cache with default 1-hour TTL.
     */
    public void putResponse(String query, Object response) {
        putResponse(query, response, DEFAULT_TTL_SECONDS);
    }

    /**
     * Stores a response in Redis cache with explicit TTL, enforcing per-entry size cap,
     * RAG entry quota (FIFO eviction of RAG keys only), and Redis maxmemory headroom
     * so OTT/JWT keys are never starved under {@code noeviction}.
     */
    public void putResponse(String query, Object response, long ttlSeconds) {
        if (stringRedisTemplate == null || objectMapper == null || response == null || ttlSeconds <= 0) {
            return;
        }
        String cacheKey = buildCacheKey(query);
        try {
            String jsonVal = objectMapper.writeValueAsString(response);
            long payloadBytes = jsonVal.getBytes(StandardCharsets.UTF_8).length;
            if (maxEntryBytes > 0 && payloadBytes > maxEntryBytes) {
                skippedOversizeEntries.incrementAndGet();
                log.debug("Skipped caching oversize RAG response ({}B > {}B) for key {}",
                        payloadBytes, maxEntryBytes, cacheKey);
                return;
            }

            long estimatedWriteBytes = payloadBytes + cacheKey.length() + ESTIMATED_REDIS_ENTRY_OVERHEAD_BYTES;
            if (!ensureMemoryHeadroom(estimatedWriteBytes)) {
                skippedDueToMemoryPressure.incrementAndGet();
                log.warn("Skipped RAG cache write for key {} to preserve Redis OTT/JWT headroom (used={}B, max={}B, ratio={})",
                        cacheKey, cachedUsedMemoryBytes, cachedMaxMemoryBytes, maxRedisMemoryRatio);
                return;
            }

            enforceEntryQuota();

            stringRedisTemplate.opsForValue().set(cacheKey, jsonVal, Duration.ofSeconds(ttlSeconds));
            trackIndexedEntry(cacheKey, ttlSeconds);
            bytesWrittenSinceProbe.addAndGet(estimatedWriteBytes);
            log.info("Cached RAG response for query: '{}' (TTL: {}s, {}B)", truncate(query), ttlSeconds, payloadBytes);
        } catch (Exception e) {
            log.warn("Cache write failed for key {}: {}", cacheKey, e.getMessage());
        }
    }

    private boolean ensureMemoryHeadroom(long incomingBytes) {
        if (maxRedisMemoryRatio <= 0.0 || maxRedisMemoryRatio >= 1.0) {
            return true;
        }
        MemorySnapshot snapshot = readRedisMemory(false);
        if (snapshot == null || snapshot.maxMemoryBytes <= 0L) {
            return true;
        }
        long softCeiling = (long) (snapshot.maxMemoryBytes * maxRedisMemoryRatio);
        if (snapshot.usedMemoryBytes + incomingBytes <= softCeiling) {
            return true;
        }

        // Under memory pressure: first evict oldest RAG-only entries, then re-probe freshly
        int evicted = evictOldestRagEntries(evictBatchSize);
        if (evicted > 0) {
            MemorySnapshot refreshed = readRedisMemory(true);
            if (refreshed != null && refreshed.maxMemoryBytes > 0L) {
                long refreshedCeiling = (long) (refreshed.maxMemoryBytes * maxRedisMemoryRatio);
                return refreshed.usedMemoryBytes + incomingBytes <= refreshedCeiling;
            }
        }
        return false;
    }

    private void enforceEntryQuota() {
        if (maxEntries <= 0) {
            return;
        }
        ZSetOperations<String, String> zSetOps = stringRedisTemplate.opsForZSet();
        if (zSetOps == null) {
            return;
        }
        Long currentEntries = zSetOps.zCard(CACHE_INDEX_KEY);
        if (currentEntries != null && currentEntries >= maxEntries) {
            int excess = (int) Math.min(MAX_EVICT_PER_WRITE, Math.max(evictBatchSize, currentEntries - maxEntries + 1));
            evictOldestRagEntries(excess);
        }
    }

    private void trackIndexedEntry(String cacheKey, long ttlSeconds) {
        ZSetOperations<String, String> zSetOps = stringRedisTemplate.opsForZSet();
        if (zSetOps == null) {
            return;
        }
        zSetOps.add(CACHE_INDEX_KEY, cacheKey, System.currentTimeMillis());
        stringRedisTemplate.expire(CACHE_INDEX_KEY, Duration.ofSeconds(Math.max(ttlSeconds, DEFAULT_TTL_SECONDS) + 60L));
    }

    int evictOldestRagEntries(int count) {
        if (stringRedisTemplate == null || count <= 0) {
            return 0;
        }
        ZSetOperations<String, String> zSetOps = stringRedisTemplate.opsForZSet();
        if (zSetOps == null) {
            return 0;
        }
        Set<ZSetOperations.TypedTuple<String>> popped = zSetOps.popMin(CACHE_INDEX_KEY, count);
        if (popped == null || popped.isEmpty()) {
            return 0;
        }
        List<String> keysToDelete = new ArrayList<>(popped.size());
        for (ZSetOperations.TypedTuple<String> tuple : popped) {
            String key = tuple != null ? tuple.getValue() : null;
            if (key != null && key.startsWith(CACHE_PREFIX) && !CACHE_INDEX_KEY.equals(key)) {
                keysToDelete.add(key);
            }
        }
        if (keysToDelete.isEmpty()) {
            return 0;
        }
        stringRedisTemplate.delete(keysToDelete);
        evictedEntriesCount.addAndGet(keysToDelete.size());
        log.debug("Evicted {} oldest RAG cache entries to maintain Redis headroom", keysToDelete.size());
        return keysToDelete.size();
    }

    private MemorySnapshot readRedisMemory(boolean forceFresh) {
        long now = System.currentTimeMillis();
        boolean cacheValid = !forceFresh
                && cachedUsedMemoryBytes >= 0L
                && (now - lastMemoryProbeAtMs) < memoryProbeIntervalMs
                && bytesWrittenSinceProbe.get() < FORCE_PROBE_WRITE_BYTES;
        if (cacheValid) {
            return new MemorySnapshot(cachedUsedMemoryBytes, cachedMaxMemoryBytes);
        }

        try {
            Properties info = stringRedisTemplate.execute((RedisCallback<Properties>) connection ->
                    connection.serverCommands().info("memory"));
            if (info == null) {
                return null;
            }
            long used = parseLongProperty(info, "used_memory", -1L);
            long max = parseLongProperty(info, "maxmemory", 0L);
            if (used < 0L) {
                return null;
            }
            cachedUsedMemoryBytes = used;
            cachedMaxMemoryBytes = max;
            lastMemoryProbeAtMs = now;
            bytesWrittenSinceProbe.set(0L);
            return new MemorySnapshot(used, max);
        } catch (Exception e) {
            log.debug("Unable to probe Redis INFO memory: {}", e.getMessage());
            return null;
        }
    }

    private static long parseLongProperty(Properties props, String key, long fallback) {
        String raw = props.getProperty(key);
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        try {
            return Long.parseLong(raw.trim());
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }

    private record MemorySnapshot(long usedMemoryBytes, long maxMemoryBytes) {}

    /**
     * Normalizes query and generates an SHA-256 cache key.
     */
    public String buildCacheKey(String query) {
        if (query != null && (query.startsWith(CACHE_PREFIX) || query.startsWith(LEGACY_CACHE_PREFIX))) {
            return query;
        }
        return buildCacheKey(query, null, null);
    }

    /**
     * Overloaded cache key builder incorporating wardName and category into SHA-256 hash.
     */
    public String buildCacheKey(String query, String wardName, String category) {
        return buildCacheKey(query, null, wardName, category);
    }

    /**
     * SEC-05: Scoped cache key builder incorporating wardCode, wardName, and category into SHA-256 hash.
     * Prevents cache leakage across different administrative wards.
     */
    public String buildCacheKey(String query, String wardCode, String wardName, String category) {
        String normQuery = query == null ? "" : query.toLowerCase()
                .replaceAll("\\p{Punct}", "")
                .replaceAll("\\s+", " ")
                .trim();
        String normWardCode = wardCode == null ? "" : wardCode.trim().toUpperCase();
        String normWard = wardName == null ? "" : wardName.toLowerCase()
                .replaceAll("\\p{Punct}", "")
                .replaceAll("\\s+", " ")
                .trim();
        String normCategory = category == null ? "" : category.toLowerCase()
                .replaceAll("\\p{Punct}", "")
                .replaceAll("\\s+", " ")
                .trim();

        StringBuilder sb = new StringBuilder(normQuery);
        if (!normWardCode.isEmpty()) {
            sb.append("::wardCode=").append(normWardCode);
        }
        if (!normWard.isEmpty()) {
            sb.append("::wardName=").append(normWard);
        }
        if (!normCategory.isEmpty()) {
            sb.append("::category=").append(normCategory);
        }
        return CACHE_PREFIX + hashString(sb.toString());
    }

    /**
     * Retrieves cached RAG response for scoped query, ward, and category.
     */
    public <T> Optional<T> getCachedResponse(String query, String wardName, String category, Class<T> targetClass) {
        String cacheKey = buildCacheKey(query, wardName, category);
        return getCachedResponse(cacheKey, targetClass);
    }

    /**
     * Stores a response in Redis cache for scoped query, ward, and category with default TTL.
     */
    public void putResponse(String query, String wardName, String category, Object response) {
        putResponse(query, wardName, category, response, DEFAULT_TTL_SECONDS);
    }

    /**
     * Stores a response in Redis cache for scoped query, ward, and category with explicit TTL.
     */
    public void putResponse(String query, String wardName, String category, Object response, long ttlSeconds) {
        String cacheKey = buildCacheKey(query, wardName, category);
        putResponse(cacheKey, response, ttlSeconds);
    }

    /**
     * Evicts all cached RAG responses when procedure legal content is newly published.
     * Uses non-blocking Redis SCAN in batches (never blocking O(N) KEYS *).
     */
    public void clearAllRagCache() {
        try {
            if (stringRedisTemplate != null) {
                org.springframework.data.redis.core.ScanOptions scanOptions =
                        org.springframework.data.redis.core.ScanOptions.scanOptions()
                                .match(CACHE_PREFIX + "*")
                                .count(200)
                                .build();
                long evicted = 0L;
                java.util.List<String> batch = new java.util.ArrayList<>(200);
                try (org.springframework.data.redis.core.Cursor<String> cursor = stringRedisTemplate.scan(scanOptions)) {
                    while (cursor != null && cursor.hasNext()) {
                        batch.add(cursor.next());
                        if (batch.size() >= 200) {
                            stringRedisTemplate.delete(batch);
                            evicted += batch.size();
                            batch.clear();
                        }
                    }
                }
                if (!batch.isEmpty()) {
                    stringRedisTemplate.delete(batch);
                    evicted += batch.size();
                }
                stringRedisTemplate.delete(CACHE_INDEX_KEY);
                resetMemoryProbeCache();
                if (evicted > 0) {
                    log.info("Evicted {} cached RAG responses via SCAN after procedure update", evicted);
                }
            }
        } catch (Exception e) {
            log.warn("Failed to evict RAG cache keys via SCAN: {}", e.getMessage());
        }
    }

    private String hashString(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder hexString = new StringBuilder();
            for (byte b : hash) {
                String hex = Integer.toHexString(0xff & b);
                if (hex.length() == 1) hexString.append('0');
                hexString.append(hex);
            }
            return hexString.substring(0, 16); // 16-char prefix
        } catch (NoSuchAlgorithmException e) {
            return String.valueOf(input.hashCode());
        }
    }

    private String truncate(String text) {
        if (text == null) return "";
        return text.length() > 40 ? text.substring(0, 40) + "..." : text;
    }
}
