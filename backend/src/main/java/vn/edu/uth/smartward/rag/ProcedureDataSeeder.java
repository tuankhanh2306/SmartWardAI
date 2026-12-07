package vn.edu.uth.smartward.rag;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;

import java.io.InputStream;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@Slf4j
@Component
public class ProcedureDataSeeder implements CommandLineRunner {

    private final AdminProcedureRepository procedureRepository;
    private final LegalChunkRepository chunkRepository;
    private final ObjectMapper objectMapper;
    private final vn.edu.uth.smartward.ai.AiModelClient aiModelClient;

    public static final List<String> SKIPPED_DEPRECATED_CODES = List.of("TTHC-BT-06", "TTHC-CR-05", "TTHC-CT-03");
    public static final Set<String> REFERENCE_ONLY_PLACEHOLDER_CODES = Set.of(
            "TTHC-BT-05", "TTHC-DC-01", "TTHC-DC-02", "TTHC-XD-01", "TTHC-XD-02"
    );

    @Value("${smartward.rag.seeder.delay-ms:250}")
    private long syncDelayMs = 0L;

    @Value("${smartward.rag.seeder.max-retries:3}")
    private int maxRetries = 3;

    @Value("${smartward.rag.seeder.retry-backoff-ms:1000}")
    private long retryBaseBackoffMs = 5L;

    @Value("${smartward.rag.seeder.async:true}")
    private boolean asyncEnabled = false;

    private final AtomicBoolean syncRunning = new AtomicBoolean(false);
    private volatile String activeQueryEmbeddingModel;
    private volatile boolean embeddingSyncComplete = false;
    private volatile String indexStatus = "PENDING";
    private volatile String lastSyncError;
    private volatile int failedChunkCount = 0;
    private volatile int lastSyncedCount = 0;
    private volatile int lastPendingCount = 0;
    private volatile ExecutorService backgroundExecutor;

    @Autowired
    public ProcedureDataSeeder(AdminProcedureRepository procedureRepository,
                               LegalChunkRepository chunkRepository,
                               ObjectMapper objectMapper,
                               vn.edu.uth.smartward.ai.AiModelClient aiModelClient) {
        this.procedureRepository = procedureRepository;
        this.chunkRepository = chunkRepository;
        this.objectMapper = objectMapper;
        this.aiModelClient = aiModelClient;
    }

    public String getActiveQueryEmbeddingModel() {
        return activeQueryEmbeddingModel;
    }

    public boolean isEmbeddingSyncComplete() {
        return embeddingSyncComplete;
    }

    public String getIndexStatus() {
        return indexStatus;
    }

    public String getLastSyncError() {
        return lastSyncError;
    }

    public int getFailedChunkCount() {
        return failedChunkCount;
    }

    public java.util.Map<String, Object> getSyncStatusSnapshot() {
        java.util.Map<String, Object> map = new java.util.LinkedHashMap<>();
        map.put("status", indexStatus);
        map.put("activeModel", activeQueryEmbeddingModel != null ? activeQueryEmbeddingModel : resolveTargetModelId());
        map.put("syncComplete", embeddingSyncComplete);
        map.put("syncedChunks", lastSyncedCount);
        map.put("pendingChunks", lastPendingCount);
        map.put("failedChunks", failedChunkCount);
        map.put("hasError", lastSyncError != null && !lastSyncError.isBlank());
        return map;
    }

    /**
     * Checks whether vector retrieval using clientModelId is safe.
     * Returns true only when activeQueryEmbeddingModel is unassigned (unit/mocked context without sync tracking)
     * or already switched atomically to clientModelId after 100% chunk completion.
     */
    public boolean isQueryModelAlignedWithClient(String clientModelId) {
        if (clientModelId == null || clientModelId.isBlank()) {
            return true;
        }
        String current = activeQueryEmbeddingModel;
        if (current == null || current.isBlank()) {
            return embeddingSyncComplete;
        }
        return current.equals(clientModelId);
    }

    @PreDestroy
    public void shutdownBackgroundSync() {
        ExecutorService exec = backgroundExecutor;
        if (exec != null) {
            exec.shutdownNow();
        }
    }

