package vn.edu.uth.smartward.rag;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.uth.smartward.rag.dto.ChatAnswerOrigin;
import vn.edu.uth.smartward.rag.dto.ChatDecision;
import vn.edu.uth.smartward.rag.dto.RagAskResponse;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RagHitlApprovedFallbackTest {

    @Mock
    private HitlGrayZoneRepository hitlRepository;

    private final RagHitlQueueManager manager = new RagHitlQueueManager();

    @Test
    @DisplayName("Returns APPROVED HITL answer from PostgreSQL without Redis cache and emits valid citation")
    void findApprovedHitlResponse_returnsApprovedItemWithCitation() {
        HitlGrayZoneItem approved = HitlGrayZoneItem.builder()
                .id("HITL-AG-B9F73409")
                .query("Bà nội 78 tuổi không lương hưu ở An Giang")
                .wardName("Phường Rạch Giá")
                .similarityScore(0.41)
                .candidateChunkCode("TTHC-BT-01-CHUNK-01")
                .candidateProcedureName("Trợ cấp hưu trí xã hội")
                .legalReference("Luật BHXH 2024")
                .suggestedAnswer("Trường hợp người từ đủ 75 tuổi trở lên, không hưởng lương hưu là đủ điều kiện.")
                .status("APPROVED")
                .createdAt("2026-12-14 14:35")
                .resolvedBy("Cán bộ TTPVHCC")
                .build();

        when(hitlRepository.findFirstByQueryIgnoreCaseAndStatusOrderByCreatedAtTsDesc(
                "Bà nội 78 tuổi không lương hưu ở An Giang", "APPROVED"))
                .thenReturn(Optional.of(approved));

        Optional<RagAskResponse> resultOpt = manager.findApprovedHitlResponse(
                hitlRepository, "Bà nội 78 tuổi không lương hưu ở An Giang", 0.78, System.currentTimeMillis() - 10);

        assertThat(resultOpt).isPresent();
        RagAskResponse resp = resultOpt.get();
        assertThat(resp.isAbstained()).isFalse();
        assertThat(resp.isHitlQueued()).isFalse();
        assertThat(resp.isNeedsClarification()).isFalse();
        assertThat(resp.getAnswer()).contains("đủ 75 tuổi trở lên");
        assertThat(resp.getCitations()).hasSize(1);
        assertThat(resp.getCitations().get(0).getChunkCode()).isEqualTo("TTHC-BT-01-CHUNK-01");
        assertThat(resp.getDisplay()).isNotNull();
        assertThat(resp.getDisplay().getRawDecision()).isEqualTo(ChatDecision.ANSWER);
        assertThat(resp.getDisplay().getAnswerOrigin()).isEqualTo(ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);
    }

    @Test
    @DisplayName("Returns empty when no APPROVED HITL record exists or repository is null")
    void findApprovedHitlResponse_missingOrNullRepository_returnsEmpty() {
        when(hitlRepository.findFirstByQueryIgnoreCaseAndStatusOrderByCreatedAtTsDesc("Câu mới", "APPROVED"))
                .thenReturn(Optional.empty());

        assertThat(manager.findApprovedHitlResponse(hitlRepository, "Câu mới", 0.78, System.currentTimeMillis()))
                .isEmpty();
        assertThat(manager.findApprovedHitlResponse(null, "Câu mới", 0.78, System.currentTimeMillis()))
                .isEmpty();
    }

    @Test
    @DisplayName("Omits synthetic citation when APPROVED HITL item has UNKNOWN candidateChunkCode")
    void findApprovedHitlResponse_unknownChunkCode_returnsEmptyCitations() {
        HitlGrayZoneItem approved = HitlGrayZoneItem.builder()
                .id("HITL-AG-49D9F7BB")
                .query("Vụ tai nạn giao thông nặng có người bất tỉnh đang chảy máu gọi cấp cứu số nào?")
                .wardName("Phường Rạch Giá")
                .similarityScore(0.35)
                .candidateChunkCode("UNKNOWN")
                .suggestedAnswer("Anh/chị hãy gọi ngay 115 và 113.")
                .status("APPROVED")
                .createdAt("2026-12-14 14:35")
                .build();

        when(hitlRepository.findFirstByQueryIgnoreCaseAndStatusOrderByCreatedAtTsDesc(
                "Vụ tai nạn giao thông nặng có người bất tỉnh đang chảy máu gọi cấp cứu số nào?", "APPROVED"))
                .thenReturn(Optional.of(approved));

        Optional<RagAskResponse> resultOpt = manager.findApprovedHitlResponse(
                hitlRepository,
                "Vụ tai nạn giao thông nặng có người bất tỉnh đang chảy máu gọi cấp cứu số nào?",
                0.78,
                System.currentTimeMillis());

        assertThat(resultOpt).isPresent();
        RagAskResponse resp = resultOpt.get();
        assertThat(resp.isAbstained()).isFalse();
        assertThat(resp.getAnswer()).contains("115");
        assertThat(resp.getCitations()).isEmpty();
    }
}
