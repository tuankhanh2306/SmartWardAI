/**
 * Verified Situation-Based Civil Status Guidance (M2-02) for Web & Mobile.
 * Pure TypeScript module with zero runtime or storage dependencies.
 * Statutory source review deadline: BEFORE 2027-03-01 (effective date of Luật Hộ tịch 03/2026/QH16).
 */

import {
  isSafetyBlockedReply,
  type BotReplyContextSignal,
  type ContextTurnResolution,
  type PostDecisionPresentation,
} from './chatContextFrame';

export const LOST_BIRTH_SOURCE_REVIEW_DEADLINE = '2027-03-01';

export interface VerifiedLegalSource {
  id: string;
  documentNumber: string;
  effectiveStatus: string;
  provisions: string;
  reviewBefore: string;
  scope: string;
}

export const LOST_BIRTH_LEGAL_SOURCES: VerifiedLegalSource[] = [
  {
    id: 'LHT-2014-K1D16',
    documentNumber: 'Luật Hộ tịch số 60/2014/QH13 (cần rà soát thay thế theo Luật Hộ tịch 03/2026/QH16 trước 01/03/2027)',
    effectiveStatus: 'Còn hiệu lực đến trước 01/03/2027',
    provisions: 'Điều 15, Khoản 1 Điều 16',
    reviewBefore: LOST_BIRTH_SOURCE_REVIEW_DEADLINE,
    scope: 'Đăng ký khai sinh (TTHC-HT-01, mã 1.001193); thay thế Giấy chứng sinh bằng văn bản người làm chứng hoặc giấy cam đoan.',
  },
  {
    id: 'LHT-2014-D63-64',
    documentNumber: 'Luật Hộ tịch số 60/2014/QH13 (rà soát trước 01/03/2027 theo Luật Hộ tịch 03/2026/QH16)',
    effectiveStatus: 'Còn hiệu lực đến trước 01/03/2027',
    provisions: 'Điều 63, Điều 64',
    reviewBefore: LOST_BIRTH_SOURCE_REVIEW_DEADLINE,
    scope: 'Cấp bản sao trích lục hộ tịch (TTHC-HT-04, mã 2.000635) khi còn Sổ hộ tịch hoặc tra cứu được trong Cơ sở dữ liệu hộ tịch điện tử.',
  },
  {
    id: 'ND-401-VBHN-BTP-1004884',
    documentNumber: 'Nghị định 123/2015/NĐ-CP / NĐ 07/2025/NĐ-CP / 401/VBHN-BTP & Cổng DVCQG (mã 1.004884)',
    effectiveStatus: 'Còn hiệu lực (rà soát trước 01/03/2027 cùng Luật Hộ tịch 03/2026/QH16)',
    provisions: 'Điều 24, Điều 25, Điều 26; Thủ tục 1.004884',
    reviewBefore: LOST_BIRTH_SOURCE_REVIEW_DEADLINE,
    scope: 'Đăng ký lại khai sinh (trước 01/01/2016, mất cả bản chính lẫn Sổ hộ tịch, người yêu cầu còn sống): thời hạn công bố 05 ngày làm việc, trường hợp phải xác minh thì không quá 25 ngày.',
  },
  {
    id: 'TT-22-2025-BYT',
    documentNumber: 'Thông tư 22/2025/TT-BYT (thay thế & bãi bỏ TT 27/2019/TT-BYT)',
    effectiveStatus: 'Có hiệu lực từ 01/10/2025',
    provisions: 'Điều 4, Phụ lục III',
    reviewBefore: LOST_BIRTH_SOURCE_REVIEW_DEADLINE,
    scope: 'Cấp lại Giấy chứng sinh tại cơ sở khám bệnh, chữa bệnh đã cấp lần đầu trong 03 ngày làm việc.',
  },
  {
    id: 'TT-281-2016-BTC',
    documentNumber: 'Thông tư 281/2016/TT-BTC & Thông tư 04/2020/TT-BTP',
    effectiveStatus: 'Còn hiệu lực phần mức phí 8.000đ/bản sao',
    provisions: 'Điều 4 Thông tư 281/2016/TT-BTC',
    reviewBefore: LOST_BIRTH_SOURCE_REVIEW_DEADLINE,
    scope: 'Mức phí khai thác, cấp bản sao trích lục hộ tịch là 8.000đ/bản sao.',
  },
];