    @Override
    public void run(String... args) {
        log.info("Starting non-destructive initial seeding check for administrative procedures...");

        // Clean up any deprecated procedures previously seeded in database so catalog strictly has 40 TTHC
        for (String deprecatedCode : SKIPPED_DEPRECATED_CODES) {
            try {
                procedureRepository.findByProcedureCode(deprecatedCode).ifPresent(proc -> {
                    chunkRepository.deleteAll(chunkRepository.findByProcedureId(proc.getId()));
                    procedureRepository.delete(proc);
                    log.info("Removed deprecated procedure {} from database.", deprecatedCode);
                });
            } catch (Exception ex) {
                log.warn("Could not delete deprecated procedure {}, marking INACTIVE: {}", deprecatedCode, ex.getMessage());
                procedureRepository.findByProcedureCode(deprecatedCode).ifPresent(proc -> {
                    proc.setStatus("INACTIVE");
                    procedureRepository.save(proc);
                });
            }
        }

        PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();

        try {
            Resource[] resources = resolver.getResources("classpath:db/seed/procedures/*.json");
            log.info("Found {} procedure seed files to check (insert-only, never overwrite DB).", resources.length);

            int seededCount = 0;
            for (Resource res : resources) {
                try (InputStream is = res.getInputStream()) {
                    JsonNode root = objectMapper.readTree(is);

                    String procCode = root.path("procedureCode").asText();
                    if (procCode == null || procCode.isBlank()) {
                        continue;
                    }
                    if (SKIPPED_DEPRECATED_CODES.contains(procCode.trim().toUpperCase())) {
                        log.debug("Skipping deprecated seed file for procedureCode={}", procCode);
                        continue;
                    }

                    if (procedureRepository.existsByProcedureCode(procCode)
                            || procedureRepository.findByProcedureCode(procCode).isPresent()) {
                        log.debug("Procedure {} already exists in database; preserving governance state and chunks.", procCode);
                        continue;
                    }

                    AdminProcedure proc = AdminProcedure.builder()
                            .procedureCode(procCode)
                            .portalCode(root.path("officialPortalCode").asText(null))
                            .procedureName(root.path("procedureName").asText(procCode))
                            .category(root.path("category").asText("Hành chính công"))
                            .agency(root.path("agency").asText("Ủy ban nhân dân cấp xã / phường"))
                            .processingTime(root.path("processingTime").asText("Theo quy định"))
                            .fee(root.path("fee").asText("Theo quy định"))
                            .sourceUrl(root.path("sourceUrl").asText(null))
                            .status("ACTIVE")
                            .build();

                    AdminProcedure savedProc = procedureRepository.save(proc);

                    JsonNode chunksNode = root.path("chunks");
                    if (chunksNode.isArray()) {
                        for (JsonNode cNode : chunksNode) {
                            String chunkCode = cNode.path("chunkId").asText();
                            if (chunkCode == null || chunkCode.isBlank()) {
                                continue;
                            }

                            try {
                                if (chunkRepository.findByChunkCode(chunkCode).isPresent()) {
                                    continue;
                                }

                                String chunkType = cNode.path("chunkType").asText("OVERVIEW");
                                String title = cNode.path("title").asText();
                                String content = cNode.path("content").asText();
                                String legalRef = cNode.path("legalReference").asText();

                                LegalChunk chunk = LegalChunk.builder()
                                        .procedure(savedProc)
                                        .chunkCode(chunkCode)
                                        .chunkType(chunkType)
                                        .title(title)
                                        .content(content)
                                        .legalReference(legalRef)
                                        .status("ACTIVE")
                                        .effectiveDate(LocalDate.now())
                                        .build();

                                if (cNode.has("headerPath")) {
                                    chunk.setHeaderPath(cNode.path("headerPath").asText());
                                }
                                if (cNode.has("contentHash")) {
                                    chunk.setContentHash(cNode.path("contentHash").asText());
                                }
                                if (cNode.has("sourceUrl")) {
                                    chunk.setSourceUrl(cNode.path("sourceUrl").asText());
                                }
                                if (cNode.has("pipelineVersion")) {
                                    chunk.setPipelineVersion(cNode.path("pipelineVersion").asText());
                                }

                                String activeModelId = resolveTargetModelId();
                                boolean skipVectorForChunk = isVectorIndexingExcluded(procCode, chunkType);

                                if (skipVectorForChunk) {
                                    // LEGAL_BASIS stored as metadata only & reference-only placeholders stay out of vector index
                                    chunk.setEmbedding(null);
                                    chunk.setEmbeddingModel("metadata_only");
                                } else if (cNode.has("embedding") && !cNode.path("embedding").asText().isBlank()) {
                                    chunk.setEmbedding(cNode.path("embedding").asText());
                                    chunk.setEmbeddingModel("bkai_pho_bert_ft_v1");
                                } else {
                                    try {
                                        chunk.setEmbedding(aiModelClient.toPgVectorString(aiModelClient.generateEmbedding(title + " " + content)));
                                        chunk.setEmbeddingModel(activeModelId);
                                    } catch (Exception embedEx) {
                                        log.warn("Embedding generation skipped for chunk {}: {}. Deferred to background sync.", chunkCode, embedEx.getMessage());
                                        chunk.setEmbedding(null);
                                        chunk.setEmbeddingModel("pending_sync");
                                    }
                                }

                                chunkRepository.save(chunk);
                            } catch (Exception chunkEx) {
                                failedChunkCount++;
                                indexStatus = "DEGRADED";
                                lastSyncError = String.format("Seed chunk %s (%s) failed: %s", chunkCode, procCode, chunkEx.getMessage());
                                log.error("SEED_CHUNK_ERROR chunkCode={} procedureCode={}: {}", chunkCode, procCode, chunkEx.getMessage(), chunkEx);
                            }
                        }
                    }

                    seededCount++;
                } catch (Exception e) {
                    failedChunkCount++;
                    indexStatus = "ERROR";
                    lastSyncError = String.format("Seed procedure %s failed: %s", res.getFilename(), e.getMessage());
                    log.error("SEED_PROCEDURE_ERROR file={}: {}", res.getFilename(), e.getMessage(), e);
                }
            }

            seedFaqAliasesFromTemplate(resolver);
            log.info("Non-destructive procedure seeding completed: {} new procedures inserted.", seededCount);
            startBackgroundEmbeddingSync();

        } catch (Exception e) {
            this.indexStatus = "ERROR";
            this.embeddingSyncComplete = false;
            this.lastSyncError = "ProcedureDataSeeder startup error: " + e.getMessage();
            log.error("SEED_STARTUP_FATAL_ERROR: Failed during procedure seeding or sync kickoff: {}", e.getMessage(), e);
        }
    }

