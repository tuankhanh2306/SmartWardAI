import { api } from './http';
import { SUPPORT_HOTLINE } from '../../config/supportContact';
import { isGeminiConfigured, askGeminiWithRAG, buildStructuredProcedureResponse } from '../../services/geminiClient';
import { searchLegalKnowledge, normalizeVietnameseQuery } from '../../services/legalKnowledgeBase';
import { preprocessQuery } from '../../services/diacriticsRestorer';
import {
  isWardOfficeQuery,
  checkOutOfScopeQuery,
  isProcedureListQuery,
  isIncidentReportQuery,
  classifySmallTalk,
  buildProcedureCatalogResponse,
  getRealTimeScheduleContext,
} from '../../services/intentClassifier';

// 1. Legal RAG Types & API
import type {
  LegalCitation,
  ConversationTurn,
  AgentStep,
  AgentActionCard,
  AgentChatResponse,
  RagResponse,
  ChatDecision,
  HitlRecordStatus,
  ChatAnswerOrigin,
  ChatDisplayContract,
} from './ragTypes';
export type {
  LegalCitation,
  ConversationTurn,
  AgentStep,
  AgentActionCard,
  AgentChatResponse,
  RagResponse,
  ChatDecision,
  HitlRecordStatus,
  ChatAnswerOrigin,
  ChatDisplayContract,
};

function resolveSupportedFormTypeLocal(code?: string | null): string | null {
  if (!code) return null;
  const clean = code.trim().toUpperCase();
  if (clean === 'TTHC-HT-01' || clean === 'KS-01-DK') return 'TK-KS';
  if (clean === 'TTHC-HT-02' || clean === 'TTHC-HT-11' || clean === 'HT-02-DK') return 'TK-KH';
  if (clean === 'TTHC-BT-01') return 'TK-BTXH';
  if (clean === 'TTHC-CR-01' || clean === 'CT-01') return 'CT01';
  return null;
}

function mapProcedureCodeToName(code?: string): string | null {
  if (!code) return null;
  const clean = code.trim().toUpperCase();
  switch (clean) {
    case 'TTHC-HT-01':
    case 'KS-01-DK':
      return 'đăng ký khai sinh';
    case 'TTHC-HT-02':
    case 'HT-02-DK':
      return 'đăng ký kết hôn';
    case 'TTHC-HT-03':
    case 'TTHC-HT-11':
      return 'cấp giấy xác nhận tình trạng hôn nhân';
    case 'TTHC-HT-04':
      return 'cấp bản sao trích lục hộ tịch';
    case 'TTHC-HT-05':
      return 'đăng ký khai tử';
    case 'TTHC-CR-01':
    case 'CT-01':
      return 'đăng ký thường trú (Mẫu CT01)';
    case 'TTHC-CR-03':
      return 'đăng ký tạm trú';
    case 'TTHC-CR-08':
      return 'xác nhận thông tin về cư trú (Mẫu CT07)';
    case 'TTHC-CR-04':
      return 'khai báo tạm vắng và thông báo lưu trú';
    case 'TTHC-CT-01':
      return 'chứng thực sao y bản sao';
    case 'TTHC-BT-01':
      return 'trợ cấp bảo trợ xã hội';
    default:
      return null;
  }
}

function extractProcedureFromText(text: string): string | null {
  if (!text) return null;

  // 1. Ignore safe refusal / clarification messages to avoid picking example procedures
  if (
    text.includes('hiện chưa nhận diện rõ') ||
    text.includes('nằm ngoài thẩm quyền') ||
    text.includes('chưa tìm thấy thông tin')
  ) {
    return null;
  }

  // 2. Priority 1: Extract from structured bot response header
  const headerMatch = text.match(/(?:1\.\s*TÓM\s*TẮT\s*THỦ\s*TỤC[:\s]*\n*Thủ\s*tục\s+)([^(\n]+)/i);
  if (headerMatch && headerMatch[1]) {
    const headerTitle = headerMatch[1].trim().toLowerCase();
    if (headerTitle.includes('khai sinh')) return 'đăng ký khai sinh';
    if (headerTitle.includes('kết hôn')) return 'đăng ký kết hôn';
    if (headerTitle.includes('thường trú') || headerTitle.includes('cư trú')) return 'đăng ký thường trú (Mẫu CT01)';
    if (headerTitle.includes('tạm trú')) return 'đăng ký tạm trú';
    if (headerTitle.includes('khai tử')) return 'đăng ký khai tử';
    if (headerTitle.includes('chứng thực') || headerTitle.includes('sao y')) return 'chứng thực sao y bản sao';
    if (headerTitle.includes('hôn nhân') || headerTitle.includes('độc thân')) return 'cấp giấy xác nhận tình trạng hôn nhân';
    if (headerTitle.includes('trích lục')) return 'cấp bản sao trích lục hộ tịch';
    if (headerTitle.includes('bảo trợ') || headerTitle.includes('người cao tuổi')) return 'trợ cấp bảo trợ xã hội';
  }

  // 3. Raw text analysis (citizen inquiry): strip example parentheses and sanitize dossier keywords
  const lower = text.toLowerCase().replace(/\(ví\s*dụ:[^)]*\)/gi, '');

  // Check specialized procedures BEFORE marriage
  if (lower.includes('khai sinh') || lower.includes('sinh con') || lower.includes('mới sinh') || lower.includes('khai sanh') || lower.includes('sanh con') || lower.includes('mới sanh')) {
    return 'đăng ký khai sinh';
  }
  if (lower.includes('tạm trú')) {
    return 'đăng ký tạm trú';
  }
  if (
    lower.includes('thường trú') ||
    lower.includes('cư trú') ||
    lower.includes('ct01') ||
    lower.includes('nhập khẩu') ||
    lower.includes('hộ khẩu')
  ) {
    return 'đăng ký thường trú (Mẫu CT01)';
  }
  if (lower.includes('khai tử') || lower.includes('chứng tử')) {
    return 'đăng ký khai tử';
  }
  if (lower.includes('độc thân') || lower.includes('tình trạng hôn nhân')) {
    return 'cấp giấy xác nhận tình trạng hôn nhân';
  }
  if (lower.includes('trích lục')) {
    return 'cấp bản sao trích lục hộ tịch';
  }
  if (lower.includes('bảo trợ') || lower.includes('tiền già') || lower.includes('người cao tuổi')) {
    return 'trợ cấp bảo trợ xã hội';
  }
  if (lower.includes('chứng thực') || lower.includes('sao y')) {
    return 'chứng thực sao y bản sao';
  }

  // Sanitize "Giấy chứng nhận kết hôn của cha mẹ" in birth dossier
  const sanitizedForMarriage = lower
    .replace(/giấy\s+(?:chứng\s+nhận\s+)?kết\s+hôn/g, 'giay_to_khac')
    .replace(/kết\s+hôn\s+của\s+cha\s+mẹ/g, 'giay_to_khac');

  if (
    sanitizedForMarriage.includes('kết hôn') ||
    sanitizedForMarriage.includes('hôn nhân') ||
    sanitizedForMarriage.includes('lấy vợ') ||
    sanitizedForMarriage.includes('lấy chồng')
  ) {
    return 'đăng ký kết hôn';
  }

  return null;
}

