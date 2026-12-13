/**
 * Verified Situation-Based Civil Status Guidance (M2-02) for Web & Mobile.
 * Pure TypeScript module with zero runtime or storage dependencies.
 * Every legal rule below cites verified active Vietnamese statutory sources.
 */

import type {
  BotReplyContextSignal,
  ContextTurnResolution,
  PostDecisionPresentation,
} from './chatContextFrame';

export interface VerifiedLegalSource {
  id: string;
  documentNumber: string;
  effectiveStatus: string;
  provisions: string;
  scope: string;
}

export const LOST_BIRTH_LEGAL_SOURCES: VerifiedLegalSource[] = [
  {
    id: 'LHT-2014-K1D16',
    documentNumber: 'Luật Hộ tịch số 60/2014/QH13',
    effectiveStatus: 'Còn hiệu lực',
    provisions: 'Điều 15, Khoản 1 Điều 16',
    scope: 'Đăng ký khai sinh (TTHC-HT-01, mã 1.001193); thay thế Giấy chứng sinh bằng văn bản người làm chứng hoặc giấy cam đoan.',
  },
  {
    id: 'LHT-2014-D63-64',
    documentNumber: 'Luật Hộ tịch số 60/2014/QH13',
    effectiveStatus: 'Còn hiệu lực',
    provisions: 'Điều 63, Điều 64',
    scope: 'Cấp bản sao trích lục hộ tịch (TTHC-HT-04, mã 2.000635) từ Sổ hộ tịch / Cơ sở dữ liệu hộ tịch điện tử.',
  },
  {
    id: 'ND-401-VBHN-BTP',
    documentNumber: 'Nghị định 123/2015/NĐ-CP (sửa đổi bởi NĐ 07/2025/NĐ-CP, hợp nhất tại 401/VBHN-BTP ngày 22/01/2026)',
    effectiveStatus: 'Còn hiệu lực (NĐ 07/2025 hiệu lực từ 09/01/2025)',
    provisions: 'Điều 24, Điều 25, Điều 26',
    scope: 'Điều kiện, thẩm quyền, hồ sơ và thời hạn 05 ngày làm việc (kéo dài thêm tối đa 05 ngày nếu xác minh) cho Đăng ký lại khai sinh.',
  },
  {
    id: 'TT-22-2025-BYT',
    documentNumber: 'Thông tư 22/2025/TT-BYT (thay thế & bãi bỏ TT 27/2019/TT-BYT)',
    effectiveStatus: 'Có hiệu lực từ 01/10/2025',
    provisions: 'Điều 4, Phụ lục III',
    scope: 'Cấp lại Giấy chứng sinh tại cơ sở khám bệnh, chữa bệnh đã cấp lần đầu trong 03 ngày làm việc.',
  },
  {
    id: 'TT-281-2016-BTC',
    documentNumber: 'Thông tư 281/2016/TT-BTC & Thông tư 04/2020/TT-BTP',
    effectiveStatus: 'Còn hiệu lực phần mức phí 8.000đ/bản sao',
    provisions: 'Điều 4 Thông tư 281/2016/TT-BTC',
    scope: 'Mức phí khai thác, cấp bản sao trích lục hộ tịch là 8.000đ/bản sao.',
  },
];