    /**
     * Initializes the active query embedding model from the dominant model currently stored in DB
     * and dispatches chunk embedding backfill on a daemon thread so startup never blocks or switches early.
     */
    public void startBackgroundEmbeddingSync() {
        initializeDominantQueryModelFromDb();
        String targetModelId = resolveTargetModelId();
        List<LegalChunk> pending = filterActivePendingChunks(chunkRepository.findByEmbeddingIsNullOrEmbeddingModelNot(targetModelId));
        if (pending.isEmpty()) {
            this.activeQueryEmbeddingModel = targetModelId;
            this.embeddingSyncComplete = true;
            if (!"ERROR".equals(this.indexStatus) && failedChunkCount == 0) {
                this.indexStatus = "READY";
                this.lastSyncError = null;
            }
            return;
        }
        this.embeddingSyncComplete = false;
        this.indexStatus = "IN_PROGRESS";
        this.lastPendingCount = pending.size();
        if (!asyncEnabled) {
            synchronizeEmbeddingModelOnStartup();
            return;
        }
        if (backgroundExecutor == null) {
            backgroundExecutor = Executors.newSingleThreadExecutor(r -> {
                Thread t = new Thread(r, "rag-embedding-sync");
                t.setDaemon(true);
                return t;
            });
        }
        backgroundExecutor.submit(this::synchronizeEmbeddingModelOnStartup);
    }