function isFollowUpQuestion(q: string): boolean {
  const lower = q.toLowerCase();
  for (const kw of ['khai sinh', 'kết hôn', 'khai tử', 'thường trú', 'tạm trú', 'cư trú', 'ct01', 'chứng thực', 'sao y', 'độc thân', 'trích lục', 'bảo trợ']) {
    if (lower.includes(kw)) return false;
  }
  const patterns = [
    'lệ phí', 'chi phí', 'bao nhiêu tiền', 'hết bao nhiêu', 'mất tiền', 'mất phí', 'có mất tiền không',
    'bao lâu', 'mấy ngày', 'thời hạn', 'thời gian', 'khi nào có',
    'hồ sơ', 'giấy tờ', 'cần gì', 'chuẩn bị gì', 'mang theo gì',
    'nộp ở đâu', 'ở đâu', 'đến đâu', 'nơi nộp', 'ai nộp',
    'còn', 'thế còn', 'vậy còn'
  ];
  return patterns.some(p => lower.includes(p));
}

function getProcedureSuggestions(procName: string): string[] {
  const lower = procName.toLowerCase();
  if (lower.includes('kết hôn')) {
    return ['Hồ sơ kết hôn cần gì?', 'Lệ phí kết hôn bao nhiêu?', 'Nơi nộp hồ sơ kết hôn ở đâu?', 'Thời hạn giải quyết bao lâu?'];
  }
  if (lower.includes('khai sinh')) {
    return ['Hồ sơ khai sinh cần gì?', 'Lệ phí khai sinh bao nhiêu?', 'Nơi nộp hồ sơ khai sinh ở đâu?', 'Thời hạn giải quyết bao lâu?'];
  }
  if (lower.includes('thường trú') || lower.includes('cư trú')) {
    return ['Hồ sơ thường trú gồm những gì?', 'Thời hạn đăng ký thường trú?', 'Nơi nộp hồ sơ thường trú?', 'Hướng dẫn điền CT01'];
  }
  if (lower.includes('chứng thực')) {
    return ['Lệ phí chứng thực bản sao?', 'Giấy tờ cần xuất trình khi chứng thực?', 'Thời hạn trả kết quả chứng thực?'];
  }
  return ['Hồ sơ cần những gì?', 'Lệ phí bao nhiêu?', 'Nơi nộp hồ sơ ở đâu?', 'Thời hạn giải quyết bao lâu?'];
}