export function resolveLostBirthCertificateScenario(
  resolution: ContextTurnResolution,
  _reply?: BotReplyContextSignal | null
): PostDecisionPresentation | null {
  const frame = resolution.nextFrame;
  if (frame.activeScenario !== 'LOST_BIRTH_CERTIFICATE') {
    return null;
  }

  // Keep explicit birthYear vs registrationYear guardrail if user typed "tôi sinh năm 2010" while asked for registration year.
  if (resolution.localClarification && frame.pendingQuestion === 'REGISTRATION_YEAR') {
    return {
      displayTextOverride: resolution.localClarification.answer,
      overrideSuggestions: resolution.localClarification.suggestions,
      pendingQuestionSignal: 'REGISTRATION_YEAR',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  const { lostPaperKind, registrationYear, registrationPeriod, hasCivilRegistryBook } = frame.confirmedFacts;

  // Case 1: Mất bản sao Giấy khai sinh / Trích lục -> Cấp bản sao trực tiếp
  if (lostPaperKind === 'COPY') {
    return {
      displayTextOverride:
        'Trường hợp bạn bị **mất bản sao Giấy khai sinh / bản sao trích lục**, bạn **không cần làm thủ tục đăng ký lại** mà chỉ cần làm thủ tục **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã DVCQG `2.000635`).\n\n' +
        '• **Hồ sơ cần chuẩn bị:** Tờ khai cấp bản sao trích lục hộ tịch; xuất trình CCCD hoặc Căn cước điện tử (VNeID) / hộ chiếu còn giá trị.\n' +
        '• **Nơi nộp & thời hạn:** Nộp tại UBND cấp xã nơi đã đăng ký trước đây, UBND cấp xã nơi cư trú (khi tra cứu được trên Cơ sở dữ liệu hộ tịch điện tử theo Điều 63 Luật Hộ tịch 2014) hoặc trực tuyến qua Cổng DVCQG. Giải quyết **ngay trong ngày làm việc**.\n' +
        '• **Lệ phí:** **8.000đ/bản sao** (Điều 4 Thông tư 281/2016/TT-BTC).\n' +
        '• **Căn cứ pháp lý:** Điều 63, Điều 64 Luật Hộ tịch 2014; Thông tư 04/2020/TT-BTP; Thông tư 281/2016/TT-BTC.',
      overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Đăng ký khai sinh', 'Hỏi thủ tục khác'],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // Case 2: Mất Giấy chứng sinh -> Cấp lại tại cơ sở y tế (TT 22/2025/TT-BYT) hoặc làm chứng/cam đoan (K1 Đ16 Luật Hộ tịch)
  if (lostPaperKind === 'BIRTH_CERTIFICATE') {
    return {
      displayTextOverride:
        'Trường hợp bị **mất Giấy chứng sinh** (thường gặp khi chưa đăng ký khai sinh cho trẻ), bạn có hai hướng xử lý đúng quy định hiện hành:\n\n' +
        '1. **Xin cấp lại Giấy chứng sinh tại cơ sở y tế đã sinh (khuyến nghị ưu tiên):** Đến trực tiếp **cơ sở khám bệnh, chữa bệnh nơi đã cấp Giấy chứng sinh lần đầu**, nộp Tờ khai đề nghị cấp lại Giấy chứng sinh (**Phụ lục III, Thông tư 22/2025/TT-BYT** — hiệu lực từ 01/10/2025, thay thế Thông tư 27/2019/TT-BYT) và xuất trình giấy tờ tùy thân có số định danh cá nhân hoặc hộ chiếu của người mẹ (kèm giấy ủy quyền hợp pháp nếu người khác nộp thay). Thời hạn cấp lại là **03 ngày làm việc**.\n' +
        '2. **Đăng ký khai sinh không có Giấy chứng sinh (`TTHC-HT-01`, mã `1.001193`):** Khi nộp hồ sơ tại UBND cấp xã, bạn nộp **văn bản của người làm chứng** xác nhận về việc sinh; nếu không có người làm chứng thì nộp **giấy cam đoan về việc sinh** (Khoản 1 Điều 16 Luật Hộ tịch 2014). Thời hạn giải quyết **01 ngày làm việc** (tối đa **05 ngày** nếu phải xác minh); miễn lệ phí khi đăng ký đúng hạn trong 60 ngày.\n\n' +
        '*Lưu ý:* Nếu thực tế trước đây đã đăng ký khai sinh xong tại UBND rồi mà chỉ mất Giấy khai sinh, bạn nhắn lại giúp mình là **mất bản chính** để mình hướng dẫn xin bản sao hoặc đăng ký lại nhé.',
      overrideSuggestions: ['Mất bản chính', 'Đăng ký khai sinh', 'Hỏi thủ tục khác'],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // Case 3: Chưa từng đăng ký khai sinh -> Đăng ký khai sinh (TTHC-HT-01)
  if (lostPaperKind === 'NEVER_REGISTERED') {
    return {
      displayTextOverride:
        'Nếu bạn hoặc người cần làm giấy tờ **chưa từng đăng ký khai sinh** tại cơ quan nhà nước thì **không làm thủ tục cấp bản sao hay đăng ký lại**, mà thực hiện **Thủ tục đăng ký khai sinh** (`TTHC-HT-01`, mã DVCQG `1.001193`).\n\n' +
        '• **Hồ sơ cần chuẩn bị:** Tờ khai đăng ký khai sinh; bản chính Giấy chứng sinh (nếu không có thì thay bằng văn bản của người làm chứng xác nhận việc sinh, hoặc giấy cam đoan về việc sinh nếu không có người làm chứng theo Khoản 1 Điều 16 Luật Hộ tịch 2014); xuất trình CCCD/VNeID và Giấy chứng nhận kết hôn của cha mẹ (nếu có).\n' +
        '• **Nơi nộp & thời hạn:** Nộp tại UBND cấp xã / Trung tâm Phục vụ hành chính công nơi cư trú của cha, mẹ (hoặc nơi người chưa đăng ký đang sinh sống). Giải quyết **01 ngày làm việc** (tối đa **05 ngày** nếu cần xác minh).\n' +
        '• **Lệ phí:** **Miễn lệ phí** khi đăng ký đúng hạn trong **60 ngày** kể từ ngày sinh; nếu đăng ký quá hạn hoặc cho người đã thành niên, mức thu/miễn áp dụng theo quy định của HĐND cấp tỉnh — bạn đối chiếu trực tiếp tại UBND cấp xã nơi nộp.\n' +
        '• **Căn cứ pháp lý:** Điều 15, Khoản 1 Điều 16 Luật Hộ tịch 2014; Thông tư 04/2020/TT-BTP.',
      overrideSuggestions: ['Đăng ký khai sinh', 'Mất giấy chứng sinh', 'Hỏi thủ tục khác'],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // Case 4: Mất bản chính Giấy khai sinh (hoặc đã có mốc năm đăng ký) -> Kiểm tra mốc 01/01/2016 và tình trạng Sổ hộ tịch
  if (lostPaperKind === 'ORIGINAL' || (!lostPaperKind && (registrationYear !== undefined || registrationPeriod !== undefined))) {
    const isFrom2016Onward =
      (registrationYear !== undefined && registrationYear >= 2016) ||
      registrationPeriod === 'FROM_2016_ONWARD';

    if (isFrom2016Onward) {
      const yearText = registrationYear ? `năm **${registrationYear}**` : '**từ ngày 01/01/2016 trở lại đây**';
      return {
        displayTextOverride:
          `Giấy khai sinh của bạn được đăng ký ${yearText} nên theo Điều 24 Nghị định 123/2015/NĐ-CP (hợp nhất tại 401/VBHN-BTP), trường hợp này **không thuộc diện đăng ký lại** vì dữ liệu đã được lưu trong Sổ hộ tịch và Cơ sở dữ liệu hộ tịch điện tử.\n\n` +
          '• **Thủ tục cần làm:** **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã DVCQG `2.000635`).\n' +
          '• **Hồ sơ:** Tờ khai cấp bản sao trích lục hộ tịch và xuất trình CCCD / Căn cước điện tử (VNeID).\n' +
          '• **Thời hạn & lệ phí:** Giải quyết **ngay trong ngày làm việc**; phí **8.000đ/bản sao** (Điều 63 Luật Hộ tịch 2014; Điều 4 Thông tư 281/2016/TT-BTC).',
        overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    if (registrationPeriod === 'UNKNOWN') {
      return {
        displayTextOverride:
          'Nếu bạn **không nhớ rõ năm đăng ký**, bạn mang CCCD / Căn cước điện tử (VNeID) cùng các giấy tờ cá nhân cũ có ghi thông tin ngày sinh, nơi sinh (học bạ, bằng tốt nghiệp, sổ hộ khẩu cũ nếu còn giữ) đến Bộ phận Tư pháp – Hộ tịch tại **UBND cấp xã nơi bạn nhớ đã đăng ký** hoặc **UBND cấp xã nơi đang thường trú**.\n\n' +
          '• Nếu tra cứu thấy còn dữ liệu trên Cơ sở dữ liệu hộ tịch điện tử hoặc còn Sổ hộ tịch: bạn xin **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, `2.000635`, phí **8.000đ/bản sao**, giải quyết trong ngày).\n' +
          '• Nếu kết quả xác minh cho thấy đã đăng ký **trước 01/01/2016**, **cả bản chính lẫn Sổ hộ tịch đều mất** và người được khai sinh **còn sống**: bạn làm thủ tục **Đăng ký lại khai sinh** (Điều 24–26 Nghị định 123/2015/NĐ-CP / 401/VBHN-BTP).',
        overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    const isPre2016 =
      (registrationYear !== undefined && registrationYear < 2016) ||
      registrationPeriod === 'BEFORE_2016';

    if (isPre2016) {
      const yearLabel = registrationYear ? `năm **${registrationYear}** (trước 01/01/2016)` : '**trước ngày 01/01/2016**';

      if (hasCivilRegistryBook === true) {
        return {
          displayTextOverride:
            `Vì Giấy khai sinh đăng ký ${yearLabel} nhưng **Sổ hộ tịch vẫn còn lưu giữ**, bạn **không cần đăng ký lại** (theo Điều 24 Nghị định 123/2015/NĐ-CP / 401/VBHN-BTP chỉ đăng ký lại khi mất cả Sổ hộ tịch và bản chính).\n\n` +
            '• **Thủ tục cần làm:** **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã DVCQG `2.000635`).\n' +
            '• **Hồ sơ:** Tờ khai cấp bản sao trích lục hộ tịch + xuất trình CCCD hoặc Căn cước điện tử (VNeID).\n' +
            '• **Thời hạn & lệ phí:** Giải quyết **ngay trong ngày làm việc**; phí **8.000đ/bản sao** (Điều 63 Luật Hộ tịch 2014; Điều 4 Thông tư 281/2016/TT-BTC).',
          overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      if (hasCivilRegistryBook === false) {
        return {
          displayTextOverride:
            `Vì Giấy khai sinh đăng ký ${yearLabel} và **cả bản chính lẫn Sổ hộ tịch đều bị mất**, bạn đủ điều kiện xem xét thủ tục **Đăng ký lại khai sinh** với điều kiện **người được khai sinh còn sống** tại thời điểm cơ quan hộ tịch tiếp nhận hồ sơ (Điều 24 Nghị định 123/2015/NĐ-CP, hợp nhất tại 401/VBHN-BTP).\n\n` +
            '• **Nơi nộp (Điều 25):** UBND cấp xã nơi đã đăng ký khai sinh trước đây hoặc UBND cấp xã nơi người yêu cầu thường trú (trường hợp nộp tại nơi thường trú, UBND sẽ gửi văn bản xác minh về nơi đăng ký cũ).\n' +
            '• **Hồ sơ cần chuẩn bị (Điều 26):** Tờ khai đăng ký lại khai sinh (có cam đoan đã đăng ký trước đây nhưng không giữ bản chính); bản sao toàn bộ hồ sơ, giấy tờ liên quan đến nội dung khai sinh; xuất trình CCCD hoặc Căn cước điện tử (VNeID).\n' +
            '• **Thời hạn giải quyết (Điều 26):** Trong vòng **05 ngày làm việc** (có thể kéo dài thêm không quá **05 ngày làm việc** nếu cần xác minh thêm). *Lưu ý:* Mức lệ phí đăng ký lại khai sinh trong nước áp dụng theo quy định của HĐND tỉnh tại địa bàn, bạn kiểm tra trực tiếp tại TTPVHCC khi nộp hồ sơ.',
          overrideSuggestions: ['Hỏi thủ tục khác', 'Cấp bản sao trích lục hộ tịch'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      if (hasCivilRegistryBook === 'UNKNOWN') {
        return {
          displayTextOverride:
            `Với trường hợp mất bản chính đăng ký ${yearLabel} và **chưa rõ Sổ hộ tịch còn lưu hay không**, bạn thực hiện theo 2 bước sau:\n\n` +
            '1. **Bước 1 — Kiểm tra, xác minh lưu trữ Sổ hộ tịch:** Mang CCCD / Căn cước điện tử (VNeID) và bản sao giấy tờ cũ liên quan (học bạ, bằng tốt nghiệp, sổ hộ khẩu cũ...) đến **UBND cấp xã nơi đã đăng ký khai sinh trước đây** hoặc **UBND cấp xã nơi bạn đang thường trú**. Theo Điều 25 Nghị định 123/2015/NĐ-CP (401/VBHN-BTP), nếu nộp tại nơi thường trú, công chức hộ tịch sẽ có văn bản đề nghị nơi đăng ký trước đây kiểm tra Sổ hộ tịch.\n' +
            '2. **Bước 2 — Chọn thủ tục theo kết quả kiểm tra sổ:**\n' +
            '   • **Nếu Sổ hộ tịch hoặc dữ liệu điện tử vẫn còn:** Bạn xin **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã `2.000635`) — giải quyết **ngay trong ngày làm việc**, phí **8.000đ/bản sao** (Điều 63 Luật Hộ tịch 2014; Điều 4 Thông tư 281/2016/TT-BTC).\n' +
            '   • **Nếu xác minh cả bản chính và Sổ hộ tịch đều mất** (và người được khai sinh **còn sống** lúc nộp hồ sơ): Bạn làm thủ tục **Đăng ký lại khai sinh** (Điều 24–26 401/VBHN-BTP), nộp Tờ khai có cam đoan + bản sao giấy tờ liên quan + xuất trình CCCD/VNeID; thời hạn **05 ngày làm việc** (tối đa thêm **05 ngày** nếu cần xác minh). *Lưu ý:* Mức lệ phí đăng ký lại trong nước áp dụng theo nghị quyết HĐND cấp tỉnh, bạn đối chiếu trực tiếp tại TTPVHCC.',
          overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Đăng ký khai sinh', 'Hỏi thủ tục khác'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      // Pre-2016 known, but Civil Registry Book status NOT YET asked/answered -> Ask ONLY civil registry book status
      return {
        displayTextOverride:
          `Giấy khai sinh bản chính đăng ký ${yearLabel} có hai hướng xử lý tùy theo tình trạng lưu trữ sổ:\n\n` +
          '• **Có thể xin bản sao ngay** (`TTHC-HT-04`, mã `2.000635`, **8.000đ/bản sao**, trong ngày) nếu **Sổ hộ tịch** tại UBND hoặc **Cơ sở dữ liệu hộ tịch điện tử** vẫn còn lưu thông tin (Điều 63 Luật Hộ tịch 2014).\n' +
          '• **Cần xét điều kiện Đăng ký lại khai sinh** (Điều 24 Nghị định 123/2015/NĐ-CP / 401/VBHN-BTP) khi **cả bản chính và Sổ hộ tịch đều bị mất** và người được khai sinh **còn sống** lúc nộp hồ sơ.\n\n' +
          '**Cho mình hỏi một thông tin để chốt thủ tục:** Hiện tại **Sổ hộ tịch tại UBND nơi đã đăng ký trước đây có còn lưu không**, hay bạn chưa rõ tình trạng sổ ạ?',
        overrideSuggestions: ['Không biết sổ còn không', 'Sổ hộ tịch vẫn còn', 'Sổ hộ tịch cũng mất rồi'],
        pendingQuestionSignal: 'CIVIL_REGISTRY_BOOK_STATUS',
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    // lostPaperKind === 'ORIGINAL' but registration year / period is NOT YET known -> Ask ONLY registration year
    return {
      displayTextOverride:
        'Khi bị **mất bản chính Giấy khai sinh**, việc xin bản sao hay phải xét điều kiện đăng ký lại phụ thuộc trước hết vào **thời điểm đã đăng ký**:\n\n' +
        '• **Có thể xin bản sao ngay** (`TTHC-HT-04`, mã `2.000635`, phí **8.000đ/bản sao**, trong ngày): áp dụng nếu đăng ký **từ ngày 01/01/2016 trở lại đây**, hoặc đăng ký trước đó nhưng Sổ hộ tịch / dữ liệu điện tử vẫn còn (Điều 63 Luật Hộ tịch 2014).\n' +
        '• **Cần kiểm tra điều kiện đăng ký lại** (Điều 24 Nghị định 123/2015/NĐ-CP / 401/VBHN-BTP): chỉ xét khi đăng ký **trước 01/01/2016**, mất cả bản chính lẫn Sổ hộ tịch và người được khai sinh còn sống.\n\n' +
        '**Cho mình hỏi:** Giấy khai sinh này được **đăng ký vào năm nào** (hoặc **trước hay từ năm 2016**) ạ?',
      overrideSuggestions: ['Trước năm 2016', 'Từ năm 2016 trở lại đây', 'Không nhớ rõ năm đăng ký'],
      pendingQuestionSignal: 'REGISTRATION_YEAR',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // Case 5: Initial turn ("mất giấy khai sinh" / chưa rõ loại giấy) -> Tóm tắt 4 phân biệt + 2 hướng, rồi hỏi 1 câu về loại giấy
  return {
    displayTextOverride:
      'Chào bạn, bị **mất giấy khai sinh** không phải lúc nào cũng phải làm lại từ đầu. Tùy loại giấy tờ thực tế, bạn xử lý theo đúng từng trường hợp:\n\n' +
      '• **Xin bản sao ngay (`TTHC-HT-04`, mã `2.000635`, phí `8.000đ/bản sao`):** Nếu bạn **mất bản sao**, hoặc **mất bản chính nhưng Sổ hộ tịch / dữ liệu điện tử vẫn còn** (bao gồm mọi trường hợp đăng ký từ **01/01/2016** trở lại đây theo Điều 63 Luật Hộ tịch 2014).\n' +
      '• **Xét điều kiện đăng ký lại (Điều 24 Nghị định 123/2015/NĐ-CP / 401/VBHN-BTP):** Chỉ áp dụng nếu đã đăng ký **trước ngày 01/01/2016**, **cả bản chính lẫn Sổ hộ tịch đều bị mất** và người được khai sinh **còn sống**.\n' +
      '• **Mất Giấy chứng sinh (chưa khai sinh):** Xin cấp lại tại cơ sở y tế đã sinh trong **03 ngày làm việc** (Điều 4 Thông tư 22/2025/TT-BYT) hoặc nộp văn bản người làm chứng / giấy cam đoan (Khoản 1 Điều 16 Luật Hộ tịch 2014).\n' +
      '• **Chưa từng đăng ký khai sinh:** Làm **Thủ tục đăng ký khai sinh** (`TTHC-HT-01`, mã `1.001193`).\n\n' +
      '**Cho mình hỏi:** Trường hợp của bạn là **mất bản chính**, **mất bản sao**, **mất Giấy chứng sinh**, hay **chưa từng đăng ký khai sinh** ạ?',
    overrideSuggestions: ['Mất bản chính', 'Mất bản sao', 'Mất giấy chứng sinh', 'Chưa từng đăng ký khai sinh'],
    pendingQuestionSignal: 'LOST_PAPER_KIND',
    preferredSectionId: null,
    scenarioMatched: true,
  };
}
