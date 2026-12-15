package vn.edu.uth.smartward.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;
import vn.edu.uth.smartward.dossier.CitizenDossier;
import vn.edu.uth.smartward.dossier.CitizenDossierRepository;
import vn.edu.uth.smartward.dossier.CitizenDossierService;
import vn.edu.uth.smartward.dossier.dto.DossierSubmissionResponse;
import vn.edu.uth.smartward.dossier.dto.DossierSupplementRequest;
import vn.edu.uth.smartward.dossier.dto.OfficerReviewRequest;
import vn.edu.uth.smartward.dossier.dto.SubmitDossierRequest;
import vn.edu.uth.smartward.rag.HitlGrayZoneItem;
import vn.edu.uth.smartward.rag.HitlGrayZoneRepository;
import vn.edu.uth.smartward.rag.LegalChunk;
import vn.edu.uth.smartward.rag.LegalChunkRepository;

import java.time.Duration;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Real infrastructure integration smoke test:
 * Boots the FULL Spring Boot context WITHOUT excluding DataSource, JPA, Flyway, or Redis auto-configurations,
 * running Flyway V1..V14 + seed migrations against real PostgreSQL (pgvector:pg16) and Redis (7.2.5-alpine)
 * with Hibernate ddl-auto=validate.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.MOCK,
        properties = {
                "spring.jpa.hibernate.ddl-auto=validate",
                "spring.flyway.enabled=true",
                "spring.flyway.locations=classpath:db/migration,classpath:db/seed",
                "spring.flyway.out-of-order=false",
                "smartward.security.jwt-secret=sw_sec_real_it_8f9b4c2e1a7d6e3f5b0c9a8d7e6f5a4b_2026",
                "smartward.vault.encryption-key=sw_vlt_real_it_3a7e9c1f5b8d2a6e0c4f7b9e1d3a5c7f_2026",
                "smartward.bootstrap.init-admins=false",
                "smartward.ai.sidecar.enabled=false",
                "smartward.ai.gemini.api-key=mock-key-for-local-testing"
        }
)
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
@DisplayName("Real Boot Smoke Test: Full @SpringBootTest + Flyway V1..V14 + ddl-auto=validate + Redis AOF/noeviction")
class RealDatabaseAndRedisBootSmokeTest {

    @org.springframework.boot.test.mock.mockito.MockBean
    private vn.edu.uth.smartward.triage.IncidentPhotoService incidentPhotoService;

    private static final String REDIS_PASS = "smartward_it_redis_secret";

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(
            DockerImageName.parse("pgvector/pgvector:pg16").asCompatibleSubstituteFor("postgres")
    )
            .withDatabaseName("smartward_it_db")
            .withUsername("smartward")
            .withPassword("smartward_it_secret");

    @Container
    static GenericContainer<?> redis = new GenericContainer<>(
            DockerImageName.parse("redis:7.2.5-alpine")
    )
            .withExposedPorts(6379)
            .withCommand(
                    "redis-server",
                    "--requirepass", REDIS_PASS,
                    "--appendonly", "yes",
                    "--maxmemory", "100mb",
                    "--maxmemory-policy", "noeviction"
            );

    @DynamicPropertySource
    static void registerDynamicProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.data.redis.host", redis::getHost);
        registry.add("spring.data.redis.port", () -> redis.getMappedPort(6379));
        registry.add("spring.data.redis.password", () -> REDIS_PASS);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private CitizenDossierService dossierService;

    @Autowired
    private CitizenDossierRepository dossierRepository;

    @Autowired
    private HitlGrayZoneRepository hitlRepository;

    @Autowired
    private LegalChunkRepository legalChunkRepository;

    @Autowired
    private vn.edu.uth.smartward.rag.ProcedureDataSeeder procedureDataSeeder;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private StringRedisTemplate stringRedisTemplate;

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Autowired
    private vn.edu.uth.smartward.triage.TwoStageTriageService triageService;