    /**
     * Synchronizes active legal chunks missing vectors or embedded under another model,
     * with rate-limiting, exponential backoff retries on 429/transient errors, safe batch interruption
     * for resumable continuation, and atomic switch of activeQueryEmbeddingModel only at 100% completion.
     */
    public int synchronizeEmbeddingModelOnStartup() {
        if (!syncRunning.compareAndSet(false, true)) {
            log.info("Background embedding synchronization is already running; skipping duplicate trigger.");
            return 0;
        }
        try {
            initializeDominantQueryModelFromDb();
            String targetModelId = resolveTargetModelId();
            List<LegalChunk> rawMismatched = chunkRepository.findByEmbeddingIsNullOrEmbeddingModelNot(targetModelId);
            List<LegalChunk> pendingActive = filterActivePendingChunks(rawMismatched);
            this.lastPendingCount = pendingActive.size();
            if (pendingActive.isEmpty()) {
                this.activeQueryEmbeddingModel = targetModelId;
                this.embeddingSyncComplete = true;
                if (!"ERROR".equals(this.indexStatus) && !"DEGRADED".equals(this.indexStatus) && this.failedChunkCount == 0) {
                    this.indexStatus = "READY";
                    this.lastSyncError = null;
                }
                return 0;
            }

            this.embeddingSyncComplete = false;
            this.indexStatus = "IN_PROGRESS";
            this.failedChunkCount = 0;
            log.info("TASK-034: Synchronizing vector embeddings for {} active chunks to target model '{}' (current query model='{}')...",
                    pendingActive.size(), targetModelId, activeQueryEmbeddingModel);

            int synced = 0;
            int attempted = 0;
            boolean abortedEarly = false;

            for (LegalChunk c : pendingActive) {
                if (Thread.currentThread().isInterrupted()) {
                    abortedEarly = true;
                    break;
                }
                if (attempted > 0 && syncDelayMs > 0) {
                    if (!sleepQuietly(syncDelayMs)) {
                        abortedEarly = true;
                        break;
                    }
                }
                attempted++;
                try {
                    float[] emb = embedChunkWithRetry(c);
                    String actualModelId = aiModelClient.getEmbeddingModelId();
                    if (!"deterministic-mock-v1".equals(targetModelId) && "deterministic-mock-v1".equals(actualModelId)) {
                        throw new IllegalStateException("Sidecar fell back to deterministic-mock-v1 while syncing " + targetModelId);
                    }
                    if (emb == null || emb.length == 0) {
                        log.warn("Received empty embedding vector for chunk {}; keeping active query model unchanged.", c.getChunkCode());
                        abortedEarly = true;
                        break;
                    }
                    c.setEmbedding(aiModelClient.toPgVectorString(emb));
                    c.setEmbeddingModel(targetModelId);
                    chunkRepository.save(c);
                    synced++;
                } catch (Exception exhaustedEx) {
                    int remaining = pendingActive.size() - synced;
                    this.failedChunkCount = Math.max(1, remaining);
                    this.indexStatus = "DEGRADED";
                    String procCode = safeProcedureCode(c);
                    this.lastSyncError = String.format("Chunk %s (procedure=%s) failed: %s",
                            c.getChunkCode(), procCode, exhaustedEx.getMessage());
                    log.error("EMBEDDING_SYNC_CHUNK_ERROR chunkCode={} procedureCode={} ({}). Synced {}/{} chunks; {} remaining. Keeping query model '{}'.",
                            c.getChunkCode(), procCode, exhaustedEx.getMessage(), synced, pendingActive.size(),
                            remaining, activeQueryEmbeddingModel, exhaustedEx);
                    abortedEarly = true;
                    break;
                }
            }

            this.lastSyncedCount = synced;
            if (!abortedEarly && synced == pendingActive.size()) {
                this.activeQueryEmbeddingModel = targetModelId;
                this.embeddingSyncComplete = true;
                this.indexStatus = "READY";
                this.failedChunkCount = 0;
                this.lastSyncError = null;
                log.info("TASK-034: Synchronized {}/{} active chunk embeddings; atomically switched query model to '{}'.",
                        synced, pendingActive.size(), targetModelId);
            } else {
                this.embeddingSyncComplete = false;
                if (!"ERROR".equals(this.indexStatus)) {
                    this.indexStatus = "DEGRADED";
                }
            }
            return synced;
        } catch (Exception e) {
            this.indexStatus = "ERROR";
            this.embeddingSyncComplete = false;
            this.lastSyncError = "Embedding sync fatal error: " + e.getMessage();
            log.error("EMBEDDING_SYNC_FATAL_ERROR: Could not synchronize embeddings on startup: {}", e.getMessage(), e);
            return 0;
        } finally {
            syncRunning.set(false);
        }
    }