export function resolveLostBirthCertificateScenario(
  resolution: ContextTurnResolution,
  reply?: BotReplyContextSignal | null
): PostDecisionPresentation | null {
  // Security & RBAC guardrails always take strict precedence over scenario guidance.
  if (isSafetyBlockedReply(reply)) {
    return null;
  }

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

  const {
    lostPaperKind,
    registrationYear,
    registrationPeriod,
    hasCivilRegistryBook,
    recordLookupUnavailable,
  } = frame.confirmedFacts;

  // Case 1: Mất bản sao Giấy khai sinh / Trích lục -> Thủ tục cấp bản sao (khi tra được dữ liệu / còn sổ)
  if (lostPaperKind === 'COPY') {
    return {
      displayTextOverride:
        'Trường hợp bạn bị **mất bản sao Giấy khai sinh / bản sao trích lục**, bạn **không cần làm thủ tục đăng ký lại** mà làm thủ tục **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã DVCQG `2.000635`) với điều kiện thông tin hộ tịch vẫn còn lưu trong Sổ hộ tịch hoặc tra cứu được trên Cơ sở dữ liệu hộ tịch điện tử.\n\n' +
        '• **Hồ sơ cần chuẩn bị:** Tờ khai cấp bản sao trích lục hộ tịch; xuất trình CCCD hoặc Căn cước điện tử (VNeID) / hộ chiếu còn giá trị.\n' +
        '• **Nơi nộp & thời hạn:** Nộp tại UBND cấp xã nơi đã đăng ký trước đây, UBND cấp xã nơi cư trú (nếu tra cứu được trên Cơ sở dữ liệu hộ tịch điện tử theo Điều 63 Luật Hộ tịch 2014) hoặc trực tuyến qua Cổng DVCQG. Giải quyết **ngay trong ngày làm việc** nếu dữ liệu đã có sẵn.\n' +
        '• **Lệ phí:** **8.000đ/bản sao** (Điều 4 Thông tư 281/2016/TT-BTC).\n' +
        '• **Căn cứ pháp lý:** Điều 63, Điều 64 Luật Hộ tịch 2014; Thông tư 04/2020/TT-BTP; Thông tư 281/2016/TT-BTC *(rà soát lại khi Luật Hộ tịch 03/2026/QH16 có hiệu lực từ 01/03/2027)*.',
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
        '*Lưu ý:* Nếu thực tế trước đây đã đăng ký khai sinh xong tại UBND rồi mà chỉ mất Giấy khai sinh, bạn nhắn lại giúp mình là **mất bản chính** để mình hướng dẫn đối chiếu bản sao hoặc đăng ký lại nhé.',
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
        '• **Lệ phí:** **Miễn lệ phí** khi đăng ký đúng hạn trong **60 ngày** kể từ ngày sinh; nếu đăng ký quá hạn hoặc cho người đã thành niên, bạn liên hệ trực tiếp bộ phận Tư pháp – Hộ tịch / UBND cấp xã để kiểm tra mức thu/miễn theo nghị quyết HĐND địa phương.\n' +
        '• **Căn cứ pháp lý:** Điều 15, Khoản 1 Điều 16 Luật Hộ tịch 2014; Thông tư 04/2020/TT-BTP.',
      overrideSuggestions: ['Đăng ký khai sinh', 'Mất giấy chứng sinh', 'Hỏi thủ tục khác'],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // Case 4: Mất bản chính Giấy khai sinh (hoặc đã có mốc năm đăng ký) -> Kiểm tra mốc 01/01/2016 và khả năng tra cứu Sổ hộ tịch
  if (lostPaperKind === 'ORIGINAL' || (!lostPaperKind && (registrationYear !== undefined || registrationPeriod !== undefined))) {
    const isFrom2016Onward =
      (registrationYear !== undefined && registrationYear >= 2016) ||
      registrationPeriod === 'FROM_2016_ONWARD';

    if (isFrom2016Onward) {
      const yearText = registrationYear ? `năm **${registrationYear}**` : '**từ ngày 01/01/2016 trở lại đây**';
      if (recordLookupUnavailable) {
        return {
          displayTextOverride:
            `Trường hợp đăng ký khai sinh ${yearText} nằm **ngoài điều kiện đăng ký lại** theo Điều 24 Nghị định 123/2015/NĐ-CP (hợp nhất tại 401/VBHN-BTP), vì mốc đăng ký lại chỉ áp dụng cho hồ sơ trước 01/01/2016.\n\n` +
            '• **Lưu ý quan trọng:** Việc xin **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã `2.000635`) vẫn **phụ thuộc vào việc cơ quan hộ tịch tra cứu được thông tin** trong Cơ sở dữ liệu hộ tịch điện tử hoặc Sổ hộ tịch gốc, nên hệ thống chưa thể khẳng định sẽ cấp được ngay khi dữ liệu chưa tra được.\n' +
            '• **Bước tiếp theo cần làm:** Bạn mang CCCD / Căn cước điện tử (VNeID) cùng các giấy tờ liên quan (nếu còn bản ảnh/giấy tờ cũ có ghi số đăng ký, ngày đăng ký) liên hệ trực tiếp **bộ phận Tư pháp – Hộ tịch tại UBND cấp xã nơi đã đăng ký trước đây** (hoặc TTPVHCC) để đối chiếu **Sổ hộ tịch giấy** và hỗ trợ đồng bộ dữ liệu lên hệ thống trước khi thực hiện thủ tục cấp bản sao trích lục (`8.000đ/bản sao`, Điều 4 Thông tư 281/2016/TT-BTC).',
          overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      return {
        displayTextOverride:
          `Trường hợp đăng ký khai sinh ${yearText} **không thuộc diện đăng ký lại** theo Điều 24 Nghị định 123/2015/NĐ-CP (hợp nhất tại 401/VBHN-BTP).\n\n` +
          '• **Hướng xử lý:** Bạn làm thủ tục **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã DVCQG `2.000635`), với điều kiện cơ quan hộ tịch **tra cứu được thông tin** của bạn trên Cơ sở dữ liệu hộ tịch điện tử hoặc trong Sổ hộ tịch tại UBND nơi đã đăng ký.\n' +
          '• **Hồ sơ & mức phí tham khảo:** Tờ khai cấp bản sao trích lục hộ tịch và xuất trình CCCD / Căn cước điện tử (VNeID); mức phí **8.000đ/bản sao** (Điều 4 Thông tư 281/2016/TT-BTC).\n' +
          '• **Nếu chưa tra được thông tin:** Bạn mang CCCD/VNeID liên hệ trực tiếp **bộ phận Tư pháp – Hộ tịch tại UBND nơi đã đăng ký** để kiểm tra Sổ hộ tịch giấy và cập nhật dữ liệu.',
        overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    if (registrationPeriod === 'UNKNOWN') {
      return {
        displayTextOverride:
          'Nếu bạn **không nhớ rõ năm đăng ký**, bạn mang CCCD / Căn cước điện tử (VNeID) cùng các giấy tờ cá nhân cũ có ghi thông tin ngày sinh, nơi sinh đến Bộ phận Tư pháp – Hộ tịch tại **UBND cấp xã nơi bạn nhớ đã đăng ký** hoặc **UBND cấp xã nơi đang thường trú** để tra cứu trên Cơ sở dữ liệu hộ tịch điện tử và Sổ hộ tịch:\n\n' +
          '• Nếu còn Sổ hộ tịch hoặc tra cứu được dữ liệu điện tử: làm **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, `2.000635`, phí **8.000đ/bản sao**).\n' +
          '• Nếu kết quả kiểm tra cho thấy đã đăng ký **trước 01/01/2016**, **cả bản chính lẫn Sổ hộ tịch đều mất** và người được khai sinh **còn sống**: xem xét thủ tục **Đăng ký lại khai sinh** (`1.004884`, Điều 24–26 `401/VBHN-BTP`; thời hạn giải quyết công bố là **05 ngày làm việc**, trường hợp phải xác minh thì **không quá 25 ngày**).',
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
            `Vì Giấy khai sinh đăng ký ${yearLabel} nhưng **Sổ hộ tịch vẫn còn lưu giữ**, trường hợp này **không đăng ký lại** (theo Điều 24 Nghị định 123/2015/NĐ-CP / 401/VBHN-BTP chỉ đăng ký lại khi mất cả Sổ hộ tịch và bản chính).\n\n` +
            '• **Thủ tục cần làm:** **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã DVCQG `2.000635`) khi đối chiếu khớp thông tin trong Sổ hộ tịch / Cơ sở dữ liệu hộ tịch điện tử.\n' +
            '• **Hồ sơ & mức phí:** Tờ khai cấp bản sao trích lục hộ tịch + xuất trình CCCD hoặc Căn cước điện tử (VNeID); giải quyết trong ngày làm việc khi tra cứu được dữ liệu; phí **8.000đ/bản sao** (Điều 63 Luật Hộ tịch 2014; Điều 4 Thông tư 281/2016/TT-BTC).',
          overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      if (hasCivilRegistryBook === false) {
        return {
          displayTextOverride:
            `Vì Giấy khai sinh đăng ký ${yearLabel} và **cả bản chính lẫn Sổ hộ tịch đều bị mất**, bạn đáp ứng nhóm điều kiện xem xét **Đăng ký lại khai sinh** (mã DVCQG \`1.004884\`, Điều 24 Nghị định 123/2015/NĐ-CP / 401/VBHN-BTP) nếu **người được khai sinh còn sống** tại thời điểm tiếp nhận hồ sơ.\n\n` +
            '• **Thẩm quyền tiếp nhận (Điều 25):** UBND cấp xã nơi đã đăng ký khai sinh trước đây hoặc UBND cấp xã nơi bạn đang thường trú.\n' +
            '• **Hồ sơ (Điều 26):** Tờ khai đăng ký lại khai sinh (có cam đoan); bản sao toàn bộ giấy tờ, tài liệu liên quan đến nội dung khai sinh; xuất trình CCCD hoặc Căn cước điện tử (VNeID).\n' +
            '• **Thời hạn công bố & cách áp dụng địa bàn:** Theo thủ tục **1.004884** trên Cổng DVCQG, thời hạn giải quyết là **05 ngày làm việc**; trường hợp phải xác minh thì thời hạn **không quá 25 ngày**. Vì cách áp dụng xác minh và mức lệ phí có thể khác nhau theo từng địa bàn, bạn liên hệ trực tiếp **bộ phận Tư pháp – Hộ tịch tại UBND cấp xã / TTPVHCC** để đối chiếu trước khi nộp.',
          overrideSuggestions: ['Hỏi thủ tục khác', 'Cấp bản sao trích lục hộ tịch'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      if (hasCivilRegistryBook === 'UNKNOWN') {
        return {
          displayTextOverride:
            `Với trường hợp mất bản chính đăng ký ${yearLabel} và **chưa rõ Sổ hộ tịch còn lưu hay không**, bước đầu tiên cần xác minh tại bộ phận hộ tịch:\n\n` +
            '1. **Bước 1 — Liên hệ bộ phận Tư pháp – Hộ tịch để kiểm tra Sổ hộ tịch:** Mang CCCD / Căn cước điện tử (VNeID) và bản sao giấy tờ cũ liên quan đến **UBND cấp xã nơi đã đăng ký khai sinh trước đây** hoặc **UBND cấp xã nơi bạn đang thường trú** để tra cứu Sổ hộ tịch gốc và Cơ sở dữ liệu hộ tịch điện tử (theo Điều 25 `401/VBHN-BTP`, nơi thường trú có thể gửi văn bản xác minh về nơi đã đăng ký cũ).\n' +
            '2. **Bước 2 — Điều kiện áp dụng sau khi có kết quả kiểm tra sổ:**\n' +
            '   • **Nếu còn Sổ hộ tịch hoặc tra cứu được dữ liệu điện tử:** Bạn không đăng ký lại mà làm **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã `2.000635`, phí **8.000đ/bản sao** theo Điều 63 Luật Hộ tịch 2014 và Thông tư 281/2016/TT-BTC).\n' +
            '   • **Nếu xác nhận cả bản chính và Sổ hộ tịch đều mất** và người được khai sinh **còn sống** lúc nộp hồ sơ: Bạn đủ điều kiện xem xét **Đăng ký lại khai sinh** (mã DVCQG `1.004884`, Điều 24–26 `401/VBHN-BTP`; thời hạn công bố là **05 ngày làm việc**, trường hợp phải xác minh thì **không quá 25 ngày**). Cách thức nộp, lệ phí và hồ sơ đối chiếu cụ thể tại địa bàn bạn xác nhận trực tiếp với bộ phận hộ tịch tiếp nhận.',
          overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Đăng ký khai sinh', 'Hỏi thủ tục khác'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      // Pre-2016 known, but Civil Registry Book status NOT YET asked/answered -> Ask ONLY civil registry book status
      return {
        displayTextOverride:
          `Giấy khai sinh bản chính đăng ký ${yearLabel} có hai hướng xử lý tùy theo tình trạng lưu trữ thông tin:\n\n` +
          '• **Xin bản sao trích lục** (`TTHC-HT-04`, mã `2.000635`, phí **8.000đ/bản sao**) nếu **Sổ hộ tịch** tại UBND hoặc **Cơ sở dữ liệu hộ tịch điện tử** vẫn còn lưu và tra cứu được thông tin (Điều 63 Luật Hộ tịch 2014).\n' +
          '• **Xét điều kiện Đăng ký lại khai sinh** (mã DVCQG `1.004884`, Điều 24 `401/VBHN-BTP`) khi **cả bản chính và Sổ hộ tịch đều bị mất** và người được khai sinh **còn sống** lúc nộp hồ sơ.\n\n' +
          '**Cho mình hỏi một thông tin để chốt hướng:** Hiện tại **Sổ hộ tịch tại UBND nơi đã đăng ký trước đây có còn lưu không**, hay bạn chưa rõ tình trạng sổ ạ?',
        overrideSuggestions: ['Không biết sổ còn không', 'Sổ hộ tịch vẫn còn', 'Sổ hộ tịch cũng mất rồi'],
        pendingQuestionSignal: 'CIVIL_REGISTRY_BOOK_STATUS',
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    // lostPaperKind === 'ORIGINAL' but registration year / period is NOT YET known -> Ask ONLY registration year
    return {
      displayTextOverride:
        'Khi bị **mất bản chính Giấy khai sinh**, điều kiện xin bản sao hay đăng ký lại phụ thuộc trước hết vào **thời điểm đã đăng ký**:\n\n' +
        '• **Đăng ký từ ngày 01/01/2016 trở lại đây:** Nằm ngoài điều kiện đăng ký lại theo Điều 24 `401/VBHN-BTP`; bạn làm thủ tục **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã `2.000635`, **8.000đ/bản sao**) khi bộ phận hộ tịch tra cứu được thông tin trong Sổ hộ tịch hoặc Cơ sở dữ liệu hộ tịch điện tử.\n' +
        '• **Đăng ký trước ngày 01/01/2016:** Nếu còn Sổ hộ tịch/dữ liệu tra cứu được thì xin bản sao; chỉ xét điều kiện **Đăng ký lại khai sinh** (`1.004884`, Điều 24 `401/VBHN-BTP`) khi **cả bản chính lẫn Sổ hộ tịch đều mất** và người được khai sinh **còn sống**.\n\n' +
        '**Cho mình hỏi:** Giấy khai sinh này được **đăng ký vào năm nào** (hoặc **trước hay từ năm 2016**) ạ?',
      overrideSuggestions: ['Trước năm 2016', 'Từ năm 2016 trở lại đây', 'Không nhớ rõ năm đăng ký'],
      pendingQuestionSignal: 'REGISTRATION_YEAR',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // Case 5: Initial turn ("mất giấy khai sinh" / chưa rõ loại giấy) -> Tóm tắt 4 phân biệt + điều kiện xin bản sao vs đăng ký lại, rồi hỏi 1 câu
  return {
    displayTextOverride:
      'Chào bạn, bị **mất giấy khai sinh** không phải lúc nào cũng phải làm lại từ đầu. Tùy loại giấy tờ thực tế, bạn xử lý theo từng trường hợp:\n\n' +
      '• **Xin cấp bản sao trích lục (`TTHC-HT-04`, mã `2.000635`, phí `8.000đ/bản sao`):** Nếu bạn **mất bản sao**, hoặc **mất bản chính nhưng Sổ hộ tịch / Cơ sở dữ liệu hộ tịch điện tử vẫn còn và tra cứu được thông tin** (trường hợp đăng ký từ **01/01/2016** trở lại đây cũng nằm ngoài diện đăng ký lại theo Điều 24).\n' +
      '• **Xét điều kiện đăng ký lại (`1.004884`, Điều 24 `401/VBHN-BTP`):** Chỉ áp dụng nếu đã đăng ký **trước ngày 01/01/2016**, **cả bản chính lẫn Sổ hộ tịch đều bị mất** và người được khai sinh **còn sống**.\n' +
      '• **Mất Giấy chứng sinh (chưa khai sinh):** Xin cấp lại tại cơ sở y tế đã sinh trong **03 ngày làm việc** (Điều 4 Thông tư 22/2025/TT-BYT) hoặc nộp văn bản người làm chứng / giấy cam đoan (Khoản 1 Điều 16 Luật Hộ tịch 2014).\n' +
      '• **Chưa từng đăng ký khai sinh:** Làm **Thủ tục đăng ký khai sinh** (`TTHC-HT-01`, mã `1.001193`).\n\n' +
      '**Cho mình hỏi:** Trường hợp của bạn là **mất bản chính**, **mất bản sao**, **mất Giấy chứng sinh**, hay **chưa từng đăng ký khai sinh** ạ?',
    overrideSuggestions: ['Mất bản chính', 'Mất bản sao', 'Mất giấy chứng sinh', 'Chưa từng đăng ký khai sinh'],
    pendingQuestionSignal: 'LOST_PAPER_KIND',
    preferredSectionId: null,
    scenarioMatched: true,
  };
}
