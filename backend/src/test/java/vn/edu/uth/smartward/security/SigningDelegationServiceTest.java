package vn.edu.uth.smartward.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SigningDelegationServiceTest {

    @Mock
    private SigningDelegationRepository delegationRepository;

    private SigningDelegationService service;

    @Mock
    private vn.edu.uth.smartward.security.OfficerRepository officerRepository;

    @BeforeEach
    void setUp() {
        service = new SigningDelegationService(delegationRepository, officerRepository);
    }

    private SigningDelegation kienHaiActiveDelegation() {
        return SigningDelegation.builder()
                .id(1L)
                .wardCode("AG_DK_KIENHAI")
                .procedureCode("TTHC-CT-01")
                .delegateTitle("Phó Giám đốc Trung tâm Phục vụ hành chính công")
                .decisionNumber("989/QĐ-UBND")
                .sealType("TTPVHCC_SEAL")
                .validFrom(Instant.parse("2025-07-01T00:00:00Z"))
                .validTo(Instant.parse("2027-12-31T23:59:59Z"))
                .active(true)
                .build();
    }

    @Test
    @DisplayName("Valid Kien Hai Deputy Director delegation passes at valid time")
    void verifyDelegatedAuthority_kienHaiDeputy_succeeds() {
        when(delegationRepository.findByWardCodeIgnoreCaseAndProcedureCodeIgnoreCaseAndActiveTrue("AG_DK_KIENHAI", "TTHC-CT-01"))
                .thenReturn(List.of(kienHaiActiveDelegation()));

        OfficerAuthService.OfficerPrincipal officer = new OfficerAuthService.OfficerPrincipal(
                "CB-AG_DK_KIENHAI",
                "Nguyễn Văn An",
                "AG_DK_KIENHAI",
                "OFFICER",
                "jti-1",
                Instant.now().getEpochSecond() + 3600
        );

        when(officerRepository.findByBadgeIdIgnoreCase("CB-AG_DK_KIENHAI")).thenReturn(java.util.Optional.of(
                vn.edu.uth.smartward.security.Officer.builder().wardCode("AG_DK_KIENHAI").active(true)
                        .jobTitle("Phó Giám đốc Trung tâm Phục vụ hành chính công").build()));
        SigningDelegation result = service.verifyDelegatedSigningAuthority(
                officer, "TTHC-CT-01", Instant.parse("2026-11-28T10:00:00Z"));
        assertThat(result.getDecisionNumber()).isEqualTo("989/QĐ-UBND");
        assertThat(result.getSealType()).isEqualTo("TTPVHCC_SEAL");
    }

    @Test
    @DisplayName("Expired delegation window is rejected with FORBIDDEN")
    void verifyDelegatedAuthority_expiredDecision_throwsForbidden() {
        SigningDelegation expired = kienHaiActiveDelegation();
        expired.setValidTo(Instant.parse("2026-01-01T00:00:00Z"));
        when(delegationRepository.findByWardCodeIgnoreCaseAndProcedureCodeIgnoreCaseAndActiveTrue("AG_DK_KIENHAI", "TTHC-CT-01"))
                .thenReturn(List.of(expired));

        OfficerAuthService.OfficerPrincipal officer = new OfficerAuthService.OfficerPrincipal(
                "CB-AG_DK_KIENHAI",
                "Nguyễn Văn An",
                "AG_DK_KIENHAI",
                "OFFICER",
                "jti-2",
                Instant.now().getEpochSecond() + 3600
        );

        assertThatThrownBy(() -> service.verifyDelegatedSigningAuthority(
                officer, "TTHC-CT-01", Instant.parse("2026-11-28T10:00:00Z")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));
    }

    @Test
    @DisplayName("Different ward or non-delegated title is rejected with FORBIDDEN")
    void verifyDelegatedAuthority_wrongIdentityOrWard_throwsForbidden() {
        when(delegationRepository.findByWardCodeIgnoreCaseAndProcedureCodeIgnoreCaseAndActiveTrue("AG_DK_KIENHAI", "TTHC-CT-01"))
                .thenReturn(List.of(kienHaiActiveDelegation()));

        OfficerAuthService.OfficerPrincipal nonDeputy = new OfficerAuthService.OfficerPrincipal(
                "CB-AG_DK_KIENHAI-STAFF",
                "Trần Thị Bình — Phó Giám đốc Trung tâm Phục vụ hành chính công",
                "AG_DK_KIENHAI",
                "OFFICER",
                "jti-3",
                Instant.now().getEpochSecond() + 3600
        );

        assertThatThrownBy(() -> service.verifyDelegatedSigningAuthority(
                nonDeputy, "TTHC-CT-01", Instant.parse("2026-11-28T10:00:00Z")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));
    }

    @Test
    @DisplayName("PGD-AG_DK_KIENHAI with verified Deputy jobTitle passes TTHC-CT-01 & TTHC-CT-02; wrong procedure, future window, and inactive delegation fail 403")
    void verifyDelegatedAuthority_pgdFixtureAndEdgeConditions() {
        SigningDelegation ct01 = kienHaiActiveDelegation();
        SigningDelegation ct02 = SigningDelegation.builder()
                .id(2L).wardCode("AG_DK_KIENHAI").procedureCode("TTHC-CT-02")
                .delegateTitle("Phó Giám đốc Trung tâm Phục vụ hành chính công")
                .decisionNumber("989/QĐ-UBND").sealType("TTPVHCC_SEAL")
                .validFrom(Instant.parse("2025-07-01T00:00:00Z"))
                .validTo(Instant.parse("2027-12-31T23:59:59Z")).active(true).build();

        when(delegationRepository.findByWardCodeIgnoreCaseAndProcedureCodeIgnoreCaseAndActiveTrue("AG_DK_KIENHAI", "TTHC-CT-01"))
                .thenReturn(List.of(ct01));
        when(delegationRepository.findByWardCodeIgnoreCaseAndProcedureCodeIgnoreCaseAndActiveTrue("AG_DK_KIENHAI", "TTHC-CT-02"))
                .thenReturn(List.of(ct02));
        when(delegationRepository.findByWardCodeIgnoreCaseAndProcedureCodeIgnoreCaseAndActiveTrue("AG_DK_KIENHAI", "TTHC-HT-01"))
                .thenReturn(List.of());

        Officer pgdAccount = Officer.builder()
                .badgeId("PGD-AG_DK_KIENHAI").wardCode("AG_DK_KIENHAI").active(true)
                .deskScope(OfficerDeskAuthorization.DESK_TTPVHCC_DOSSIER)
                .jobTitle("Phó Giám đốc Trung tâm Phục vụ hành chính công").build();
        Officer untitledStaff = Officer.builder()
                .badgeId("CB-AG_DK_KIENHAI").wardCode("AG_DK_KIENHAI").active(true)
                .deskScope(OfficerDeskAuthorization.DESK_ALL).jobTitle(null).build();

        when(officerRepository.findByBadgeIdIgnoreCase("PGD-AG_DK_KIENHAI")).thenReturn(Optional.of(pgdAccount));
        when(officerRepository.findByBadgeIdIgnoreCase("CB-AG_DK_KIENHAI")).thenReturn(Optional.of(untitledStaff));

        OfficerAuthService.OfficerPrincipal pgd = new OfficerAuthService.OfficerPrincipal(
                "PGD-AG_DK_KIENHAI", "Phó Giám đốc TTPVHCC", "AG_DK_KIENHAI", "OFFICER",
                "jti-pgd", Instant.now().getEpochSecond() + 3600, false, OfficerDeskAuthorization.DESK_TTPVHCC_DOSSIER);
        OfficerAuthService.OfficerPrincipal cbNoTitle = new OfficerAuthService.OfficerPrincipal(
                "CB-AG_DK_KIENHAI", "Cán bộ Một Cửa", "AG_DK_KIENHAI", "OFFICER",
                "jti-cb", Instant.now().getEpochSecond() + 3600, false, OfficerDeskAuthorization.DESK_ALL);
        OfficerAuthService.OfficerPrincipal otherWard = new OfficerAuthService.OfficerPrincipal(
                "CC-AG-8942", "Long Xuyên", "AG_P_LONGXUYEN", "OFFICER",
                "jti-lx", Instant.now().getEpochSecond() + 3600, false, OfficerDeskAuthorization.DESK_TTPVHCC_DOSSIER);

        Instant validTime = Instant.parse("2026-12-08T02:00:00Z");

        assertThat(service.verifyDelegatedSigningAuthority(pgd, "TTHC-CT-01", validTime).getDecisionNumber())
                .isEqualTo("989/QĐ-UBND");
        assertThat(service.verifyDelegatedSigningAuthority(pgd, "TTHC-CT-02", validTime).getDecisionNumber())
                .isEqualTo("989/QĐ-UBND");

        // Negative controls: untitled CB-AG_DK_KIENHAI, wrong proc TTHC-HT-01, wrong ward CC-AG-8942, future validFrom, inactive
        assertThatThrownBy(() -> service.verifyDelegatedSigningAuthority(cbNoTitle, "TTHC-CT-01", validTime))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));
        assertThatThrownBy(() -> service.verifyDelegatedSigningAuthority(pgd, "TTHC-HT-01", validTime))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));
        assertThatThrownBy(() -> service.verifyDelegatedSigningAuthority(otherWard, "TTHC-CT-01", validTime))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));
        assertThatThrownBy(() -> service.verifyDelegatedSigningAuthority(pgd, "TTHC-CT-01", Instant.parse("2025-01-01T00:00:00Z")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));

        SigningDelegation inactive = kienHaiActiveDelegation();
        inactive.setActive(false);
        when(delegationRepository.findByWardCodeIgnoreCaseAndProcedureCodeIgnoreCaseAndActiveTrue("AG_DK_KIENHAI", "TTHC-CT-01"))
                .thenReturn(List.of(inactive));
        assertThatThrownBy(() -> service.verifyDelegatedSigningAuthority(pgd, "TTHC-CT-01", validTime))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));
    }
}