    @Test
    void birthDraftSupplementAndOfficialReceiptRemainLinked() {
        String ward = "AG_P_LONGXUYEN";
        var officer = new OfficerAuthService.OfficerPrincipal("CC-AG-8942", "Cán bộ thử", ward,
                "OFFICER", "integration-test", java.time.Instant.now().plusSeconds(3600).getEpochSecond(),
                false, OfficerDeskAuthorization.DESK_TTPVHCC_DOSSIER);
        var draft = dossierService.submitDossier(SubmitDossierRequest.builder()
                .procedureCode("TTHC-HT-01").wardCode(ward).citizenCccd("089205000001")
                .formData(Map.of("formType", "TK-KS", "declarerName", "Người khai thử",
                        "fullName", "Trẻ kiểm thử", "motherName", "Mẹ kiểm thử",
                        "dob", "10-05-2026", "childBirthPlace", "Long Xuyên", "birthCertNumber", "GCS-TEST"))
                .build());
        assertThat(draft.qrKind()).isEqualTo("SW_DRAFT");
        String code = draft.dossierCode();
        dossierService.reviewDossier(code, OfficerReviewRequest.builder().status("SUPPLEMENT_REQUIRED")
                .officerFeedback("Bổ sung nơi sinh").requestedItems(List.of("Nơi sinh")).build(), officer);
        var supplemented = dossierService.submitSupplement(code, DossierSupplementRequest.builder()
                .last4Cccd("0001").updatedFields(Map.of("childBirthPlace", "Cơ sở y tế kiểm thử"))
                .citizenNote("Đã bổ sung nơi sinh").build(), "127.0.0.1", null, null);
        assertThat(supplemented.status()).isEqualTo("SUPPLEMENTED");
        dossierService.reviewDossier(code, OfficerReviewRequest.builder().status("OFFICIALLY_ACCEPTED")
                .receivingAgency("TTPVHCC Long Xuyên").officialReceiptNo("BN-IT-078").build(), officer);
        var tracked = dossierService.trackDossier(code, "0001", "127.0.0.1");
        assertThat(tracked.qrKind()).isEqualTo("SW_RECEIPT");
        assertThat(tracked.officialReceiptNo()).isEqualTo("BN-IT-078");
        assertThat(tracked.receiptVerified()).isTrue();
    }

