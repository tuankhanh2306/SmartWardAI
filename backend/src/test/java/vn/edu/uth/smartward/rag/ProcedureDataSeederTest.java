package vn.edu.uth.smartward.rag;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import vn.edu.uth.smartward.ai.AiModelClient;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;
import vn.edu.uth.smartward.common.QueryCacheService;
import vn.edu.uth.smartward.common.RedisRateLimiter;
import vn.edu.uth.smartward.rag.dto.RagAskRequest;
import vn.edu.uth.smartward.rag.dto.RagAskResponse;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ProcedureDataSeederTest {

    @Test
    @DisplayName("429 mid-sync retries with backoff, pauses batch, keeps activeQueryEmbeddingModel unchanged, and resumes from remaining chunks")
    void sync429MidRun_retriesPausesKeepsOldQueryModelAndResumesCleanly() {
        AdminProcedureRepository procRepo = mock(AdminProcedureRepository.class);
        LegalChunkRepository chunkRepo = mock(LegalChunkRepository.class);
        AiModelClient aiClient = mock(AiModelClient.class);

        LegalChunk c1 = LegalChunk.builder().id(1L).chunkCode("C1").title("T1").content("Khai sinh").status("ACTIVE").embeddingModel("bkai_pho_bert_ft_v1").build();
        LegalChunk c2 = LegalChunk.builder().id(2L).chunkCode("C2").title("T2").content("Ket hon").status("ACTIVE").embeddingModel("bkai_pho_bert_ft_v1").build();
        LegalChunk c3 = LegalChunk.builder().id(3L).chunkCode("C3").title("T3").content("Khai tu").status("ACTIVE").embeddingModel("bkai_pho_bert_ft_v1").build();
        LegalChunk c4 = LegalChunk.builder().id(4L).chunkCode("C4").title("T4").content("Cu tru").status("ACTIVE").embeddingModel("bkai_pho_bert_ft_v1").build();

        when(aiClient.getEmbeddingModelId()).thenReturn("gemini-embedding-001");
        when(aiClient.toPgVectorString(any())).thenReturn("[0.5,0.5]");
        when(chunkRepo.findDominantActiveEmbeddingModel()).thenReturn(Optional.of("bkai_pho_bert_ft_v1"));

        // Run 1: all 4 chunks need sync to gemini-embedding-001; chunk 3 always hits 429/AI_SERVICE_UNAVAILABLE
        when(chunkRepo.findByEmbeddingIsNullOrEmbeddingModelNot("gemini-embedding-001"))
                .thenReturn(List.of(c1, c2, c3, c4))
                .thenReturn(List.of(c3, c4));

        AtomicInteger c3AttemptsRun1 = new AtomicInteger(0);
        when(aiClient.generateEmbedding(anyString())).thenAnswer(inv -> {
            String text = inv.getArgument(0);
            if (text.contains("Khai tu") && c3AttemptsRun1.get() < 3) {
                c3AttemptsRun1.incrementAndGet();
                throw new BusinessException(ErrorCode.AI_SERVICE_UNAVAILABLE, "429 TOO_MANY_REQUESTS");
            }
            return new float[]{0.5f, 0.5f};
        });

        ProcedureDataSeeder seeder = new ProcedureDataSeeder(procRepo, chunkRepo, new ObjectMapper(), aiClient);
        ReflectionTestUtils.setField(seeder, "maxRetries", 2);
        ReflectionTestUtils.setField(seeder, "retryBaseBackoffMs", 1L);
        ReflectionTestUtils.setField(seeder, "syncDelayMs", 0L);

        int syncedRun1 = seeder.synchronizeEmbeddingModelOnStartup();

        assertEquals(2, syncedRun1, "Only chunks C1 and C2 should succeed before 429 pause at C3");
        assertEquals(3, c3AttemptsRun1.get(), "Chunk C3 should be attempted 1 initial + 2 retries");
        assertEquals("gemini-embedding-001", c1.getEmbeddingModel());
        assertEquals("gemini-embedding-001", c2.getEmbeddingModel());
        assertEquals("bkai_pho_bert_ft_v1", c3.getEmbeddingModel());
        assertEquals("bkai_pho_bert_ft_v1", c4.getEmbeddingModel());

        // Atomic switch guard: active query model MUST stay on old dominant model until 100% synced
        assertEquals("bkai_pho_bert_ft_v1", seeder.getActiveQueryEmbeddingModel());
        assertFalse(seeder.isEmbeddingSyncComplete());
        assertFalse(seeder.isQueryModelAlignedWithClient("gemini-embedding-001"));

        // Run 2: quota recovers -> resume ONLY remaining C3 and C4 (C1 and C2 must NOT be re-embedded)
        reset(aiClient);
        when(aiClient.getEmbeddingModelId()).thenReturn("gemini-embedding-001");
        when(aiClient.toPgVectorString(any())).thenReturn("[0.9,0.1]");
        when(aiClient.generateEmbedding(anyString())).thenReturn(new float[]{0.9f, 0.1f});

        int syncedRun2 = seeder.synchronizeEmbeddingModelOnStartup();

        assertEquals(2, syncedRun2, "Resume run must process only remaining C3 and C4");
        assertEquals("gemini-embedding-001", c3.getEmbeddingModel());
        assertEquals("gemini-embedding-001", c4.getEmbeddingModel());
        assertEquals("gemini-embedding-001", seeder.getActiveQueryEmbeddingModel(),
                "Active query embedding model switches atomically only after 100% chunks sync");
        assertTrue(seeder.isEmbeddingSyncComplete());
        assertTrue(seeder.isQueryModelAlignedWithClient("gemini-embedding-001"));
        verify(aiClient, never()).generateEmbedding(contains("Khai sinh"));
        verify(aiClient, never()).generateEmbedding(contains("Ket hon"));
    }

    @Test
    @DisplayName("RagQueryService skips incompatible vector queries while ProcedureDataSeeder background sync is incomplete")
    void ragQueryService_skipsVectorSearchUntilSeederCompletesTargetModelSync() {
        LegalChunkRepository chunkRepo = mock(LegalChunkRepository.class);
        AiModelClient aiClient = mock(AiModelClient.class);
        QueryCacheService cacheService = mock(QueryCacheService.class);
        RedisRateLimiter rateLimiter = mock(RedisRateLimiter.class);
        ProcedureDataSeeder seeder = mock(ProcedureDataSeeder.class);

        when(rateLimiter.isAllowed(anyString())).thenReturn(true);
        when(cacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiClient.getEmbeddingModelId()).thenReturn("gemini-embedding-001");
        when(seeder.isQueryModelAlignedWithClient("gemini-embedding-001")).thenReturn(false);
        when(seeder.getActiveQueryEmbeddingModel()).thenReturn("bkai_pho_bert_ft_v1");

        RagQueryService service = new RagQueryService(chunkRepo, aiClient, cacheService, rateLimiter);
        ReflectionTestUtils.setField(service, "procedureDataSeeder", seeder);
        ReflectionTestUtils.setField(service, "defaultThreshold", 0.78);
        ReflectionTestUtils.setField(service, "defaultThetaLower", 0.42);
        ReflectionTestUtils.setField(service, "defaultTopK", 3);

        service.askQuestion(RagAskRequest.builder().question("Đăng ký khai sinh cho con cần những giấy tờ gì?").build(), "127.0.0.1");

        verify(aiClient, never()).generateEmbedding(anyString());
        verify(chunkRepo, never()).findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt());
    }

    @Test
    @DisplayName("LEGAL_BASIS chunks and 5 reference-only placeholders are excluded from vector embedding sync")
    void legalBasisAndReferencePlaceholders_areExcludedFromVectorSync() {
        AdminProcedureRepository procRepo = mock(AdminProcedureRepository.class);
        LegalChunkRepository chunkRepo = mock(LegalChunkRepository.class);
        AiModelClient aiClient = mock(AiModelClient.class);

        AdminProcedure birthProc = AdminProcedure.builder().id(1L).procedureCode("TTHC-HT-01").procedureName("Khai sinh").build();
        AdminProcedure landPlaceholder = AdminProcedure.builder().id(2L).procedureCode("TTHC-DC-01").procedureName("Biến động đất đai").build();

        LegalChunk legalBasisChunk = LegalChunk.builder()
                .id(10L).procedure(birthProc).chunkCode("TTHC-HT-01_V27_LEGAL_BASIS").chunkType("LEGAL_BASIS")
                .title("Căn cứ pháp lý").content("Luật Hộ tịch").status("ACTIVE").build();
        LegalChunk placeholderChunk = LegalChunk.builder()
                .id(11L).procedure(landPlaceholder).chunkCode("TTHC-DC-01_V27_OVERVIEW").chunkType("OVERVIEW")
                .title("Tổng quan").content("Đang chờ xác minh tại An Giang").status("ACTIVE").build();
        LegalChunk activeOverview = LegalChunk.builder()
                .id(12L).procedure(birthProc).chunkCode("TTHC-HT-01_V27_OVERVIEW").chunkType("OVERVIEW")
                .title("Tổng quan khai sinh").content("Nộp tại Bộ phận Một cửa").status("ACTIVE").build();

        when(aiClient.getEmbeddingModelId()).thenReturn("bkai_pho_bert_ft_v1");
        when(aiClient.generateEmbedding(anyString())).thenReturn(new float[]{0.3f, 0.7f});
        when(aiClient.toPgVectorString(any())).thenReturn("[0.3,0.7]");
        when(chunkRepo.findByEmbeddingIsNullOrEmbeddingModelNot("bkai_pho_bert_ft_v1"))
                .thenReturn(List.of(legalBasisChunk, placeholderChunk, activeOverview));

        ProcedureDataSeeder seeder = new ProcedureDataSeeder(procRepo, chunkRepo, new ObjectMapper(), aiClient);
        int synced = seeder.synchronizeEmbeddingModelOnStartup();

        assertEquals(1, synced, "Only non-LEGAL_BASIS active chunk of real procedure should be embedded");
        verify(aiClient, times(1)).generateEmbedding(anyString());
        assertNull(legalBasisChunk.getEmbedding());
        assertNull(placeholderChunk.getEmbedding());
        assertEquals("bkai_pho_bert_ft_v1", activeOverview.getEmbeddingModel());
        assertEquals("READY", seeder.getIndexStatus());
        assertNull(seeder.getLastSyncError());
    }

    @Test
    @DisplayName("Exceptions in ProcedureDataSeeder (e.g. lazy proxy) are NEVER swallowed: emits log.error and sets ERROR/DEGRADED state")
    void exceptionsInSeeder_mustLogErrorAndExposeStatus() {
        AdminProcedureRepository procRepo = mock(AdminProcedureRepository.class);
        LegalChunkRepository chunkRepo = mock(LegalChunkRepository.class);
        AiModelClient aiClient = mock(AiModelClient.class);

        ch.qos.logback.classic.Logger seederLogger =
                (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(ProcedureDataSeeder.class);
        ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent> appender =
                new ch.qos.logback.core.read.ListAppender<>();
        appender.start();
        seederLogger.addAppender(appender);

        try {
            when(aiClient.getEmbeddingModelId()).thenReturn("bkai_pho_bert_ft_v1");
            when(chunkRepo.findByEmbeddingIsNullOrEmbeddingModelNot("bkai_pho_bert_ft_v1"))
                    .thenThrow(new RuntimeException("could not initialize proxy [vn.edu.uth.smartward.rag.AdminProcedure#31] - no Session"));

            ProcedureDataSeeder seeder = new ProcedureDataSeeder(procRepo, chunkRepo, new ObjectMapper(), aiClient);
            int synced = seeder.synchronizeEmbeddingModelOnStartup();

            assertEquals(0, synced);
            assertEquals("ERROR", seeder.getIndexStatus());
            assertFalse(seeder.isEmbeddingSyncComplete());
            assertNotNull(seeder.getLastSyncError());
            assertTrue(seeder.getLastSyncError().contains("could not initialize proxy"));
            assertTrue(Boolean.TRUE.equals(seeder.getSyncStatusSnapshot().get("hasError")));

            boolean loggedError = appender.list.stream().anyMatch(ev ->
                    ev.getLevel() == ch.qos.logback.classic.Level.ERROR
                            && ev.getFormattedMessage().contains("EMBEDDING_SYNC_FATAL_ERROR"));
            assertTrue(loggedError, "Seeder must emit log.error on sync exception instead of swallowing");
        } finally {
            seederLogger.detachAppender(appender);
        }
    }
}