    private float[] embedChunkWithRetry(LegalChunk chunk) {
        int attemptsAllowed = Math.max(1, maxRetries + 1);
        RuntimeException lastError = null;
        String inputText = (chunk.getTitle() != null ? chunk.getTitle() : "") + " " + (chunk.getContent() != null ? chunk.getContent() : "");

        for (int attempt = 1; attempt <= attemptsAllowed; attempt++) {
            try {
                return aiModelClient.generateEmbedding(inputText);
            } catch (RuntimeException ex) {
                lastError = ex;
                if (!isRetryableEmbeddingError(ex) || attempt == attemptsAllowed) {
                    throw ex;
                }
                long backoffMs = retryBaseBackoffMs > 0 ? retryBaseBackoffMs * (1L << Math.min(attempt - 1, 5)) : 0L;
                log.warn("Retryable embedding error on chunk {} (attempt {}/{}): {}. Waiting {}ms before retry.",
                        chunk.getChunkCode(), attempt, attemptsAllowed, ex.getMessage(), backoffMs);
                if (backoffMs > 0 && !sleepQuietly(backoffMs)) {
                    throw ex;
                }
            }
        }
        throw lastError != null ? lastError : new IllegalStateException("Embedding failed without exception");
    }

    private static boolean isRetryableEmbeddingError(Throwable ex) {
        if (ex instanceof BusinessException be && be.getErrorCode() == ErrorCode.AI_SERVICE_UNAVAILABLE) {
            return true;
        }
        String msg = ex.getMessage() != null ? ex.getMessage().toLowerCase() : "";
        return msg.contains("429")
                || msg.contains("too_many_requests")
                || msg.contains("too many requests")
                || msg.contains("resource_exhausted")
                || msg.contains("rate limit")
                || msg.contains("timed out")
                || msg.contains("timeout");
    }

    private void initializeDominantQueryModelFromDb() {
        if (this.activeQueryEmbeddingModel != null) {
            return;
        }
        try {
            Optional<String> dominant = chunkRepository.findDominantActiveEmbeddingModel();
            if (dominant != null && dominant.isPresent() && !dominant.get().isBlank()) {
                this.activeQueryEmbeddingModel = dominant.get().trim();
            }
        } catch (Exception ex) {
            log.debug("Could not inspect dominant active embedding model from DB: {}", ex.getMessage());
        }
    }

    private String resolveTargetModelId() {
        return (aiModelClient != null && aiModelClient.getEmbeddingModelId() != null && !aiModelClient.getEmbeddingModelId().isBlank())
                ? aiModelClient.getEmbeddingModelId()
                : "bkai_pho_bert_ft_v1";
    }

    static boolean isVectorIndexingExcluded(String procedureCode, String chunkType) {
        if (chunkType != null && "LEGAL_BASIS".equalsIgnoreCase(chunkType.trim())) {
            return true;
        }
        return procedureCode != null
                && REFERENCE_ONLY_PLACEHOLDER_CODES.contains(procedureCode.trim().toUpperCase());
    }