    @Test
    void rachGiaDeskMigrationSeparatesDossiersAndIncidents() throws Exception {
        String ward = "AG_P_RACHGIA";
        String dossierBadge = "CB-AG_P_RACHGIA";
        String incidentBadge = "UB-AG_P_RACHGIA";
        assertThat(jdbc.queryForObject("SELECT desk_scope FROM officers WHERE badge_id = ?", String.class, dossierBadge))
                .isEqualTo("TTPVHCC_DOSSIER");
        assertThat(jdbc.queryForObject("SELECT desk_scope FROM officers WHERE badge_id = ?", String.class, incidentBadge))
                .isEqualTo("UBND_INCIDENT");
        assertThat(jdbc.queryForObject("SELECT password_hash FROM officers WHERE badge_id = ?", String.class, incidentBadge))
                .isEqualTo(OfficerAuthService.REVOKED_SEED_MARKER);

        String dossierToken = loginWithPin(dossierBadge, "SmartWardDev2026!", ward);
        String adminToken = loginWithPin("ADM-AG-0001", "SmartWardDev2026!", "AG_PROVINCE");
        MvcResult issue = mockMvc.perform(post("/api/v1/admin/officers/{badge}/issue-pin", incidentBadge)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        String oneTimePin = objectMapper.readTree(issue.getResponse().getContentAsString()).path("data").path("oneTimePin").asText();
        String newPin = "RachGia-test-9fpdz";
        mockMvc.perform(post("/api/v1/auth/officer/change-pin").contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "badgeId", incidentBadge, "currentPin", oneTimePin, "newPin", newPin, "confirmPin", newPin))))
                .andExpect(status().isOk());
        String incidentToken = loginWithPin(incidentBadge, newPin, ward);

        mockMvc.perform(get("/api/v1/dossiers/officer/list").param("wardCode", ward)
                        .header("Authorization", "Bearer " + dossierToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/issues/officer/clusters").param("wardCode", ward)
                        .header("Authorization", "Bearer " + dossierToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/issues/officer/clusters").param("wardCode", ward)
                        .header("Authorization", "Bearer " + incidentToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/dossiers/officer/list").param("wardCode", ward)
                        .header("Authorization", "Bearer " + incidentToken))
                .andExpect(status().isForbidden());
    }

    private String loginWithPin(String badge, String pin, String ward) throws Exception {
        MvcResult login = mockMvc.perform(post("/api/v1/auth/officer/login").contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("badgeId", badge, "pin", pin, "wardCode", ward))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(login.getResponse().getContentAsString()).path("data").path("token").asText();
    }

    @Test
    @DisplayName("Full context boots against PostgreSQL + Redis, /api/v1/health returns UP, null SLA & HITL persist")
    void fullContextBootAndCorePersistence() throws Exception {
        // 1. Live /api/v1/health returns HTTP 200 & status UP
        mockMvc.perform(get("/api/v1/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("UP"));

        assertThat(jdbc.queryForObject("SELECT portal_code FROM admin_procedures WHERE procedure_code = 'TTHC-BT-01'", String.class))
                .isEqualTo("1.116909");
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM legal_chunks c JOIN admin_procedures p ON p.id = c.procedure_id
                WHERE p.procedure_code = 'TTHC-BT-01' AND c.status = 'ACTIVE' AND c.content LIKE '%Mẫu số 02%'
                """, Integer.class)).isPositive();

        // 2. Unverified procedure SLA persists as NULL into real PostgreSQL citizen_dossiers
        DossierSubmissionResponse submission = dossierService.submitDossier(SubmitDossierRequest.builder()
                .procedureCode("TTHC-CT-01")
                .wardCode("AG_P_LONGXUYEN")
                .citizenCccd("089095001234")
                .formData(Map.of("fullName", "NGUYEN VAN TEST"))
                .build());
        assertThat(submission.slaDeadline()).isNull();

        CitizenDossier persistedDossier = dossierRepository.findByDossierCodeIgnoreCase(submission.dossierCode())
                .orElseThrow();
        assertThat(persistedDossier.getSlaDeadline()).isNull();

        // 3. HITL queue seeded in V14 exists in PostgreSQL and supports persistence across restarts
        assertThat(hitlRepository.findById("HITL-AG-001")).isPresent();
        HitlGrayZoneItem createdHitl = hitlRepository.saveAndFlush(HitlGrayZoneItem.builder()
                .id("HITL-IT-001")
                .query("Câu hỏi kiểm thử tồn tại sau restart?")
                .wardName("Phường Long Xuyên")
                .similarityScore(0.55)
                .candidateChunkCode("TTHC-CT-01")
                .candidateProcedureName("Chứng thực")
                .legalReference("Nghị định thử nghiệm")
                .suggestedAnswer("Đang chờ cán bộ duyệt")
                .status("PENDING")
                .createdAt("2026-11-20 09:00")
                .build());
        assertThat(hitlRepository.findById(createdHitl.getId())).isPresent();

        // 4. Real Redis with --appendonly yes and --maxmemory-policy noeviction accepts and deletes keys
        stringRedisTemplate.opsForValue().set("smartward:it:ott", "DOC_IT_01", Duration.ofMinutes(5));
        assertThat(stringRedisTemplate.opsForValue().get("smartward:it:ott")).isEqualTo("DOC_IT_01");
        stringRedisTemplate.delete("smartward:it:ott");
        assertThat(stringRedisTemplate.opsForValue().get("smartward:it:ott")).isNull();

        // 5. Real PostgreSQL pgvector insert + merge update + Idempotency-Key on /api/v1/issues/report
        String issueBody = objectMapper.writeValueAsString(Map.of(
                "category", "LIGHTING",
                "photoKeys", java.util.List.of("AG_P_LONGXUYEN__20261130_00000000-0000-4000-8000-000000000001.jpg"),
                "description", "Đèn đường Nguyễn Huệ bị tắt gây mất an toàn giao thông ban đêm",
                "latitude", 10.3839654,
                "longitude", 105.4267168,
                "wardCode", "AG_P_LONGXUYEN",
                "locationSource", "GPS"
        ));
        MvcResult rpt1 = mockMvc.perform(post("/api/v1/issues/report")
                        .header("Idempotency-Key", "IT-PGVEC-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(issueBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.newCluster").value(true))
                .andReturn();
        JsonNode rpt1Data = objectMapper.readTree(rpt1.getResponse().getContentAsString()).path("data");
        String firstReportCode = rpt1Data.path("reportCode").asText();
        String clusterCode = rpt1Data.path("clusterCode").asText();
        assertThat(firstReportCode).isNotBlank();
        assertThat(clusterCode).isNotBlank();

        // Replay with same Idempotency-Key returns exact same reportCode
        mockMvc.perform(post("/api/v1/issues/report")
                        .header("Idempotency-Key", "IT-PGVEC-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(issueBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.reportCode").value(firstReportCode));

        // Second distinct report merges into the cluster and executes UPDATE issue_clusters SET center_embedding = CAST(? AS vector)
        mockMvc.perform(post("/api/v1/issues/report")
                        .header("Idempotency-Key", "IT-PGVEC-02")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(issueBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.newCluster").value(false))
                .andExpect(jsonPath("$.data.clusterCode").value(clusterCode))
                .andExpect(jsonPath("$.data.clusterReportCount").value(2));

        // 6. Real PostgreSQL pgvector update on legal_chunks.embedding succeeds without PSQLException
        List<LegalChunk> chunks = legalChunkRepository.findAll();
        LegalChunk targetChunk = chunks.stream()
                .filter(c -> "ACTIVE".equals(c.getStatus()) && "OVERVIEW".equals(c.getChunkType()))
                .filter(c -> c.getEmbedding() != null)
                .findFirst()
                .orElseThrow(() -> new AssertionError("Expected an active overview with a vector"));
        String vec768 = "[" + String.join(",", Collections.nCopies(768, "0.01")) + "]";
        targetChunk.setEmbedding(vec768);
        legalChunkRepository.saveAndFlush(targetChunk);

        // 7. Real PostgreSQL @Version optimistic locking (saveAndFlush verification):
        //    (a) Same officer saving TWICE consecutively using returned version MUST succeed both times
        //    (b) Two officers saving from the SAME version MUST yield exactly one success and one 409 CONFLICT
        long futureExp = (System.currentTimeMillis() / 1000L) + 3600L;
        OfficerAuthService.OfficerPrincipal officerA = new OfficerAuthService.OfficerPrincipal(
                "CC-AG-1001", "Cán bộ A", "AG_P_LONGXUYEN", "OFFICER", "tok-a", futureExp, false,
                OfficerDeskAuthorization.DESK_UBND_INCIDENT);
        OfficerAuthService.OfficerPrincipal officerB = new OfficerAuthService.OfficerPrincipal(
                "CC-AG-1002", "Cán bộ B", "AG_P_LONGXUYEN", "OFFICER", "tok-b", futureExp, false,
                OfficerDeskAuthorization.DESK_UBND_INCIDENT);

        vn.edu.uth.smartward.triage.dto.IssueClusterDto initialDetail = triageService.getOfficerClusterDetail(clusterCode, officerA);
        long v0 = initialDetail.getVersion();

        // Officer A save #1 (CLAIM): saveAndFlush must increment @Version BEFORE DTO is returned
        vn.edu.uth.smartward.triage.dto.IssueClusterDto afterClaim = triageService.handleClusterUpdate(
                clusterCode,
                vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest.builder()
                        .actionType("CLAIM")
                        .expectedVersion(v0)
                        .build(),
                officerA
        );
        assertThat(afterClaim.getVersion()).isGreaterThan(v0);

        // Officer A save #2 consecutively using returned version MUST succeed (no false 409)
        vn.edu.uth.smartward.triage.dto.IssueClusterDto afterAssign = triageService.handleClusterUpdate(
                clusterCode,
                vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest.builder()
                        .actionType("ASSIGN")
                        .expectedVersion(afterClaim.getVersion())
                        .assignedUnit("Tổ Duy tu Hạ tầng Phường Long Xuyên")
                        .assignedToOfficer("Cán bộ Trần Văn B")
                        .assignmentTask("Xuống kiểm tra đèn đường")
                        .build(),
                officerA
        );
        assertThat(afterAssign.getVersion()).isGreaterThan(afterClaim.getVersion());

        // Officer A & Officer B both save from the SAME version (afterAssign.getVersion()):
        long sharedVersion = afterAssign.getVersion();
        vn.edu.uth.smartward.triage.dto.IssueClusterDto winner = triageService.handleClusterUpdate(
                clusterCode,
                vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest.builder()
                        .actionType("PROGRESS_UPDATE")
                        .expectedVersion(sharedVersion)
                        .internalProgressNote("Cán bộ A cập nhật trước.")
                        .build(),
                officerA
        );
        assertThat(winner.getVersion()).isGreaterThan(sharedVersion);

        vn.edu.uth.smartward.common.BusinessException conflict = org.junit.jupiter.api.Assertions.assertThrows(
                vn.edu.uth.smartward.common.BusinessException.class,
                () -> triageService.handleClusterUpdate(
                        clusterCode,
                        vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest.builder()
                                .actionType("PROGRESS_UPDATE")
                                .expectedVersion(sharedVersion)
                                .internalProgressNote("Cán bộ B gửi sau từ phiên bản cũ.")
                                .build(),
                        officerB
                )
        );
        assertThat(conflict.getErrorCode()).isEqualTo(vn.edu.uth.smartward.common.ErrorCode.CONFLICT);
        String result = "Đã sửa đèn và kiểm tra ánh sáng tại hiện trường.";
        triageService.handleClusterUpdate(clusterCode,
                vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest.builder()
                        .actionType("RESOLVE").expectedVersion(winner.getVersion()).resolutionNote(result).build(),
                officerA);
        mockMvc.perform(get("/api/v1/issues/track").param("code", firstReportCode))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("RESOLVED"))
                .andExpect(jsonPath("$.data.resolutionNote").value(result));

        // 8. Verify ProcedureDataSeeder completed cleanly without LazyInitializationException or swallowed errors
        assertThat(procedureDataSeeder.getLastSyncError()).isNull();
        assertThat(procedureDataSeeder.getIndexStatus()).isNotEqualTo("ERROR");
        assertThat(procedureDataSeeder.getFailedChunkCount()).isZero();
        mockMvc.perform(get("/api/v1/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.ragIndex.status").exists())
                .andExpect(jsonPath("$.data.ragIndex.hasError").value(false));

        // 9. Verify LEGAL_BASIS metadata_only storage and end-to-end FTS retrieval for natural Vietnamese legal queries
        List<LegalChunk> activeLegalBasisChunks = legalChunkRepository.findAll().stream()
                .filter(c -> "ACTIVE".equalsIgnoreCase(c.getStatus()) && "LEGAL_BASIS".equalsIgnoreCase(c.getChunkType()))
                .toList();
        assertThat(activeLegalBasisChunks).hasSizeGreaterThanOrEqualTo(35);
        assertThat(activeLegalBasisChunks).allMatch(c -> c.getEmbedding() == null && "metadata_only".equals(c.getEmbeddingModel()));

        String coreKhaiSinh = vn.edu.uth.smartward.rag.RagIntentAndContextResolver.extractCoreKeywordsForLegalBasisFts(
                "Căn cứ pháp lý của thủ tục đăng ký khai sinh là văn bản nào?");
        assertThat(coreKhaiSinh).isNotBlank();
        List<vn.edu.uth.smartward.rag.LegalChunkMatch> ksLbHits =
                legalChunkRepository.findTopKLegalBasisByFullTextWithAcl(coreKhaiSinh, false, null, 5);
        assertThat(ksLbHits).anyMatch(m -> "LEGAL_BASIS".equals(m.getChunkType()) && "TTHC-HT-01".equals(m.getProcedureCode()));

        String coreKetHon = vn.edu.uth.smartward.rag.RagIntentAndContextResolver.extractCoreKeywordsForLegalBasisFts(
                "Căn cứ pháp lý của thủ tục đăng ký kết hôn là văn bản nào?");
        assertThat(coreKetHon).isNotBlank();
        List<vn.edu.uth.smartward.rag.LegalChunkMatch> khLbHits =
                legalChunkRepository.findTopKLegalBasisByFullTextWithAcl(coreKetHon, false, null, 5);
        assertThat(khLbHits).anyMatch(m -> "LEGAL_BASIS".equals(m.getChunkType()) && "TTHC-HT-02".equals(m.getProcedureCode()));

        // 10. Verify TTHC-CR-03 structural fix (V42) survived Flyway + ProcedureDataSeeder boot
        Map<String, Object> cr03Proc = jdbc.queryForMap(
                "SELECT processing_time, fee FROM admin_procedures WHERE procedure_code = 'TTHC-CR-03'");
        String cr03ProcessingTime = String.valueOf(cr03Proc.get("processing_time"));
        String cr03Fee = String.valueOf(cr03Proc.get("fee"));
        assertThat(cr03ProcessingTime).contains("03 ngày làm việc");
        assertThat(cr03ProcessingTime).doesNotContain("15.000");
        assertThat(cr03ProcessingTime).doesNotContain("7.000");
        assertThat(cr03Fee).isNotBlank();

        List<String> cr03OverviewContents = jdbc.queryForList(
                """
                SELECT lc.content
                FROM legal_chunks lc
                JOIN admin_procedures ap ON ap.id = lc.procedure_id
                WHERE ap.procedure_code = 'TTHC-CR-03'
                  AND UPPER(TRIM(lc.chunk_type)) = 'OVERVIEW'
                  AND lc.status = 'ACTIVE'
                """,
                String.class
        );
        assertThat(cr03OverviewContents).isNotEmpty();
        assertThat(cr03OverviewContents).allSatisfy(content -> {
            assertThat(content).contains("03 ngày làm việc");
            int start = content.indexOf("Thời hạn giải quyết:");
            int end = content.indexOf("Mức phí/lệ phí:");
            assertThat(start).isGreaterThanOrEqualTo(0);
            assertThat(end).isGreaterThan(start);
            String durationSegment = content.substring(start, end);
            assertThat(durationSegment).contains("03 ngày làm việc");
            assertThat(durationSegment).doesNotContain("15.000");
        });

        List<String> cr03VersionDurations = jdbc.queryForList(
                """
                SELECT pv.content->>'thoi_han_le_phi'
                FROM procedure_versions pv
                JOIN admin_procedures ap ON ap.id = pv.procedure_id
                WHERE ap.procedure_code = 'TTHC-CR-03'
                """,
                String.class
        );
        assertThat(cr03VersionDurations).isNotEmpty();
        assertThat(cr03VersionDurations).allSatisfy(val -> {
            assertThat(val).contains("03 ngày làm việc");
            assertThat(val).doesNotContain("15.000");
        });
    }
}
