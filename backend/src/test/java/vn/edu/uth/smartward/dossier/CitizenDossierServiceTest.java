package vn.edu.uth.smartward.dossier;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;
import vn.edu.uth.smartward.dossier.dto.*;
import vn.edu.uth.smartward.rag.AdminProcedure;
import vn.edu.uth.smartward.rag.AdminProcedureRepository;
import vn.edu.uth.smartward.security.OfficerAuthService;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CitizenDossierServiceTest {

    @Mock
    private CitizenDossierRepository dossierRepository;

    @Mock
    private AdminProcedureRepository procedureRepository;

    private ObjectMapper objectMapper;
    private CitizenDossierService dossierService;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        dossierService = new CitizenDossierService(dossierRepository, procedureRepository, objectMapper);
    }

    @Test
    @DisplayName("Submit dossier returns NULL slaDeadline when procedure sla_working_days is unverified/null")
    void submitDossier_autoGenerateCode_success() {
        when(dossierRepository.existsByDossierCode(any())).thenReturn(false);
        when(dossierRepository.save(any(CitizenDossier.class))).thenAnswer(invocation -> {
            CitizenDossier arg = invocation.getArgument(0);
            arg.setId(101L);
            arg.setCreatedAt(Instant.now());
            return arg;
        });

        SubmitDossierRequest req = SubmitDossierRequest.builder()
                .procedureCode("TTHC-CT-01")
                .wardCode("WARD-AG-01")
                .citizenCccd("089095012345")
                .formData(Map.of("fullName", "NGUYEN VAN A", "address", "Ben Nghe"))
                .precheckReport(Map.of("overallValid", true))
                .vaultDocIds(List.of("DOC_001"))
                .build();

        DossierSubmissionResponse res = dossierService.submitDossier(req);

        assertThat(res).isNotNull();
        assertThat(res.dossierCode()).startsWith("HS-");
        assertThat(res.procedureCode()).isEqualTo("TTHC-CT-01");
        assertThat(res.wardCode()).isEqualTo("WARD-AG-01");
        assertThat(res.status()).isEqualTo("PENDING");
        assertThat(res.slaDeadline()).isNull();

        verify(dossierRepository, times(1)).save(any(CitizenDossier.class));
    }

    @Test
    @DisplayName("Submit dossier computes slaDeadline ONLY when procedure has verified slaWorkingDays")
    void submitDossier_verifiedProcedureSlaWorkingDays_computesDeadline() {
        when(dossierRepository.existsByDossierCode(any())).thenReturn(false);
        when(procedureRepository.findByProcedureCode("TTHC-HT-01")).thenReturn(Optional.of(
                AdminProcedure.builder().procedureCode("TTHC-HT-01").procedureName("Đăng ký khai sinh").slaWorkingDays(1).build()
        ));
        when(dossierRepository.save(any(CitizenDossier.class))).thenAnswer(inv -> inv.getArgument(0));

        SubmitDossierRequest req = SubmitDossierRequest.builder()
                .procedureCode("TTHC-HT-01")
                .wardCode("WARD-AG-01")
                .citizenCccd("089095012345")
                .formData(Map.of("childName", "NGUYEN CON"))
                .build();

        DossierSubmissionResponse res = dossierService.submitDossier(req);
        assertThat(res.status()).isEqualTo("PENDING");
        assertThat(res.slaDeadline()).isAfter(Instant.now());
    }

    @Test
    @DisplayName("Submit dossier for HT-01 without DB slaWorkingDays returns NULL slaDeadline (no 1-day/3-day hardcoded default)")
    void submitDossier_unverifiedProcedureWithoutSlaWorkingDays_returnsNull() {
        when(dossierRepository.existsByDossierCode(any())).thenReturn(false);
        when(procedureRepository.findByProcedureCode("TTHC-HT-01")).thenReturn(Optional.of(
                AdminProcedure.builder().procedureCode("TTHC-HT-01").procedureName("Đăng ký khai sinh").slaWorkingDays(null).build()
        ));
        when(dossierRepository.save(any(CitizenDossier.class))).thenAnswer(inv -> inv.getArgument(0));

        SubmitDossierRequest req = SubmitDossierRequest.builder()
                .procedureCode("TTHC-HT-01")
                .wardCode("WARD-AG-01")
                .citizenCccd("089095012345")
                .formData(Map.of("childName", "NGUYEN CON"))
                .build();

        DossierSubmissionResponse res = dossierService.submitDossier(req);
        assertThat(res.slaDeadline()).isNull();
    }

    @Test
    @DisplayName("Submit dossier with client custom code and duplicate check")
    void submitDossier_duplicateCustomCode_throwsException() {
        when(dossierRepository.existsByDossierCode("HS-CUSTOM-001")).thenReturn(true);

        SubmitDossierRequest req = SubmitDossierRequest.builder()
                .dossierCode("HS-CUSTOM-001")
                .procedureCode("TTHC-CR-01")
                .wardCode("WARD-AG-01")
                .citizenCccd("089095012345")
                .formData(Map.of("fullName", "Test"))
                .build();

        assertThatThrownBy(() -> dossierService.submitDossier(req))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.INVALID_REQUEST));
    }

    @Test
    @DisplayName("Submit dossier missing CCCD throws INVALID_REQUEST")
    void submitDossier_missingCccd_throwsException() {
        SubmitDossierRequest req = SubmitDossierRequest.builder()
                .procedureCode("TTHC-CR-01")
                .wardCode("WARD-AG-01")
                .citizenCccd("   ")
                .build();

        assertThatThrownBy(() -> dossierService.submitDossier(req))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.INVALID_REQUEST));
    }

    @Test
    @DisplayName("Track dossier with matching last 4 digits of CCCD succeeds")
    void trackDossier_matchingLast4_success() {
        CitizenDossier mockEntity = CitizenDossier.builder()
                .id(1L)
                .dossierCode("HS-20261111-BENNGHE-0001")
                .procedureCode("TTHC-CR-01")
                .wardCode("WARD-AG-01")
                .citizenCccd("089095012345")
                .status("PENDING")
                .slaDeadline(Instant.now().plusSeconds(86400))
                .formData("{\"fullName\": \"Nguyen Van A\"}")
                .precheckReport("{\"overallValid\": true}")
                .vaultDocIds("[\"DOC_1\"]")
                .build();

        when(dossierRepository.findByDossierCodeIgnoreCase("HS-20261111-BENNGHE-0001"))
                .thenReturn(Optional.of(mockEntity));
        when(procedureRepository.findByProcedureCode("TTHC-CR-01"))
                .thenReturn(Optional.of(AdminProcedure.builder().procedureName("Dang ky khai sinh").build()));

        DossierTrackingResponse res = dossierService.trackDossier("HS-20261111-BENNGHE-0001", "2345", null);

        assertThat(res.dossierCode()).isEqualTo("HS-20261111-BENNGHE-0001");
        assertThat(res.procedureName()).isEqualTo("Dang ky khai sinh");
        assertThat(res.citizenCccd()).isEqualTo("********2345");
        assertThat(res.status()).isEqualTo("PENDING");
    }

    @Test
    @DisplayName("Track dossier with matching 12-digit citizenCccd succeeds (derives last 4)")
    void trackDossier_matching12DigitCccd_success() {
        CitizenDossier mockEntity = CitizenDossier.builder()
                .id(1L)
                .dossierCode("HS-20261111-BENNGHE-0001")
                .procedureCode("TTHC-CR-01")
                .wardCode("WARD-AG-01")
                .citizenCccd("089095012345")
                .status("PENDING")
                .slaDeadline(Instant.now().plusSeconds(86400))
                .build();

        when(dossierRepository.findByDossierCodeIgnoreCase("hs-20261111-bennghe-0001"))
                .thenReturn(Optional.of(mockEntity));

        DossierTrackingResponse res = dossierService.trackDossier("hs-20261111-bennghe-0001", null, "089095012345");
        assertThat(res.citizenCccd()).isEqualTo("********2345");
    }

    @Test
    @DisplayName("Track dossier with mismatched last 4 digits throws RESOURCE_NOT_FOUND")
    void trackDossier_mismatchedLast4_throwsNotFound() {
        CitizenDossier mockEntity = CitizenDossier.builder()
                .id(1L)
                .dossierCode("HS-20261111-0001")
                .citizenCccd("089095012345")
                .build();

        when(dossierRepository.findByDossierCodeIgnoreCase("HS-20261111-0001"))
                .thenReturn(Optional.of(mockEntity));

        assertThatThrownBy(() -> dossierService.trackDossier("HS-20261111-0001", "9999", null))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.RESOURCE_NOT_FOUND));
    }

    @Test
    @DisplayName("Track non-existent dossier throws RESOURCE_NOT_FOUND")
    void trackDossier_nonExistent_throwsNotFound() {
        when(dossierRepository.findByDossierCodeIgnoreCase("HS-NON-EXISTENT"))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> dossierService.trackDossier("HS-NON-EXISTENT", "1234", null))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.RESOURCE_NOT_FOUND));
    }

    @Test
    @DisplayName("Officer review dossier to APPROVED with appointment code")
    void reviewDossier_approve_success() {
        CitizenDossier mockEntity = CitizenDossier.builder()
                .id(1L)
                .dossierCode("HS-123")
                .wardCode("WARD-AG-01")
                .status("PENDING")
                .build();

        when(dossierRepository.findByDossierCodeIgnoreCase("HS-123")).thenReturn(Optional.of(mockEntity));
        when(dossierRepository.save(any(CitizenDossier.class))).thenAnswer(inv -> inv.getArgument(0));

        OfficerAuthService.OfficerPrincipal principal = new OfficerAuthService.OfficerPrincipal(
                "CC-AG-8942", "Nguyen Van B", "WARD-AG-01", "OFFICER", "jti-1", Instant.now().getEpochSecond() + 3600);

        OfficerReviewRequest req = OfficerReviewRequest.builder()
                .status("APPROVED")
                .officerFeedback("Hồ sơ hợp lệ")
                .appointmentCode("LH-20261115-001")
                .build();

        CitizenDossier updated = dossierService.reviewDossier("HS-123", req, principal);
        assertThat(updated.getStatus()).isEqualTo("APPROVED");
        assertThat(updated.getOfficerFeedback()).isEqualTo("Hồ sơ hợp lệ");
        assertThat(updated.getAppointmentCode()).isEqualTo("LH-20261115-001");
    }

    @Test
    @DisplayName("Officer review dossier to REJECTED without reason throws VALIDATION_FAILED")
    void reviewDossier_rejectWithoutReason_throwsValidationFailed() {
        CitizenDossier mockEntity = CitizenDossier.builder()
                .id(1L)
                .dossierCode("HS-123")
                .wardCode("WARD-AG-01")
                .status("PENDING")
                .build();

        when(dossierRepository.findByDossierCodeIgnoreCase("HS-123")).thenReturn(Optional.of(mockEntity));

        OfficerReviewRequest req = OfficerReviewRequest.builder()
                .status("REJECTED")
                .officerFeedback("   ")
                .build();

        assertThatThrownBy(() -> dossierService.reviewDossier("HS-123", req, null))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.VALIDATION_FAILED));
    }

    @Test
    @DisplayName("Cross-ward unauthorized officer review attempt is strictly blocked (FORBIDDEN)")
    void reviewDossier_crossWardBlocked_throwsForbidden() {
        CitizenDossier mockEntity = CitizenDossier.builder()
                .id(1L)
                .dossierCode("HS-WARD-02-001")
                .wardCode("WARD-AG-02") // Dossier is in Ward 2
                .status("PENDING")
                .build();

        when(dossierRepository.findByDossierCodeIgnoreCase("HS-WARD-02-001")).thenReturn(Optional.of(mockEntity));

        // Officer belongs to Ward 1
        OfficerAuthService.OfficerPrincipal officerFromWard1 = new OfficerAuthService.OfficerPrincipal(
                "CC-AG-8942", "Tran Thi Huong", "WARD-AG-01", "OFFICER", "jti-2", Instant.now().getEpochSecond() + 3600);

        OfficerReviewRequest req = OfficerReviewRequest.builder()
                .status("APPROVED")
                .officerFeedback("Duyet")
                .build();

        assertThatThrownBy(() -> dossierService.reviewDossier("HS-WARD-02-001", req, officerFromWard1))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));
    }

    @Test
    @DisplayName("calculateWorkingDayDeadline skips Jan 1 New Year holiday and weekends")
    void calculateWorkingDayDeadline_acrossNewYearAndWeekend() {
        // Thursday Dec 31, 2026 at 16:30 UTC
        Instant dec31 = ZonedDateTime.of(2026, 12, 31, 16, 30, 0, 0, ZoneOffset.UTC).toInstant();
        Instant deadline = CitizenDossierService.calculateWorkingDayDeadline(dec31, 3);

        ZonedDateTime zdt = deadline.atZone(ZoneOffset.UTC);
        // Friday Jan 1 (Holiday) -> skipped
        // Saturday Jan 2 & Sunday Jan 3 -> skipped
        // Monday Jan 4 -> Day 1
        // Tuesday Jan 5 -> Day 2
        // Wednesday Jan 6 -> Day 3
        assertThat(zdt.getYear()).isEqualTo(2027);
        assertThat(zdt.getMonthValue()).isEqualTo(1);
        assertThat(zdt.getDayOfMonth()).isEqualTo(6);
        assertThat(zdt.getHour()).isEqualTo(17);
        assertThat(zdt.getMinute()).isEqualTo(0);
    }

    @Test
    @DisplayName("TASK-011 / BUG-013: calculateWorkingDayDeadline skips 2026 Tet Binh Ngo lunar holiday week")
    void calculateWorkingDayDeadline_skipsTet2026() {
        // Friday Feb 13, 2026 10:00 VN time -> 3 working days
        // Skips Feb 14-15 (weekend), Feb 16-20 (Tet Binh Ngo), Feb 21-22 (weekend)
        // Counts Mon Feb 23 (day 1), Tue Feb 24 (day 2), Wed Feb 25 (day 3)
        Instant feb13 = ZonedDateTime.of(2026, 2, 13, 10, 0, 0, 0, CitizenDossierService.VN_ZONE).toInstant();
        Instant deadline = CitizenDossierService.calculateWorkingDayDeadline(feb13, 3, CitizenDossierService.VN_ZONE);

        ZonedDateTime zdt = deadline.atZone(CitizenDossierService.VN_ZONE);
        assertThat(zdt.getYear()).isEqualTo(2026);
        assertThat(zdt.getMonthValue()).isEqualTo(2);
        assertThat(zdt.getDayOfMonth()).isEqualTo(25);
        assertThat(zdt.getHour()).isEqualTo(17);
    }

    @Test
    @DisplayName("TASK-011 / BUG-013: calculateWorkingDayDeadline skips 2026 Hung Kings' Commemoration & compensatory Monday")
    void calculateWorkingDayDeadline_skipsHungKings2026() {
        // Friday Apr 24, 2026 09:00 VN time -> 2 working days
        // Skips Sat 25, Sun 26 (10/3 Lunar), Mon 27 (compensatory day)
        // Counts Tue Apr 28 (day 1), Wed Apr 29 (day 2)
        Instant apr24 = ZonedDateTime.of(2026, 4, 24, 9, 0, 0, 0, CitizenDossierService.VN_ZONE).toInstant();
        Instant deadline = CitizenDossierService.calculateWorkingDayDeadline(apr24, 2, CitizenDossierService.VN_ZONE);

        ZonedDateTime zdt = deadline.atZone(CitizenDossierService.VN_ZONE);
        assertThat(zdt.getYear()).isEqualTo(2026);
        assertThat(zdt.getMonthValue()).isEqualTo(4);
        assertThat(zdt.getDayOfMonth()).isEqualTo(29);
        assertThat(zdt.getHour()).isEqualTo(17);
    }

    @Test
    @DisplayName("TASK-011 / BUG-013: calculateWorkingDayDeadline skips 2027 Tet Dinh Mui & Hung Kings 10/3 Lunar")
    void calculateWorkingDayDeadline_skipsTetAndHungKings2027() {
        // Tet 2027: Thu Feb 4 -> 2 working days skips Feb 5..11 (Tet + compensatory), counts Fri Feb 12 (1), Mon Feb 15 (2)
        Instant feb4 = ZonedDateTime.of(2027, 2, 4, 14, 0, 0, 0, CitizenDossierService.VN_ZONE).toInstant();
        ZonedDateTime tet2027 = CitizenDossierService.calculateWorkingDayDeadline(feb4, 2, CitizenDossierService.VN_ZONE)
                .atZone(CitizenDossierService.VN_ZONE);
        assertThat(tet2027.getYear()).isEqualTo(2027);
        assertThat(tet2027.getMonthValue()).isEqualTo(2);
        assertThat(tet2027.getDayOfMonth()).isEqualTo(15);

        // Hung Kings 2027: Thu Apr 15 -> 1 working day skips Fri Apr 16 (10/3 Lunar) & weekend -> Mon Apr 19
        Instant apr15 = ZonedDateTime.of(2027, 4, 15, 14, 0, 0, 0, CitizenDossierService.VN_ZONE).toInstant();
        ZonedDateTime hung2027 = CitizenDossierService.calculateWorkingDayDeadline(apr15, 1, CitizenDossierService.VN_ZONE)
                .atZone(CitizenDossierService.VN_ZONE);
        assertThat(hung2027.getYear()).isEqualTo(2027);
        assertThat(hung2027.getMonthValue()).isEqualTo(4);
        assertThat(hung2027.getDayOfMonth()).isEqualTo(19);
    }

    @Test
    @DisplayName("MOB-0.5: Officer QR lookup resolves SMARTWARD_PASS payload and masks CCCD")
    void lookupOfficerDossierByQr_fullQrPayload_returnsMaskedDto() {
        CitizenDossier dossier = CitizenDossier.builder()
                .id(10L)
                .dossierCode("HS-20261118-AGPLONGXUYEN-0001")
                .procedureCode("TTHC-CR-01")
                .wardCode("AG_P_LONGXUYEN")
                .citizenCccd("089205000001")
                .status("APPROVED")
                .appointmentCode("LH-20261118-8899")
                .formData("{\"fullName\":\"CÔNG DÂN DEMO\"}")
                .build();

        when(dossierRepository.findByDossierCodeIgnoreCase("HS-20261118-AGPLONGXUYEN-0001"))
                .thenReturn(Optional.of(dossier));

        OfficerAuthService.OfficerPrincipal officer = new OfficerAuthService.OfficerPrincipal(
                "CC-AG-8942", "Trần Quốc Bảo", "AG_P_LONGXUYEN", "OFFICER", "jti-qr-1", Instant.now().getEpochSecond() + 3600);

        OfficerDossierDto dto = dossierService.lookupOfficerDossierByQr(
                "SMARTWARD_PASS|HS-20261118-AGPLONGXUYEN-0001|LH-20261118-8899|AG_P_LONGXUYEN",
                officer
        );

        assertThat(dto.dossierCode()).isEqualTo("HS-20261118-AGPLONGXUYEN-0001");
        assertThat(dto.appointmentCode()).isEqualTo("LH-20261118-8899");
        assertThat(dto.citizenCccd()).isEqualTo("********0001");
    }

    @Test
    @DisplayName("MOB-0.5: Officer QR lookup resolves direct appointmentCode LH-...")
    void lookupOfficerDossierByQr_appointmentCode_returnsDto() {
        CitizenDossier dossier = CitizenDossier.builder()
                .id(11L)
                .dossierCode("HS-20261118-AGPLONGXUYEN-0002")
                .procedureCode("TTHC-HT-01")
                .wardCode("AG_P_LONGXUYEN")
                .citizenCccd("089095011234")
                .status("APPROVED")
                .appointmentCode("LH-20261118-7777")
                .build();

        when(dossierRepository.findByAppointmentCodeIgnoreCase("LH-20261118-7777"))
                .thenReturn(Optional.of(dossier));

        OfficerAuthService.OfficerPrincipal officer = new OfficerAuthService.OfficerPrincipal(
                "CC-AG-8942", "Trần Quốc Bảo", "AG_P_LONGXUYEN", "OFFICER", "jti-qr-2", Instant.now().getEpochSecond() + 3600);

        OfficerDossierDto dto = dossierService.lookupOfficerDossierByQr("LH-20261118-7777", officer);
        assertThat(dto.dossierCode()).isEqualTo("HS-20261118-AGPLONGXUYEN-0002");
        assertThat(dto.citizenCccd()).isEqualTo("********1234");
    }

    @Test
    @DisplayName("MOB-0.5 & SEC-09: Officer QR lookup blocks cross-ward access with 403 FORBIDDEN")
    void lookupOfficerDossierByQr_crossWard_throwsForbidden() {
        CitizenDossier dossier = CitizenDossier.builder()
                .id(12L)
                .dossierCode("HS-20261118-CHAUDOC-0001")
                .wardCode("AG_P_CHAUDOC")
                .citizenCccd("089095019999")
                .appointmentCode("LH-20261118-9999")
                .status("APPROVED")
                .build();

        when(dossierRepository.findByAppointmentCodeIgnoreCase("LH-20261118-9999"))
                .thenReturn(Optional.of(dossier));

        OfficerAuthService.OfficerPrincipal longXuyenOfficer = new OfficerAuthService.OfficerPrincipal(
                "CC-AG-8942", "Trần Quốc Bảo", "AG_P_LONGXUYEN", "OFFICER", "jti-qr-3", Instant.now().getEpochSecond() + 3600);

        assertThatThrownBy(() -> dossierService.lookupOfficerDossierByQr("LH-20261118-9999", longXuyenOfficer))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));
    }

    @Test
    @DisplayName("BUG-02: idempotencyCache never grows unboundedly above 1000 entries")
    void idempotencyCache_isStrictlyBoundedAt1000Entries() {
        when(dossierRepository.existsByDossierCode(any())).thenReturn(false);
        when(dossierRepository.save(any(CitizenDossier.class))).thenAnswer(inv -> {
            CitizenDossier arg = inv.getArgument(0);
            arg.setCreatedAt(Instant.now());
            return arg;
        });

        for (int i = 0; i < 1005; i++) {
            dossierService.submitDossier(SubmitDossierRequest.builder()
                    .procedureCode("TTHC-CT-01")
                    .wardCode("AG_P_LONGXUYEN")
                    .citizenCccd("089095012345")
                    .idempotencyKey("KEY-" + i)
                    .build());
        }

        @SuppressWarnings("unchecked")
        Map<String, ?> cache = (Map<String, ?>) org.springframework.test.util.ReflectionTestUtils.getField(dossierService, "idempotencyCache");
        assertThat(cache).isNotNull();
        assertThat(cache.size()).isLessThanOrEqualTo(1000);
    }

    @Test
    @DisplayName("Daily limit: rejects 6th submission on the same day across wards with RATE_LIMIT_EXCEEDED")
    void submitDossier_exceedsDailyLimitPerCitizenAcrossWards_throwsRateLimit() {
        when(dossierRepository.countByCitizenCccdAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(
                eq("089095012345"), any(Instant.class), any(Instant.class)))
                .thenReturn(5L);

        SubmitDossierRequest req = SubmitDossierRequest.builder()
                .procedureCode("TTHC-CT-01")
                .wardCode("AG_P_BINHAN")
                .citizenCccd("089095012345")
                .formData(Map.of("fullName", "NGUYEN VAN A"))
                .build();

        assertThatThrownBy(() -> dossierService.submitDossier(req))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException be = (BusinessException) ex;
                    assertThat(be.getErrorCode()).isEqualTo(ErrorCode.RATE_LIMIT_EXCEEDED);
                    assertThat(be.getMessage()).contains("5 lượt gửi hồ sơ trong ngày");
                });

        verify(dossierRepository, never()).save(any(CitizenDossier.class));
        verify(dossierRepository, never()).saveAndFlush(any(CitizenDossier.class));
    }

    @Test
    @DisplayName("Daily limit: allows 5th submission when citizen has submitted 4 dossiers today")
    void submitDossier_underDailyLimit_allowsSubmission() {
        when(dossierRepository.countByCitizenCccdAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(
                eq("089095012345"), any(Instant.class), any(Instant.class)))
                .thenReturn(4L);
        when(dossierRepository.existsByDossierCode(any())).thenReturn(false);
        when(dossierRepository.save(any(CitizenDossier.class))).thenAnswer(inv -> {
            CitizenDossier arg = inv.getArgument(0);
            arg.setId(202L);
            arg.setCreatedAt(Instant.now());
            return arg;
        });

        DossierSubmissionResponse res = dossierService.submitDossier(SubmitDossierRequest.builder()
                .procedureCode("TTHC-CT-01")
                .wardCode("AG_P_LONGXUYEN")
                .citizenCccd("089095012345")
                .formData(Map.of("fullName", "NGUYEN VAN A"))
                .build());

        assertThat(res.status()).isEqualTo("PENDING");
        verify(dossierRepository, times(1)).save(any(CitizenDossier.class));
    }

    @Test
    @DisplayName("Daily limit: network retry with existing idempotencyKey still returns persisted dossier even at daily cap")
    void submitDossier_idempotentRetryAtDailyLimit_returnsExistingDossier() {
        CitizenDossier existing = CitizenDossier.builder()
                .id(303L)
                .dossierCode("HS-20261215-AGPLONGXUYEN-0005")
                .procedureCode("TTHC-CT-01")
                .wardCode("AG_P_LONGXUYEN")
                .citizenCccd("089095012345")
                .status("PENDING")
                .idempotencyKey("IDEM-RETRY-5")
                .createdAt(Instant.now())
                .build();
        when(dossierRepository.findByIdempotencyKey("IDEM-RETRY-5")).thenReturn(Optional.of(existing));

        DossierSubmissionResponse res = dossierService.submitDossier(SubmitDossierRequest.builder()
                .procedureCode("TTHC-CT-01")
                .wardCode("AG_P_LONGXUYEN")
                .citizenCccd("089095012345")
                .idempotencyKey("IDEM-RETRY-5")
                .formData(Map.of("fullName", "NGUYEN VAN A"))
                .build());

        assertThat(res.dossierCode()).isEqualTo("HS-20261215-AGPLONGXUYEN-0005");
        verify(dossierRepository, never()).countByCitizenCccdAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(
                any(), any(), any());
    }
}
