package vn.edu.uth.smartward.common;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.time.Duration;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Verifies Wave 2 Redis headroom protection against a real Redis 7.2.5 instance
 * configured with {@code --maxmemory 4mb --maxmemory-policy noeviction}.
 */
@Testcontainers(disabledWithoutDocker = true)
class QueryCacheRedisHeadroomTest {

    private static final String REDIS_PASS = "test_wave2_secret";

    @Container
    @SuppressWarnings("resource")
    static final GenericContainer<?> REDIS = new GenericContainer<>(DockerImageName.parse("redis:7.2.5-alpine"))
            .withExposedPorts(6379)
            .withCommand("redis-server",
                    "--requirepass", REDIS_PASS,
                    "--maxmemory", "4mb",
                    "--maxmemory-policy", "noeviction");

    @Test
    @DisplayName("RAG cache burst stops/evicts at headroom ceiling while OTT and JWT keys stay writable under noeviction")
    void ragBurstPreservesHeadroomForOttAndJwtUnderNoeviction() {
        RedisStandaloneConfiguration cfg = new RedisStandaloneConfiguration(REDIS.getHost(), REDIS.getMappedPort(6379));
        cfg.setPassword(REDIS_PASS);
        LettuceConnectionFactory factory = new LettuceConnectionFactory(cfg);
        factory.afterPropertiesSet();

        try {
            StringRedisTemplate redisTemplate = new StringRedisTemplate(factory);
            redisTemplate.afterPropertiesSet();

            // Pre-existing security keys (JWT revocation & Vault OTT)
            String existingJwtKey = "smartward:auth:revoked:jti-before-burst";
            String existingOttKey = "smartward:vault:token:ott-before-burst";
            redisTemplate.opsForValue().set(existingJwtKey, "1", Duration.ofHours(8));
            redisTemplate.opsForValue().set(existingOttKey, "{\"objectKey\":\"doc-1\",\"ward\":\"AG_P_LONGXUYEN\"}", Duration.ofHours(24));

            QueryCacheService cacheService = new QueryCacheService(redisTemplate, new ObjectMapper());
            cacheService.configureLimits(0.65, 32 * 1024, 1000, 16, 0L);

            // Simulate a 6 MB RAG burst (> 4 MB Redis maxmemory) with ~20 KB payloads
            String payload = "A".repeat(20_000);
            for (int i = 0; i < 300; i++) {
                cacheService.putResponse("burst-query-" + i, payload, 3600);
            }

            Properties memInfo = redisTemplate.execute((RedisCallback<Properties>) conn ->
                    conn.serverCommands().info("memory"));
            assertNotNull(memInfo);
            long usedMemory = Long.parseLong(memInfo.getProperty("used_memory"));
            long maxMemory = Long.parseLong(memInfo.getProperty("maxmemory"));
            assertTrue(maxMemory > 0, "Redis maxmemory must be active");
            assertTrue(usedMemory < maxMemory,
                    "Redis used_memory (" + usedMemory + ") must stay below maxmemory (" + maxMemory + ")");
            assertTrue(cacheService.getEvictedEntriesCount() > 0 || cacheService.getSkippedDueToMemoryPressure() > 0,
                    "Quota/headroom guard must activate during a 6MB burst on 4MB Redis");

            // Existing OTT & JWT keys must remain intact
            assertEquals("1", redisTemplate.opsForValue().get(existingJwtKey));
            assertNotNull(redisTemplate.opsForValue().get(existingOttKey));

            // New OTT & JWT writes MUST still succeed without OOM under noeviction
            String newJwtKey = "smartward:auth:revoked:jti-after-burst";
            String newOttKey = "smartward:vault:token:ott-after-burst";
            assertDoesNotThrow(() -> {
                redisTemplate.opsForValue().set(newJwtKey, "1", Duration.ofHours(8));
                redisTemplate.opsForValue().set(newOttKey, "{\"objectKey\":\"doc-2\",\"ward\":\"AG_P_RACHGIA\"}", Duration.ofHours(24));
            });
            assertEquals("1", redisTemplate.opsForValue().get(newJwtKey));
            assertNotNull(redisTemplate.opsForValue().get(newOttKey));
        } finally {
            factory.destroy();
        }
    }
}