export const askLegalRag = async (
  query: string,
  topK: number = 3,
  wardContext: {
    wardName?: string;
    officeAddress?: string;
    phoneNumber?: string;
    workingHours?: string;
  } = {},
  conversationHistory: ConversationTurn[] = []
): Promise<RagResponse> => {
  const currentWardName = wardContext.wardName || 'UBND cấp Xã/Phường';
  const currentAddress = wardContext.officeAddress || 'Bộ phận Một cửa';
  const currentPhone = wardContext.phoneNumber || SUPPORT_HOTLINE;
  const currentWorkingHours = wardContext.workingHours || 'Sáng: 07:30 – 11:30 | Chiều: 13:30 – 17:00 (Thứ 2 – Thứ 6)';
  const mandatoryDisclaimer =
    '*Lưu ý: Thông tin hướng dẫn trên chỉ mang tính chất tham khảo, không thay thế quyết định chính thức của công chức tiếp nhận hồ sơ tại Bộ phận Một cửa.*';

  // BƯỚC 2.2 & 2.3: Tiền xử lý câu hỏi tại ĐÚNG 1 ĐIỂM VÀO DUY NHẤT
  // Khôi phục dấu thanh tiếng Việt cho câu không dấu và chuẩn hóa lỗi gõ phím telex
  const cleanQuery = await preprocessQuery(query);

  // 0. Check Officer-Verified HITL Knowledge Cache first (REA Closed-Loop Duality)
  if (typeof window !== 'undefined') {
    try {
      const rawHitl = localStorage.getItem('smartward_hitl_queue_v1');
      if (rawHitl) {
        const hitlList: HitlGrayZoneItem[] = JSON.parse(rawHitl);
        const qNorm = cleanQuery.trim().toLowerCase();
        const rawNorm = query.trim().toLowerCase();
        const matchedApproved = hitlList.find(
          (item) => {
            if (item.status !== 'APPROVED' || !item.suggestedAnswer) return false;
            const sameWard =
              !item.wardName ||
              item.wardName.trim().toLowerCase().includes(currentWardName.toLowerCase()) ||
              currentWardName.toLowerCase().includes(item.wardName.trim().toLowerCase());
            if (!sameWard) return false;
            const itemQ = item.query.trim().toLowerCase();
            return itemQ === qNorm || itemQ === rawNorm;
          }
        );
        if (matchedApproved) {
          return {
            answer: matchedApproved.suggestedAnswer,
            abstained: false,
            maxSimilarity: 1.0,
            appliedThreshold: 0.78,
            responseTimeMs: 4.2,
            cached: true,
            disclaimer: `Câu trả lời đã được công chức ${matchedApproved.resolvedBy || 'Bộ phận Một cửa'} kiểm duyệt và xác thực chính thức.`,
            citations: [
              {
                chunkCode: matchedApproved.candidateChunkCode || 'HITL-VERIFIED',
                procedureCode: matchedApproved.candidateProcedureCode || matchedApproved.candidateChunkCode || 'TTHC-UBND',
                procedureName: matchedApproved.candidateProcedureName || 'Hướng dẫn nghiệp vụ Một cửa',
                title: `Đã xác thực bởi ${matchedApproved.resolvedBy || 'Cán bộ Một cửa'} (${matchedApproved.wardName})`,
                legalReference: matchedApproved.legalReference || 'Quy định pháp luật hiện hành',
                content: matchedApproved.suggestedAnswer,
                relevanceScore: 1.0,
              },
            ],
            suggestions: ['Đăng ký khai sinh', 'Đăng ký kết hôn', 'Đăng ký thường trú (CT01)', 'Xem 40 thủ tục'],
          };
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  // 1. Procedure Catalog Request ("nêu 40 thủ tục", "danh sách thủ tục"...)
  if (isProcedureListQuery(cleanQuery) || isProcedureListQuery(query)) {
    return {
      answer: buildProcedureCatalogResponse(currentWardName),
      abstained: false,
      maxSimilarity: 1.0,
      appliedThreshold: 0.78,
      responseTimeMs: 6.0,
      cached: false,
      disclaimer: 'Danh mục 40 TTHC cấp xã chuẩn hóa theo Nghị định 13/2023 và Đề án 06.',
      citations: [],
      suggestions: ['Đăng ký khai sinh', 'Đăng ký kết hôn', 'Đăng ký thường trú (CT01)', 'Chứng thực sao y', 'Trợ cấp bảo trợ xã hội'],
    };
  }

  // 1.5. Field Incident Report Inquiry ("chỗ tôi hư đường", "sạt lở", "bạn có thể giúp tôi báo lên cán bộ không"...)
  if (isIncidentReportQuery(cleanQuery) || isIncidentReportQuery(query)) {
    return {
      answer:
        `Dạ, để gửi phản ánh hiện trường (hư đường, ngập nước, sạt lở, chiếu sáng, môi trường...) trực tiếp lên Bàn Điều Hành Cán Bộ UBND, bà con vui lòng mở công cụ **Báo Sự Cố Hiện Trường (GPS R=25m)** ngay trên thanh điều hướng.\n\n` +
        `• Hệ thống sẽ **tự động quét tọa độ GPS (bán kính R = 25m)** và điền sẵn địa chỉ vào ô vị trí (bà con có thể sửa tay nếu lệch).\n` +
        `• Bà con nhập **Số điện thoại liên hệ** và bấm gửi: hệ thống sẽ tự động định tuyến về đúng UBND Xã/Phường nơi xảy ra sự cố để cán bộ xử lý ngay!`,
      abstained: false,
      maxSimilarity: 1.0,
      appliedThreshold: 0.78,
      responseTimeMs: 6.0,
      cached: false,
      disclaimer: 'Hệ thống Phản ánh Hiện trường & Định tuyến Không gian Đa Xã/Phường (GPS R=25m).',
      citations: [],
      suggestions: ['Đăng ký khai sinh', 'Đăng ký kết hôn', 'Đăng ký thường trú (CT01)'],
    };
  }

  // 2. Conversational Intent: Small Talk, Wellbeing, Gratitude, Farewell, Greeting
  const smallTalk = classifySmallTalk(cleanQuery) || classifySmallTalk(query);
  if (smallTalk.matched) {
    let reply = '';
    let suggestions = ['Đăng ký khai sinh', 'Đăng ký kết hôn', 'Đăng ký thường trú (CT01)', 'Xem 40 thủ tục'];
    const rt = getRealTimeScheduleContext();

    if (smallTalk.type === 'WELLBEING') {
      if (rt.isWeekend) {
        reply =
          `Dạ chào bà con! Thời gian hiện tại là **${rt.timeStr} (${rt.sessionName} ${rt.dayName}, ngày ${rt.dateStr})**.\n\n` +
          `• **Tại trụ sở UBND ${currentWardName}:** Hôm nay là **${rt.dayName} (ngày nghỉ cuối tuần)** nên Bộ phận Một cửa **tạm nghỉ tiếp nhận hồ sơ giấy trực tiếp** tại quầy (sẽ mở cửa lại vào **${rt.nextOpenText}**).\n` +
          `• **Hỗ trợ trực tuyến 24/7:** Riêng Trợ lý Pháp lý AI và công cụ Tiền kiểm định tờ khai vẫn hoạt động xuyên suốt ngày nghỉ để hướng dẫn bà con chuẩn bị sẵn giấy tờ (khai sinh, kết hôn, cư trú CT01, chứng thực...) trước khi đến nộp vào đầu tuần!`;
      } else if (rt.isOpen) {
        reply =
          `Dạ chào bà con! Thời gian hiện tại là **${rt.timeStr} (${rt.sessionName} ${rt.dayName}, ngày ${rt.dateStr})**.\n\n` +
          `• **Tại trụ sở UBND ${currentWardName}:** ${rt.statusHeadline} (${currentWorkingHours}).\n` +
          `• **Hỗ trợ trực tuyến 24/7:** Hôm nay tôi vẫn hoạt động bình thường 24/7 để hỗ trợ bà con. Bà con đang cần làm giấy tờ gì hoặc có vướng mắc về thủ tục nào (như khai sinh, kết hôn, cư trú CT01, chứng thực...) cứ nhắn để tôi hướng dẫn chuẩn bị trước khi đến quầy nhé!`;
      } else {
        reply =
          `Dạ chào bà con! Thời gian hiện tại là **${rt.timeStr} (${rt.sessionName} ${rt.dayName}, ngày ${rt.dateStr})**.\n\n` +
          `• **Tại trụ sở UBND ${currentWardName}:** Hiện tại đang ngoài giờ tiếp dân trực tiếp (${rt.statusHeadline}). Thời gian mở cửa tiếp theo: **${rt.nextOpenText}**.\n` +
          `• **Hỗ trợ trực tuyến 24/7:** Hôm nay tôi vẫn hoạt động bình thường 24/7. Trợ lý Pháp lý AI vẫn trực 24/7 để hướng dẫn bà con chuẩn bị hồ sơ hoặc tiền kiểm định tờ khai ngay lúc này!`;
      }
    } else if (smallTalk.type === 'THANKS') {
      reply =
        `Dạ không có gì ạ! Rất vui được hỗ trợ bà con. Chúc bà con giải quyết công việc hành chính thật nhanh chóng và thuận lợi.\n\n` +
        `Nếu cần tra cứu thêm thủ tục hoặc tiền kiểm tra biểu mẫu tại UBND ${currentWardName}, bà con cứ nhắn lại tôi nhé!`;
    } else if (smallTalk.type === 'GOODBYE') {
      reply =
        `Tạm biệt bà con! Chúc bà con một ngày vui vẻ và làm việc hiệu quả.\n\n` +
        `Bất cứ khi nào cần tra cứu thủ tục hành chính hoặc hỏi đáp biểu mẫu tại UBND ${currentWardName}, bà con có thể quay lại trò chuyện cùng tôi bất cứ lúc nào!`;
    } else if (smallTalk.type === 'HELP') {
      reply =
        `Dạ được chứ ạ! Tôi có thể tư vấn cho bà con các thủ tục hành chính tại UBND ${currentWardName}.\n\n` +
        `Bà con cho tôi biết đang cần làm việc gì nhé, ví dụ:\n` +
        `• "Con tôi mới sinh, làm khai sinh cần gì?"\n` +
        `• "Tôi thuê trọ, đăng ký tạm trú thế nào?"\n` +
        `• "Xin giấy xác nhận độc thân ở đâu?"\n` +
        `• "Chứng thực sao y mất bao lâu?"\n\n` +
        `Hoặc gõ "nêu 40 thủ tục" để xem toàn bộ danh mục.`;
      suggestions = ['Đăng ký khai sinh', 'Đăng ký kết hôn', 'Đăng ký thường trú (CT01)', 'Chứng thực sao y', 'Xem 40 thủ tục'];
    } else {
      reply =
        `Xin chào! Tôi là Trợ lý Pháp lý Một Cửa tại UBND ${currentWardName} (Hiện tại: ${rt.timeStr} • ${rt.dayName}, ${rt.dateStr}).\n\n` +
        `Tôi sẵn sàng giải đáp, tra cứu và hướng dẫn bà con chuẩn bị hồ sơ đầy đủ, đúng quy định cho các thủ tục hành chính cấp xã/phường như:\n` +
        `• Đăng ký khai sinh, kết hôn, khai tử, trích lục hộ tịch\n` +
        `• Đăng ký thường trú, tạm trú, thông tin cư trú (Mẫu CT01)\n` +
        `• Chứng thực chữ ký, chứng thực bản sao từ bản chính\n` +
        `• Cấp giấy xác nhận tình trạng hôn nhân (giấy độc thân)\n` +
        `• Các chế độ chính sách bảo trợ xã hội và tiền kiểm tra hồ sơ\n\n` +
        `${rt.isWeekend ? `*Lưu ý: Hôm nay là ${rt.dayName} (nghỉ cuối tuần), trụ sở Một cửa mở cửa lại lúc ${rt.nextOpenText}, nhưng tôi vẫn trực 24/7 để hỗ trợ bà con chuẩn bị sẵn hồ sơ ngay hôm nay!*` : `Bà con đang cần tìm hiểu hoặc chuẩn bị làm thủ tục nào? Hãy nhập câu hỏi để tôi hướng dẫn chi tiết từng bước nhé!`}`;
    }

    return {
      answer: reply,
      abstained: false,
      maxSimilarity: 1.0,
      appliedThreshold: 0.78,
      responseTimeMs: 5.0,
      cached: false,
      disclaimer: 'Trợ lý Pháp lý Một Cửa SmartWard AI sẵn sàng phục vụ nhân dân.',
      citations: [],
      suggestions,
    };
  }

  // 2. Pre-filter: Out-of-scope inquiry (Strictly <= 2 concise sentences with direct guidance)
  const cleanOutOfScope = checkOutOfScopeQuery(cleanQuery);
  const outOfScopeCheck = cleanOutOfScope.isOutOfScope ? cleanOutOfScope : checkOutOfScopeQuery(query);
  if (outOfScopeCheck.isOutOfScope) {
    if (outOfScopeCheck.topicKey === 'WEATHER') {
      const weatherAnswer =
        `Mình chưa xem được dữ liệu thời tiết theo thời gian thực cho ${currentWardName}. ` +
        `Bạn có thể mở ứng dụng Thời tiết trên điện thoại hoặc xem bản tin tại Trung tâm Dự báo Khí tượng Thủy văn Quốc gia (nchmf.gov.vn) để cập nhật nhanh nhé.\n\n` +
        `Khi cần hỏi về thủ tục hành chính hay giấy tờ tại UBND ${currentWardName}, bạn cứ nhắn mình bất cứ lúc nào!`;
      return {
        answer: weatherAnswer,
        abstained: true,
        abstentionReason: 'SCOPE_ROUTER_REDIRECT:WEATHER',
        maxSimilarity: 0.25,
        appliedThreshold: 0.78,
        responseTimeMs: 4.0,
        cached: false,
        disclaimer: 'Trợ lý SmartWard AI hỗ trợ tra cứu thủ tục hành chính cấp xã/phường.',
        citations: [],
        suggestions: [],
        hitlQueued: false,
        needsClarification: false,
        display: {
          contractVersion: '1.1',
          rawDecision: 'ABSTAIN',
          displayText: weatherAnswer,
          answerOrigin: 'DETERMINISTIC_GUARDRAIL',
          hitlRecordStatus: 'NOT_RECORDED',
          permissionDenied: false,
          injectionBlocked: false,
          fallbackUsed: false,
          cached: false,
          showCitations: false,
          showProcedureMenu: false,
          verifiedProcedureCode: null,
          sourceCount: 0,
        },
      };
    }

    const authority = outOfScopeCheck.authority;
    const answer = authority
      ? `Yêu cầu này nằm ngoài thẩm quyền của UBND cấp xã và thuộc thẩm quyền giải quyết của ${authority}. Quý công dân vui lòng liên hệ cơ quan trên hoặc tham khảo các thủ tục hành chính cấp xã dưới đây để được hỗ trợ.`
      : `Hệ thống SmartWard AI hiện chưa tìm thấy thông tin thủ tục tương ứng với câu hỏi của bà con trong thẩm quyền cấp xã. Bà con vui lòng liên hệ trực tiếp Bộ phận Một cửa ${currentWardName} hoặc Tổng đài ${SUPPORT_HOTLINE} để được hỗ trợ.`;

    return {
      answer,
      abstained: true,
      abstentionReason: outOfScopeCheck.reason || 'Yêu cầu không thuộc thẩm quyền cấp xã.',
      maxSimilarity: 0.45,
      appliedThreshold: 0.78,
      responseTimeMs: 8.0,
      cached: false,
      disclaimer: mandatoryDisclaimer,
      citations: [],
      suggestions: ['Đăng ký khai sinh', 'Đăng ký kết hôn', 'Đăng ký thường trú (CT01)', 'Xem 40 thủ tục'],
    };
  }

  // 3. Pre-filter: Ward Office Information & Real-Time Working Hours / Weekend Check
  if (isWardOfficeQuery(cleanQuery) || isWardOfficeQuery(query)) {
    const rt = getRealTimeScheduleContext();
    return {
      answer:
        `Dạ, thời gian hệ thống ghi nhận hiện tại là **${rt.timeStr} (${rt.sessionName} ${rt.dayName}, ngày ${rt.dateStr})**.\n\n` +
        `**1. TRẠNG THÁI HOẠT ĐỘNG HIỆN TẠI CỦA BỘ PHẬN MỘT CỬA — UBND ${currentWardName.toUpperCase()}:**\n` +
        `• **Trạng thái lúc này:** **${rt.statusHeadline}**.\n` +
        `• **Thời gian tiếp nhận trực tiếp gần nhất:** **${rt.nextOpenText}**.\n` +
        `• **Khung giờ hành chính quy định:** ${currentWorkingHours} *(Thứ Bảy, Chủ Nhật và ngày Lễ nghỉ theo quy định)*.\n` +
        `• **Trụ sở / Địa chỉ Một cửa:** ${currentAddress}\n` +
        `• **Số điện thoại / Đường dây nóng:** ${currentPhone}\n\n` +
        `**2. DỊCH VỤ HỖ TRỢ TRỰC TUYẾN 24/7 (KỂ CẢ THỨ BẢY & CHỦ NHẬT):**\n` +
        `• Dù đang ngoài giờ hành chính hay cuối tuần, bà con vẫn có thể **hỏi đáp thủ tục với Trợ lý AI**, dùng công cụ **Tiền Kiểm Định Tờ Khai (4 mẫu)** để rà soát lỗi trước ở nhà, **Báo Sự Cố Hiện Trường (GPS)** hoặc nộp hồ sơ trực tuyến trên Cổng DVC Quốc gia tại \`dichvucong.gov.vn\`.`,
      abstained: false,
      maxSimilarity: 1.0,
      appliedThreshold: 0.78,
      responseTimeMs: 6.0,
      cached: false,
      disclaimer: 'Thông tin lịch làm việc thời gian thực và Danh bạ hành chính UBND cấp xã/phường.',
      citations: [],
      suggestions: ['Xem 40 thủ tục', 'Đăng ký khai sinh', 'Đăng ký kết hôn', 'Đăng ký thường trú (CT01)'],
    };
  }

  // 3.1. Contextual Query Rewriting for Follow-up Inquiries
  let effectiveQuery = cleanQuery;
  if (conversationHistory.length > 0 && (isFollowUpQuestion(cleanQuery) || isFollowUpQuestion(query))) {
    for (let i = conversationHistory.length - 1; i >= Math.max(0, conversationHistory.length - 5); i--) {
      const turn = conversationHistory[i];
      let proc = mapProcedureCodeToName(turn.procedureCode);
      if (!proc && turn.text) {
        proc = extractProcedureFromText(turn.text);
      }
      if (proc) {
        effectiveQuery = `[Thủ tục ${proc}] ${cleanQuery}`;
        break;
      }
    }
  }

  // 4. Attempt to invoke Spring Boot Backend (/api/v1/rag/ask) with fast 3500ms timeout for cold start resilience
  try {
    const historyPayload = conversationHistory.slice(-5).map(h => ({
      role: h.sender === 'citizen' || h.sender === 'user' ? 'citizen' : 'assistant',
      content: h.text,
      procedureCode: h.procedureCode
    }));
    const resp = await api.post<any>(
      '/rag/ask',
      {
        question: effectiveQuery,
        query: effectiveQuery,
        topK,
        wardCode: (wardContext as any).wardCode,
        wardName: wardContext.wardName,
        officeAddress: wardContext.officeAddress,
        history: historyPayload
      },
      {
        timeout: 3500 // Fast 3.5s timeout: if Render container is in cold start, fall back to 40 TTHC local engine immediately
      }
    );
    const result = resp.data?.data ? resp.data.data : resp.data;
    if (result && result.answer) {
      const code = result.resolvedProcedureCode || result.citations?.[0]?.procedureCode;
      return {
        ...(result as RagResponse),
        resolvedProcedureCode: code,
        supportedFormType:
          result.supportedFormType !== undefined
            ? result.supportedFormType
            : resolveSupportedFormTypeLocal(code),
        display: result.display,
      };
    }
    console.info('Backend did not return answer, attempting in-app legal knowledge fallback for query:', effectiveQuery);
  } catch (backendError: any) {
    console.warn('Backend call failed or timed out (Render cold-start), executing in-app fallback:', backendError);
  }

  // 5. If Backend is offline or returned no answer, check if Gemini Live RAG is configured
    if (isGeminiConfigured()) {
      try {
        console.info('Invoking in-app Gemini Flash Live RAG Engine with Project Knowledge...');
        return await askGeminiWithRAG(effectiveQuery, wardContext);
      } catch (geminiError) {
        console.warn('Gemini Live API failed, falling back to local simulation:', geminiError);
      }
    }

    // 6. Local Intelligent Fallback Simulation (Unified Knowledge Base & Resilience)
    let normalizedQuery = normalizeVietnameseQuery(effectiveQuery);
    if (normalizedQuery.includes('cư trú') && normalizedQuery.includes('tthc-ct-01')) {
      normalizedQuery = normalizedQuery.replaceAll('tthc-ct-01', 'mẫu ct01');
    }

    const searchResult = searchLegalKnowledge(normalizedQuery, 3, currentWardName);
    const { decision } = searchResult;

    // 6.1. CONFIDENT MATCH (S_max >= 0.60 && Gap >= 0.12)
    if (decision.status === 'CONFIDENT' && searchResult.items.length > 0) {
      const primaryItem = searchResult.items[0];
      const structuredBody = buildStructuredProcedureResponse(
        primaryItem,
        currentWardName,
        currentAddress,
        mandatoryDisclaimer
      );
      const answer = structuredBody.startsWith('Mình hiểu bạn hỏi về')
        ? structuredBody
        : `Mình hiểu bạn hỏi về ${primaryItem.name}.\n\n${structuredBody}`;
      const alternativeProcedures = searchResult.items
        .slice(1)
        .filter((it) => it.code !== primaryItem.code)
        .slice(0, 3)
        .map((it) => it.name);
      const citations: LegalCitation[] = searchResult.items.map((item) => ({
        chunkCode: `${item.code}_CHK_001`,
        procedureCode: item.code,
        procedureName: item.name,
        title: `${item.name} - ${item.category}`,
        legalReference: item.legalBasis,
        content: [
          ...item.keyRules,
          `Thành phần hồ sơ: ${item.dossier.join('; ')}`,
          `Thời hạn: ${item.timeLimit}`,
          `Lệ phí: ${item.fee}`,
          `Nơi nộp: ${item.authority || currentWardName}`,
        ].join(' '),
        relevanceScore: decision.maxScore,
      }));

      const suggestions = getProcedureSuggestions(primaryItem.name);

      return {
        answer,
        abstained: false,
        maxSimilarity: decision.maxScore,
        appliedThreshold: 0.60,
        responseTimeMs: 15.0,
        cached: true,
        disclaimer: mandatoryDisclaimer,
        citations,
        suggestions,
        alternativeProcedures,
        resolvedProcedureCode: primaryItem.code,
        supportedFormType: resolveSupportedFormTypeLocal(primaryItem.code),
      };
    }

    // 6.2. CLARIFY SHORT/VAGUE OR AMBIGUOUS MATCH — Ask citizen directly (NEVER log/write to HITL queue)
    if (decision.needsClarification || (decision.status === 'AMBIGUOUS' && decision.top1 && decision.top2)) {
      const top1 = decision.top1?.item;
      const top2 = decision.top2?.item;
      const isAmbiguousMulti = decision.status === 'AMBIGUOUS' && top1 && top2;

      return {
        answer:
          decision.clarifyingQuestion ||
          decision.abstentionMessage ||
          'Bà con đang cần tìm hiểu thủ tục nào? Vui lòng chọn một trong các gợi ý bên dưới.',
        abstained: isAmbiguousMulti ? true : false,
        needsClarification: true,
        hitlQueued: false,
        abstentionReason: decision.reason,
        maxSimilarity: isAmbiguousMulti ? decision.maxScore : 1.0,
        appliedThreshold: 0.60,
        responseTimeMs: 15.0,
        cached: false,
        disclaimer: mandatoryDisclaimer,
        citations: isAmbiguousMulti
          ? [
              {
                chunkCode: `${top1.code}_CHK_001`,
                procedureCode: top1.code,
                procedureName: top1.name,
                title: top1.name,
                legalReference: top1.legalBasis,
                content: top1.keyRules.join(' '),
                relevanceScore: decision.top1!.score,
              },
              {
                chunkCode: `${top2.code}_CHK_001`,
                procedureCode: top2.code,
                procedureName: top2.name,
                title: top2.name,
                legalReference: top2.legalBasis,
                content: top2.keyRules.join(' '),
                relevanceScore: decision.top2!.score,
              },
            ]
          : [],
        suggestions: decision.clarifyingSuggestions || [
          '👶 Đăng ký khai sinh',
          '💍 Đăng ký kết hôn',
          '🏠 Đăng ký thường trú (CT01)',
          '💌 Xác nhận tình trạng hôn nhân',
          '📄 Chứng thực sao y bản chính',
          '🤝 Trợ cấp bảo trợ xã hội',
        ],
      };
    }

    // 6.3. OFFLINE ABSTAIN MATCH (NEVER claim hitlQueued=true when offline)
    const limitedCatalogDisclaimer =
      `${mandatoryDisclaimer} (Chế độ dự phòng ngoại tuyến trên trình duyệt hiện chỉ tra cứu nhanh 13/40 thủ tục phổ biến; kết nối máy chủ để tra cứu đầy đủ 40 TTHC.)`;
    return {
      answer:
        decision.abstentionMessage ||
        `Hiện đang tra cứu ngoại tuyến trên danh mục rút gọn 13/40 thủ tục phổ biến nên chưa tìm thấy hướng dẫn phù hợp tại UBND ${currentWardName}. Bà con vui lòng kết nối máy chủ để tra cứu đủ 40 thủ tục hoặc liên hệ trực tiếp Bộ phận Một cửa UBND ${currentWardName}.`,
      abstained: true,
      needsClarification: false,
      hitlQueued: false,
      abstentionReason: decision.reason,
      maxSimilarity: decision.maxScore,
      appliedThreshold: 0.60,
      responseTimeMs: 15.0,
      cached: false,
      disclaimer: limitedCatalogDisclaimer,
      citations: [],
      suggestions: decision.clarifyingSuggestions || [
        '👶 Đăng ký khai sinh',
        '💍 Đăng ký kết hôn',
        '🏠 Đăng ký thường trú (CT01)',
        '📄 Chứng thực sao y bản chính',
      ],
    };
};

/**
 * Submit citizen RAG answer feedback (useful / not useful) (7.4)
 */
export const submitRagFeedback = async (query: string, useful: boolean, comments?: string): Promise<void> => {
  try {
    await api.post('/rag/feedback', { query, useful, comments });
  } catch {
    // non-blocking
  }
};

// 6. Human-in-the-Loop (HITL) Gray-Zone Queue & Spatial Index Warm-up APIs
export interface HitlGrayZoneItem {
  id: string;
  query: string;
  wardCode?: string | null;
  wardName: string;
  similarityScore: number;
  candidateChunkCode: string;
  candidateProcedureCode?: string | null;
  candidateProcedureName: string;
  legalReference: string;
  suggestedAnswer: string;
  status: 'PENDING' | 'APPROVED';
  createdAt: string;
  resolvedBy?: string | null;
  resolvedByBadgeId?: string | null;
  resolvedAt?: string | null;
  version?: number | null;
}

export const getHitlQueue = async (): Promise<HitlGrayZoneItem[]> => {
  const resp = await api.get<any>('/rag/hitl-queue');
  const items = resp.data?.data ? resp.data.data : resp.data;
  return Array.isArray(items) ? (items as HitlGrayZoneItem[]) : [];
};

export const resolveHitlItem = async (
  id: string,
  approvedAnswer: string,
  expectedVersion?: number | null
): Promise<HitlGrayZoneItem> => {
  const payload: { approvedAnswer: string; expectedVersion?: number } = { approvedAnswer };
  if (typeof expectedVersion === 'number' && Number.isFinite(expectedVersion)) {
    payload.expectedVersion = expectedVersion;
  }
  const resp = await api.post<any>(`/rag/hitl-queue/${encodeURIComponent(id)}/resolve`, payload);
  return (resp.data?.data ? resp.data.data : resp.data) as HitlGrayZoneItem;
};

export const rebuildSpatialIndex = async (): Promise<{ syncedClustersCount: number; message: string }> => {
  const resp = await api.post<any>('/issues/clusters/rebuild-index');
  const data = resp.data?.data ? resp.data.data : resp.data;
  return {
    syncedClustersCount: data?.syncedClustersCount ?? 0,
    message:
      data?.message ??
      'Đã đồng bộ hóa chỉ mục không gian Redis GEO từ cơ sở dữ liệu PostgreSQL thành công.',
  };
};

/**
 * Multi-step Civic AI Agent chat (POST /api/v1/agent/chat) with automatic fallback to askLegalRag (/rag/ask + offline 40 TTHC).
 */
export const askCivicAgent = async (
  query: string,
  topK = 3,
  wardContext: {
    wardName: string;
    officeAddress: string;
    phoneNumber?: string;
    workingHours?: string;
  } = {
    wardName: 'UBND Phường Long Xuyên, Tỉnh An Giang',
    officeAddress: 'Số 01 Đường Nguyễn Huệ, Phường Long Xuyên, Tỉnh An Giang',
  },
  conversationHistory: ConversationTurn[] = [],
  formType?: string
): Promise<RagResponse> => {
  const cleanQuery = query.trim();
  const smallTalkAgent = classifySmallTalk(cleanQuery);
  if (smallTalkAgent.matched) {
    return askLegalRag(cleanQuery, topK, wardContext, conversationHistory);
  }

  try {
    const historyPayload = conversationHistory.slice(-6).map((h) => ({
      role: h.sender === 'citizen' || h.sender === 'user' ? 'citizen' : 'assistant',
      content: h.text,
      procedureCode: h.procedureCode,
    }));

    const resp = await api.post<any>(
      '/agent/chat',
      {
        message: cleanQuery,
        formType,
        history: historyPayload,
      },
      { timeout: 6000 }
    );
    const agentData: AgentChatResponse | undefined = resp.data?.data ?? resp.data;
    if (agentData && agentData.answer) {
      const normalizedCitations: LegalCitation[] = Array.isArray(agentData.citations)
        ? agentData.citations.map((c: any) => ({
            chunkCode: c.chunkCode || '',
            procedureCode: c.procedureCode || '',
            procedureName: c.procedureName || '',
            title: c.title || '',
            legalReference: c.legalReference || '',
            content: c.excerpt || c.content || '',
            relevanceScore: c.similarityScore ?? c.relevanceScore ?? 0.85,
          }))
        : [];
      const resolvedCode = agentData.resolvedProcedureCode || normalizedCitations[0]?.procedureCode;
      return {
        answer: agentData.answer,
        abstained: Boolean(agentData.abstained),
        abstentionReason: agentData.abstentionReason,
        maxSimilarity:
          agentData.maxSimilarity ??
          normalizedCitations[0]?.relevanceScore ??
          (agentData.abstained ? 0.4 : 0.9),
        appliedThreshold: agentData.appliedThreshold ?? 0.78,
        citations: normalizedCitations,
        cached: Boolean(agentData.display?.cached),
        responseTimeMs: agentData.totalLatencyMs ?? 0,
        disclaimer:
          agentData.disclaimer ||
          'Trợ lý SmartWard AI hỗ trợ tra cứu và điền nháp tờ khai theo quy định hành chính.',
        suggestions: Array.isArray(agentData.suggestions) ? agentData.suggestions : undefined,
        alternativeProcedures: Array.isArray(agentData.alternativeProcedures)
          ? agentData.alternativeProcedures
          : undefined,
        hitlQueued: Boolean(agentData.hitlQueued),
        needsClarification: Boolean(agentData.needsClarification),
        agentSteps: Array.isArray(agentData.steps) ? agentData.steps : [],
        agentActionCards: Array.isArray(agentData.actionCards) ? agentData.actionCards : [],
        traceId: agentData.traceId,
        resolvedProcedureCode: resolvedCode,
        supportedFormType:
          agentData.supportedFormType !== undefined
            ? agentData.supportedFormType
            : resolveSupportedFormTypeLocal(resolvedCode),
        display: agentData.display,
      };
    }
  } catch (agentErr) {
    console.warn('POST /api/v1/agent/chat unavailable, falling back to /api/v1/rag/ask:', agentErr);
  }

  return askLegalRag(cleanQuery, topK, wardContext, conversationHistory);
};

/**
 * Direct Officer / Admin operational AI assistant call (POST /api/v1/agent/chat with JWT Bearer).
 */
export const askOfficerAgent = async (message: string, sessionId?: string): Promise<AgentChatResponse> => {
  const resp = await api.post<any>(
    '/agent/chat',
    { message: message.trim(), sessionId },
    { timeout: 12000 }
  );
  return (resp.data?.data ?? resp.data) as AgentChatResponse;
};
