package vn.edu.uth.smartward.agent;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import vn.edu.uth.smartward.agent.dto.AgentChatRequest;
import vn.edu.uth.smartward.agent.dto.AgentChatResponse;
import vn.edu.uth.smartward.rag.ChatDisplayContractMapper;
import vn.edu.uth.smartward.rag.RagQueryService;
import vn.edu.uth.smartward.rag.dto.ChatAnswerOrigin;
import vn.edu.uth.smartward.rag.dto.ChatDecision;
import vn.edu.uth.smartward.rag.dto.ChatDisplayContract;
import vn.edu.uth.smartward.rag.dto.HitlRecordStatus;
import vn.edu.uth.smartward.rag.dto.RagAskRequest;
import vn.edu.uth.smartward.rag.dto.RagAskResponse;

import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CivicAgentMultiToolHitlContractTest {

    @Test
    void multiToolResult_whenFirstStepCachedAndHitlStepFreshRecorded_reportsRecorded() {
        RagAskResponse ragHitlRecorded = RagAskResponse.builder()
                .answer("Câu hỏi đã được ghi nhận để cán bộ bổ sung vào kho kiến thức.")
                .abstained(true)
                .needsClarification(false)
                .hitlQueued(true)
                .cached(false)
                .suggestions(List.of("Đăng ký thường trú"))
                .citations(List.of())
                .build();
        ChatDisplayContractMapper.enrich(ragHitlRecorded, true, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);

        AgentChatResponse resp = executeMultiTool(true, ragHitlRecorded);

        assertEquals(2, resp.getSteps().size());
        assertTrue(resp.isHitlQueued());
        assertEquals(ChatDecision.HITL, resp.getDisplay().getRawDecision());
        assertTrue(resp.getDisplay().isCached());
        assertEquals(HitlRecordStatus.RECORDED, resp.getDisplay().getHitlRecordStatus());
        assertTrue(resp.getDisplay().getDisplayText().contains("đã được ghi nhận"));
    }

    @Test
    void multiToolResult_whenFirstStepFreshAndHitlStepCached_reportsCachedPreviouslyAndNeutralText() {
        RagAskResponse ragHitlCached = RagAskResponse.builder()
                .answer("Câu hỏi đã được ghi nhận để cán bộ bổ sung vào kho kiến thức.")
                .abstained(true)
                .needsClarification(false)
                .hitlQueued(true)
                .cached(true)
                .suggestions(List.of("Đăng ký thường trú"))
                .citations(List.of())
                .build();
        ChatDisplayContractMapper.enrich(ragHitlCached, false, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);

        AgentChatResponse resp = executeMultiTool(false, ragHitlCached);

        assertEquals(2, resp.getSteps().size());
        assertTrue(resp.isHitlQueued());
        assertEquals(ChatDecision.HITL, resp.getDisplay().getRawDecision());
        assertTrue(resp.getDisplay().isCached());
        assertEquals(HitlRecordStatus.CACHED_PREVIOUSLY, resp.getDisplay().getHitlRecordStatus());
        assertEquals(ChatDisplayContractMapper.CACHED_HITL_NEUTRAL_DISPLAY_TEXT, resp.getDisplay().getDisplayText());
        assertFalse(resp.getDisplay().getDisplayText().toLowerCase().contains("đã được ghi nhận"));
    }

    @Test
    void multiToolResult_whenFirstStepCachedAndHitlStepUnconfirmed_reportsUnconfirmedAndNeutralText() {
        RagAskResponse ragHitlUnconfirmed = RagAskResponse.builder()
                .answer("Câu hỏi đã được ghi nhận để cán bộ bổ sung vào kho kiến thức.")
                .abstained(true)
                .needsClarification(false)
                .hitlQueued(true)
                .cached(false)
                .suggestions(List.of("Đăng ký thường trú"))
                .citations(List.of())
                .build();
        ChatDisplayContractMapper.enrich(ragHitlUnconfirmed, false, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);

        AgentChatResponse resp = executeMultiTool(true, ragHitlUnconfirmed);

        assertEquals(2, resp.getSteps().size());
        assertTrue(resp.isHitlQueued());
        assertEquals(ChatDecision.HITL, resp.getDisplay().getRawDecision());
        assertTrue(resp.getDisplay().isCached());
        assertEquals(HitlRecordStatus.UNCONFIRMED, resp.getDisplay().getHitlRecordStatus());
        assertEquals(ChatDisplayContractMapper.CACHED_HITL_NEUTRAL_DISPLAY_TEXT, resp.getDisplay().getDisplayText());
        assertFalse(resp.getDisplay().getDisplayText().toLowerCase().contains("đã được ghi nhận"));
    }

    private AgentChatResponse executeMultiTool(boolean firstStepCached, RagAskResponse ragResp) {
        RagQueryService ragService = mock(RagQueryService.class);
        when(ragService.askQuestion(any(RagAskRequest.class), anyString())).thenReturn(ragResp);

        CivicAgentTool firstCachedStubTool = new CivicAgentTool() {
            @Override
            public String name() {
                return DossierStatusTool.TOOL_NAME;
            }

            @Override
            public String displayLabel() {
                return "Tra cứu hồ sơ";
            }

            @Override
            public String description() {
                return "Stub bước 1";
            }

            @Override
            public Set<AgentRole> allowedRoles() {
                return EnumSet.of(AgentRole.CITIZEN);
            }

            @Override
            public String inputSchemaJson() {
                return "{}";
            }

            @Override
            public AgentToolResult execute(AgentExecutionContext context, Map<String, Object> args) {
                return AgentToolResult.ok(
                        DossierStatusTool.TOOL_NAME,
                        "Hồ sơ HS-2026-0001 đang chờ bổ sung.",
                        Map.of("cached", firstStepCached, "hitlQueued", false),
                        null,
                        List.of(),
                        false
                );
            }
        };

        ToolRegistry registry = new ToolRegistry(List.of(
                firstCachedStubTool,
                new LegalKnowledgeTool(ragService)
        ));
        CivicSupervisorAgent agent = new CivicSupervisorAgent(registry, ragService, null, new ObjectMapper());
        String msg = "Kiểm tra hồ sơ HS-2026-0001 CCCD đuôi 1234 và cho biết cần bổ sung giấy tờ gì?";
        AgentChatRequest req = AgentChatRequest.builder().message(msg).build();
        AgentExecutionContext ctx = new AgentExecutionContext(
                AgentRole.CITIZEN,
                null,
                null,
                "127.0.0.1",
                null,
                msg,
                null,
                null,
                System.currentTimeMillis() + 15000L
        );
        return agent.chat(req, ctx);
    }
}
