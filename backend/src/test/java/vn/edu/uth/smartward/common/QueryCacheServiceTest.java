package vn.edu.uth.smartward.common;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.DefaultTypedTuple;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.data.redis.core.ZSetOperations;

import java.time.Duration;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.Optional;
import java.util.Properties;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class QueryCacheServiceTest {

    @Mock
    private StringRedisTemplate stringRedisTemplate;

    @Mock
    private ValueOperations<String, String> valueOperations;

    private QueryCacheService cacheService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        cacheService = new QueryCacheService(stringRedisTemplate, objectMapper);
    }

    @Test
    void testBuildCacheKey_shouldNormalizeWhitespaceAndPunctuation() {
        String q1 = "Làm khai sinh mất bao lâu???";
        String q2 = "  làm khai sinh mất bao lâu   ";

        String key1 = cacheService.buildCacheKey(q1);
        String key2 = cacheService.buildCacheKey(q2);

        assertEquals(key1, key2, "Normalized queries should generate the same cache key");
        assertTrue(key1.startsWith("smartward:cache:rag:"));
    }

    @Test
    void testGetCachedResponse_shouldReturnEmptyWhenKeyNotFound() {
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(anyString())).thenReturn(null);

        Optional<String> result = cacheService.getCachedResponse("câu hỏi chưa từng hỏi", String.class);

        assertTrue(result.isEmpty());
    }

    @Test
    void testGetCachedResponse_shouldReturnParsedObjectOnHit() {
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(anyString())).thenReturn("\"Đáp án từ cache\"");

        Optional<String> result = cacheService.getCachedResponse("thủ tục kết hôn", String.class);

        assertTrue(result.isPresent());
        assertEquals("Đáp án từ cache", result.get());
    }

    @Test
    void testBuildCacheKey_withWardAndCategory_shouldDifferentiateLocality() {
        String query = "Thủ tục khai sinh";
        String key1 = cacheService.buildCacheKey(query, "Phường Mỹ Long", "Hộ tịch");
        String key2 = cacheService.buildCacheKey(query, "Phường Mỹ Bình", "Hộ tịch");
        String key3 = cacheService.buildCacheKey(query, "Phường Mỹ Long", "Đất đai");

        assertNotEquals(key1, key2, "Different wards should produce distinct cache keys");
        assertNotEquals(key1, key3, "Different categories should produce distinct cache keys");
        assertTrue(key1.startsWith("smartward:cache:rag:"));
    }

    @Test
    void testBuildCacheKey_withNullWardAndCategory_shouldMatchSingleArgKey() {
        String query = "Thủ tục làm căn cước";
        String keySingle = cacheService.buildCacheKey(query);
        String keyMulti = cacheService.buildCacheKey(query, null, null);

        assertEquals(keySingle, keyMulti, "Single arg and null ward/category should produce identical cache keys");
    }

    @Test
    void testPutResponse_shouldSkipOversizePayload() {
        cacheService.configureLimits(0.65, 64, 100, 8, 2000L);

        cacheService.putResponse("thủ tục lớn", "x".repeat(200), 600);

        assertEquals(1L, cacheService.getSkippedOversizeEntries());
        verify(stringRedisTemplate, never()).opsForValue();
    }

    @Test
    void testPutResponse_shouldSkipWhenRedisMemoryExceedsHeadroomRatio() {
        cacheService.configureLimits(0.65, 32768, 100, 8, 0L);
        Properties memInfo = new Properties();
        memInfo.setProperty("used_memory", String.valueOf(70L * 1024L * 1024L));
        memInfo.setProperty("maxmemory", String.valueOf(100L * 1024L * 1024L));
        when(stringRedisTemplate.execute(any(RedisCallback.class))).thenReturn(memInfo);
        @SuppressWarnings("unchecked")
        ZSetOperations<String, String> zSetOps = mock(ZSetOperations.class);
        when(stringRedisTemplate.opsForZSet()).thenReturn(zSetOps);
        when(zSetOps.popMin(eq(QueryCacheService.CACHE_INDEX_KEY), eq(8L))).thenReturn(Set.of());

        cacheService.putResponse("câu hỏi khi đầy RAM", "nội dung", 600);

        assertEquals(1L, cacheService.getSkippedDueToMemoryPressure());
        verify(stringRedisTemplate, never()).opsForValue();
    }

    @Test
    void testPutResponse_shouldEvictOnlyRagKeysWhenEntryQuotaReached() {
        cacheService.configureLimits(0.65, 32768, 2, 2, 2000L);
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        @SuppressWarnings("unchecked")
        ZSetOperations<String, String> zSetOps = mock(ZSetOperations.class);
        when(stringRedisTemplate.opsForZSet()).thenReturn(zSetOps);
        when(zSetOps.zCard(QueryCacheService.CACHE_INDEX_KEY)).thenReturn(2L);

        Set<ZSetOperations.TypedTuple<String>> popped = new LinkedHashSet<>();
        popped.add(new DefaultTypedTuple<>("smartward:cache:rag:v2:oldest1", 1.0));
        // Defensive guard check: even if an unexpected non-RAG key appeared in index, never delete OTT/JWT keys
        popped.add(new DefaultTypedTuple<>("smartward:vault:token:must-never-delete", 2.0));
        when(zSetOps.popMin(eq(QueryCacheService.CACHE_INDEX_KEY), eq(2L))).thenReturn(popped);

        cacheService.putResponse("câu hỏi mới", "đáp án", 600);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Collection<String>> deleteCaptor = ArgumentCaptor.forClass(Collection.class);
        verify(stringRedisTemplate).delete(deleteCaptor.capture());
        assertEquals(1, deleteCaptor.getValue().size());
        assertTrue(deleteCaptor.getValue().contains("smartward:cache:rag:v2:oldest1"));
        assertFalse(deleteCaptor.getValue().contains("smartward:vault:token:must-never-delete"));
        verify(valueOperations).set(anyString(), anyString(), eq(Duration.ofSeconds(600)));
        verify(zSetOps).add(eq(QueryCacheService.CACHE_INDEX_KEY), anyString(), anyDouble());
    }
}