    private void seedFaqAliasesFromTemplate(PathMatchingResourcePatternResolver resolver) {
        try {
            Resource templateRes = resolver.getResource("classpath:db/seed/faq_aliases_template.json");
            if (!templateRes.exists()) {
                return;
            }
            try (InputStream is = templateRes.getInputStream()) {
                JsonNode root = objectMapper.readTree(is);
                JsonNode procedures = root.path("procedures");
                if (!procedures.isArray()) {
                    return;
                }
                int inserted = 0;
                for (JsonNode entry : procedures) {
                    String procCode = entry.path("procedureCode").asText("");
                    if (procCode.isBlank() || REFERENCE_ONLY_PLACEHOLDER_CODES.contains(procCode.trim().toUpperCase())) {
                        continue;
                    }
                    JsonNode aliases = entry.path("aliases");
                    JsonNode sampleQuestions = entry.path("sampleQuestions");
                    if ((!aliases.isArray() || aliases.isEmpty())
                            && (!sampleQuestions.isArray() || sampleQuestions.isEmpty())) {
                        continue;
                    }
                    String chunkCode = procCode.trim().toUpperCase() + "_FAQ_ALIASES";
                    if (chunkRepository.findByChunkCode(chunkCode).isPresent()) {
                        continue;
                    }
                    Optional<AdminProcedure> procOpt = procedureRepository.findByProcedureCode(procCode.trim());
                    if (procOpt.isEmpty()) {
                        continue;
                    }
                    AdminProcedure proc = procOpt.get();
                    StringBuilder content = new StringBuilder();
                    content.append("Tên thủ tục: ").append(proc.getProcedureName()).append(". ");
                    if (aliases.isArray() && !aliases.isEmpty()) {
                        content.append("Tên gọi thường dùng: ");
                        for (int i = 0; i < aliases.size(); i++) {
                            if (i > 0) content.append(", ");
                            content.append(aliases.get(i).asText());
                        }
                        content.append(". ");
                    }
                    if (sampleQuestions.isArray() && !sampleQuestions.isEmpty()) {
                        content.append("Câu hỏi thường gặp: ");
                        for (int i = 0; i < sampleQuestions.size(); i++) {
                            if (i > 0) content.append(" | ");
                            content.append(sampleQuestions.get(i).asText());
                        }
                    }

                    LegalChunk faqChunk = LegalChunk.builder()
                            .procedure(proc)
                            .chunkCode(chunkCode)
                            .chunkType("FAQ_ALIASES")
                            .title(proc.getProcedureName() + " - Từ khóa & câu hỏi thường gặp")
                            .content(content.toString().trim())
                            .legalReference("Từ điển FAQ_ALIASES SmartWard")
                            .status("ACTIVE")
                            .effectiveDate(LocalDate.now())
                            .build();
                    chunkRepository.save(faqChunk);
                    inserted++;
                }
                if (inserted > 0) {
                    log.info("Inserted {} FAQ_ALIASES chunks from faq_aliases_template.json.", inserted);
                }
            }
        } catch (Exception ex) {
            this.indexStatus = "ERROR";
            this.lastSyncError = "FAQ_ALIASES seeding error: " + ex.getMessage();
            log.error("SEED_FAQ_ALIASES_ERROR: Failed reading or seeding faq_aliases_template.json: {}", ex.getMessage(), ex);
        }
    }

    private static String safeProcedureCode(LegalChunk c) {
        if (c == null) return "UNKNOWN";
        try {
            if (c.getProcedure() != null && c.getProcedure().getProcedureCode() != null) {
                return c.getProcedure().getProcedureCode();
            }
        } catch (Exception ignored) {
            // Fallback to chunkCode prefix if lazy proxy cannot initialize
        }
        return c.getChunkCode() != null && c.getChunkCode().contains("_")
                ? c.getChunkCode().substring(0, c.getChunkCode().indexOf('_'))
                : "UNKNOWN";
    }

    private static List<LegalChunk> filterActivePendingChunks(List<LegalChunk> raw) {
        if (raw == null || raw.isEmpty()) {
            return Collections.emptyList();
        }
        List<LegalChunk> active = new ArrayList<>();
        for (LegalChunk c : raw) {
            if (c == null || "INACTIVE".equalsIgnoreCase(c.getStatus())) {
                continue;
            }
            String procCode = c.getProcedure() != null ? c.getProcedure().getProcedureCode() : null;
            if (isVectorIndexingExcluded(procCode, c.getChunkType())) {
                continue;
            }
            active.add(c);
        }
        return active;
    }

    private static boolean sleepQuietly(long millis) {
        if (millis <= 0) {
            return true;
        }
        try {
            Thread.sleep(millis);
            return true;
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            return false;
        }
    }
}
