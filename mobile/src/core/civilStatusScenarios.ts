/**
 * Verified Situation-Based Civil Status Guidance (M2-02) for Web & Mobile:
 *   1. LOST_BIRTH_CERTIFICATE (chốt tại 1ed51f9)
 *   2. CIVIL_EXTRACT (Trích lục hộ tịch)
 *   3. MARRIAGE_SITUATION (Kết hôn & mất Giấy chứng nhận kết hôn)
 *   4. DEATH_REGISTRATION_SITUATION (Khai tử & mất Trích lục khai tử)
 *
 * Pure TypeScript module with zero runtime or storage dependencies.
 * Statutory source review deadline: BEFORE 2027-03-01 (effective date of Luật Hộ tịch 03/2026/QH16).
 */

import {
  isSafetyBlockedReply,
  type BotReplyContextSignal,
  type ContextTurnResolution,
  type PostDecisionPresentation,
} from './chatContextTypes';

export const LOST_BIRTH_SOURCE_REVIEW_DEADLINE = '2027-03-01';
export const CIVIL_STATUS_SOURCE_REVIEW_DEADLINE = '2027-03-01';

export type CivilStatusSourceGroup =
  | 'LOST_BIRTH_CERTIFICATE'
  | 'CIVIL_EXTRACT'
  | 'MARRIAGE_SITUATION'
  | 'DEATH_REGISTRATION_SITUATION';

export interface VerifiedLegalSource {
  id: string;
  group: CivilStatusSourceGroup;
  documentNumber: string;
  effectiveStatus: string;
  provisions: string;
  reviewBefore: string;
  scope: string;
  sourceUrl?: string;
}

export const CIVIL_STATUS_LEGAL_SOURCES: VerifiedLegalSource[] = [
  // --- Nhóm 1: Khai sinh / Mất giấy khai sinh ---
  {
    id: 'LHT-2014-K1D16',
    group: 'LOST_BIRTH_CERTIFICATE',
    documentNumber: 'Luật Hộ tịch số 60/2014/QH13 (rà soát trước 01/03/2027 theo Luật Hộ tịch 03/2026/QH16)',
    effectiveStatus: 'Còn hiệu lực đến trước 01/03/2027',
    provisions: 'Điều 15, Khoản 1 Điều 16',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope: 'Đăng ký khai sinh (TTHC-HT-01, mã 1.001193); thay thế Giấy chứng sinh bằng văn bản người làm chứng hoặc giấy cam đoan.',
  },
  {
    id: 'LHT-2014-D63-64',
    group: 'LOST_BIRTH_CERTIFICATE',
    documentNumber: 'Luật Hộ tịch số 60/2014/QH13 (rà soát trước 01/03/2027 theo Luật Hộ tịch 03/2026/QH16)',
    effectiveStatus: 'Còn hiệu lực đến trước 01/03/2027',
    provisions: 'Điều 63, Điều 64',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope: 'Cấp bản sao trích lục hộ tịch (TTHC-HT-04, mã 2.000635) khi còn Sổ hộ tịch hoặc tra cứu được trong Cơ sở dữ liệu hộ tịch điện tử.',
  },
  {
    id: 'ND-401-VBHN-BTP-1004884',
    group: 'LOST_BIRTH_CERTIFICATE',
    documentNumber: 'Nghị định 123/2015/NĐ-CP / NĐ 07/2025/NĐ-CP / 401/VBHN-BTP & Cổng DVCQG (mã 1.004884)',
    effectiveStatus: 'Còn hiệu lực (NĐ 07/2025 hiệu lực từ 09/01/2025; rà soát trước 01/03/2027)',
    provisions: 'Điều 24, Điều 25, Điều 26; Thủ tục 1.004884',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope: 'Đăng ký lại khai sinh (trước 01/01/2016, mất cả bản chính lẫn Sổ hộ tịch, người yêu cầu còn sống): thời hạn công bố 05 ngày làm việc, trường hợp phải xác minh thì không quá 25 ngày.',
  },
  {
    id: 'TT-22-2025-BYT',
    group: 'LOST_BIRTH_CERTIFICATE',
    documentNumber: 'Thông tư 22/2025/TT-BYT (thay thế & bãi bỏ TT 27/2019/TT-BYT)',
    effectiveStatus: 'Có hiệu lực từ 01/10/2025',
    provisions: 'Điều 4, Phụ lục III',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope: 'Cấp lại Giấy chứng sinh tại cơ sở khám bệnh, chữa bệnh đã cấp lần đầu trong 03 ngày làm việc.',
  },
  {
    id: 'TT-281-2016-BTC',
    group: 'LOST_BIRTH_CERTIFICATE',
    documentNumber: 'Thông tư 281/2016/TT-BTC & Thông tư 04/2020/TT-BTP',
    effectiveStatus: 'Còn hiệu lực phần mức phí 8.000đ/bản sao',
    provisions: 'Điều 4 Thông tư 281/2016/TT-BTC',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope: 'Mức phí khai thác, cấp bản sao trích lục hộ tịch là 8.000đ/bản sao.',
  },

  // --- Nhóm 2: Trích lục hộ tịch ---
  {
    id: 'EXTRACT-LHT-2014-D63-64',
    group: 'CIVIL_EXTRACT',
    documentNumber: 'Luật Hộ tịch số 60/2014/QH13 & Thông tư 04/2020/TT-BTP',
    effectiveStatus: 'Còn hiệu lực đến trước 01/03/2027',
    provisions: 'Điều 63, Điều 64 Luật Hộ tịch 2014; Điều 2 Thông tư 04/2020/TT-BTP',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope: 'Cá nhân có quyền yêu cầu cấp bản sao trích lục (TTHC-HT-04, 2.000635) không phụ thuộc nơi cư trú khi tra cứu được dữ liệu/Sổ hộ tịch; người thân đi xin thay cần văn bản ủy quyền hợp pháp.',
  },
  {
    id: 'EXTRACT-TT-281-2016-BTC',
    group: 'CIVIL_EXTRACT',
    documentNumber: 'Thông tư 281/2016/TT-BTC',
    effectiveStatus: 'Còn hiệu lực phần mức phí 8.000đ/bản sao',
    provisions: 'Điều 4',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope: 'Mức phí 8.000đ/bản sao trích lục sự kiện hộ tịch.',
  },

  // --- Nhóm 3: Kết hôn & Đăng ký lại kết hôn ---
  {
    id: 'MARRIAGE-LHT-HNGD-2014',
    group: 'MARRIAGE_SITUATION',
    documentNumber: 'Luật Hộ tịch 60/2014/QH13 & Luật Hôn nhân và Gia đình 2014',
    effectiveStatus: 'Còn hiệu lực (rà soát trước 01/03/2027 cùng Luật 03/2026/QH16)',
    provisions: 'Điều 17, Điều 18 Luật Hộ tịch 2014; Điều 8 Luật HNGĐ 2014',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope: 'Đăng ký kết hôn trong nước (TTHC-HT-02, 1.000894): Nam >= 20 tuổi, Nữ >= 18 tuổi, miễn lệ phí.',
  },
  {
    id: 'MARRIAGE-ND-07-2025-CP',
    group: 'MARRIAGE_SITUATION',
    documentNumber: 'Nghị định 07/2025/NĐ-CP (hợp nhất tại 401/VBHN-BTP)',
    effectiveStatus: 'Hiệu lực từ 09/01/2025',
    provisions: 'Khoản 10 Điều 2 NĐ 07/2025/NĐ-CP (bãi bỏ K1 Điều 10 NĐ 123/2015)',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope: 'Bãi bỏ yêu cầu tự nộp Giấy xác nhận tình trạng hôn nhân bản giấy khi đăng ký kết hôn trong nước; UBND tự tra cứu trên CSDL hộ tịch điện tử & CSDLQG về dân cư.',
  },
  {
    id: 'MARRIAGE-ND-401-D24-27',
    group: 'MARRIAGE_SITUATION',
    documentNumber: 'Nghị định 123/2015/NĐ-CP / NĐ 07/2025/NĐ-CP / 401/VBHN-BTP & Cổng DVCQG',
    effectiveStatus: 'Còn hiệu lực đến trước 01/03/2027',
    provisions: 'Điều 24, Điều 27',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope: 'Đăng ký lại kết hôn: trước 01/01/2016, mất cả bản chính & Sổ hộ tịch, cả hai vợ chồng còn sống; thời hạn 05 ngày làm việc, trường hợp phải xác minh thì không quá 25 ngày.',
  },

  // --- Nhóm 4: Khai tử, mất tại nhà, liên thông & Đăng ký lại khai tử ---
  {
    id: 'DEATH-LHT-2014-D32-34',
    group: 'DEATH_REGISTRATION_SITUATION',
    documentNumber: 'Luật Hộ tịch 60/2014/QH13 & Cổng DVCQG (mã TTHC 1.000656)',
    effectiveStatus: 'Còn hiệu lực đến trước 01/03/2027',
    provisions: 'Điều 32, Điều 33, Điều 34',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope:
      'Đăng ký khai tử cấp xã (mã DVCQG 1.000656, ánh xạ nội bộ TTHC-HT-13) trong thời hạn 15 ngày tại UBND nơi cư trú cuối cùng: miễn lệ phí khi đăng ký đúng hạn và với đối tượng thuộc diện miễn (người có công, hộ nghèo, người khuyết tật...); quá hạn/ngoài diện miễn áp dụng mức thu do địa phương (HĐND cấp tỉnh) quy định. Giải quyết trong ngày tiếp nhận; nhận hồ sơ sau 15 giờ chưa giải quyết được ngay thì trả kết quả vào ngày làm việc tiếp theo.',
    sourceUrl: 'https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=934',
  },
  {
    id: 'DEATH-ND-123-D4-TT04-D13',
    group: 'DEATH_REGISTRATION_SITUATION',
    documentNumber: 'Nghị định 123/2015/NĐ-CP (401/VBHN-BTP) & Thông tư 04/2020/TT-BTP',
    effectiveStatus: 'Còn hiệu lực đến trước 01/03/2027',
    provisions: 'Điểm đ Khoản 2 Điều 4 NĐ 123/2015; Điều 13 Thông tư 04/2020/TT-BTP',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope: 'Chết tại nhà / thiếu Giấy báo tử: UBND cấp xã nơi chết cấp Giấy báo tử hoặc xác minh qua giấy tờ chứng minh sự kiện chết và người làm chứng.',
  },
  {
    id: 'DEATH-ND-63-2024-CP',
    group: 'DEATH_REGISTRATION_SITUATION',
    documentNumber: 'Nghị định 63/2024/NĐ-CP (được sửa đổi, bổ sung bởi Nghị định 301/2026/NĐ-CP)',
    effectiveStatus: 'Nghị định 301/2026/NĐ-CP có hiệu lực từ 01/09/2026 (sửa đổi NĐ 63/2024/NĐ-CP); rà soát trước 01/03/2027',
    provisions: 'Liên thông điện tử: Đăng ký khai tử – Xóa đăng ký thường trú – Giải quyết mai táng phí, tử tuất',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope:
      'Nộp 1 lần trực tuyến qua Cổng DVCQG / VNeID; hệ thống tự động điền và tái sử dụng dữ liệu số (không yêu cầu nộp lại bản giấy đã số hóa, không bắt buộc ký số trên biểu mẫu điện tử tương tác), trả kết quả từng thủ tục ngay khi hoàn thành; đăng ký khai tử liên thông giải quyết trong 24 giờ (không quá 03 ngày làm việc nếu cần xác minh).',
    sourceUrl: 'https://chinhphu.vn/?classid=1&docid=219043&orggroupid=2&pageid=27160',
  },
  {
    id: 'DEATH-ND-401-D24-28',
    group: 'DEATH_REGISTRATION_SITUATION',
    documentNumber: 'Nghị định 123/2015/NĐ-CP / 401/VBHN-BTP & Cổng DVCQG',
    effectiveStatus: 'Còn hiệu lực đến trước 01/03/2027',
    provisions: 'Điều 24, Điều 28',
    reviewBefore: CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
    scope: 'Đăng ký lại khai tử (trước 01/01/2016, mất cả bản chính & Sổ hộ tịch): 05 ngày làm việc, trường hợp cần xác minh thì không quá 10 ngày làm việc.',
  },
];

export const LOST_BIRTH_LEGAL_SOURCES: VerifiedLegalSource[] = CIVIL_STATUS_LEGAL_SOURCES.filter(
  (src) => src.group === 'LOST_BIRTH_CERTIFICATE'
);

function resolveLostBirthScenarioInternal(resolution: ContextTurnResolution): PostDecisionPresentation {
  const frame = resolution.nextFrame;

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

function resolveCivilExtractScenario(resolution: ContextTurnResolution): PostDecisionPresentation {
  const { extractEventKind, isRequestingForOther, recordLookupUnavailable } =
    resolution.nextFrame.confirmedFacts;

  if (recordLookupUnavailable) {
    return {
      displayTextOverride:
        'Nếu hệ thống **chưa tra cứu được dữ liệu hộ tịch điện tử**, thủ tục **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã `2.000635`) **chưa thể cấp ngay** vì cơ quan hộ tịch phải đối chiếu đúng bản ghi gốc.\n\n' +
        '• **Bước tiếp theo cần làm:** Bạn mang CCCD / Căn cước điện tử (VNeID) cùng các giấy tờ cũ liên quan (bản chụp, giấy tờ có ghi số/năm đăng ký) liên hệ trực tiếp **bộ phận Tư pháp – Hộ tịch tại UBND cấp xã nơi đã đăng ký sự kiện hộ tịch trước đây** để kiểm tra **Sổ hộ tịch giấy** và hỗ trợ đồng bộ dữ liệu điện tử.\n' +
        '• **Nếu xác nhận mất cả Sổ hộ tịch lẫn bản chính** và sự kiện đã đăng ký **trước 01/01/2016**: bạn mới xem xét sang thủ tục **Đăng ký lại** theo Điều 24 `401/VBHN-BTP` (đăng ký từ `01/01/2016` trở lại đây nằm ngoài diện đăng ký lại).\n' +
        '• *Lưu ý nguồn:* Các quy định trích lục theo Luật Hộ tịch 60/2014/QH13 cần rà soát lại trước `01/03/2027` khi Luật Hộ tịch `03/2026/QH16` có hiệu lực.',
      overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  const isDamagedExtract =
    /(hư hỏng|hu hong|rách|rach|mốc|moc|nhòe|nhoe|chữ mờ|chu mo|mờ chữ|mo chu|không đọc được|khong doc duoc)/i.test(
      resolution.outboundQuery || ''
    );

  if (isDamagedExtract && !recordLookupUnavailable && !isRequestingForOther) {
    return {
      displayTextOverride:
        'Trường hợp **bản sao / trích lục hộ tịch bị hư hỏng, rách, mốc hoặc mờ chữ**, bạn **KHÔNG bắt buộc phải đăng ký lại hộ tịch từ đầu** nếu **Sổ hộ tịch** tại UBND hoặc **Cơ sở dữ liệu hộ tịch điện tử** vẫn còn lưu thông tin:\n\n' +
        '• **Hướng xử lý thông thường:** Làm thủ tục **Cấp bản sao Trích lục hộ tịch** (`TTHC-HT-04`, mã DVCQG `2.000635`, phí **8.000đ/bản sao** theo Điều 4 Thông tư `281/2016/TT-BTC`) để được cấp bản sao mới rõ nét khi tra cứu được bản ghi.\n' +
        '• **Chỉ xét Điều 24 `401/VBHN-BTP` (Đăng ký lại):** Khi sự kiện đã đăng ký **trước `01/01/2016`** VÀ **cả bản chính lẫn Sổ hộ tịch đều bị mất / không thể tra cứu được thông tin**.\n\n' +
        '**Cho mình hỏi một thông tin:** Bản trích lục bị hư hỏng là giấy tờ **khai sinh**, **kết hôn** hay **khai tử**, và UBND nơi đã đăng ký có còn lưu thông tin trên sổ/hệ thống không ạ?',
      overrideSuggestions: ['Trích lục khai sinh', 'Trích lục kết hôn', 'Chưa tra được dữ liệu trên hệ thống'],
      pendingQuestionSignal: 'EXTRACT_EVENT_OR_RECORD_STATUS',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (isRequestingForOther) {
    return {
      displayTextOverride:
        'Theo **Điều 63 Luật Hộ tịch 2014**, chính cá nhân có sự kiện hộ tịch là người có quyền yêu cầu **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã `2.000635`); **người thân không mặc nhiên tự đi xin thay** nếu không có **văn bản ủy quyền hợp pháp**.\n\n' +
        '• **Hồ sơ khi đi xin trích lục hộ người thân:**\n' +
        '  1. Tờ khai cấp bản sao trích lục hộ tịch.\n' +
        '  2. **Văn bản ủy quyền hợp pháp** của người có sự kiện hộ tịch (được công chứng, chứng thực theo quy định; trường hợp ủy quyền cho người thân ruột thịt như cha, mẹ, con, vợ, chồng, ông, bà, anh/chị/em ruột theo Điều 2 Thông tư 04/2020/TT-BTP, bạn xuất trình giấy tờ chứng minh quan hệ để bộ phận Tư pháp – Hộ tịch địa phương kiểm tra áp dụng miễn chứng thực chữ ký nếu đủ điều kiện).\n' +
        '  3. Xuất trình CCCD / Căn cước điện tử (VNeID) của người được ủy quyền.\n' +
        '• **Điều kiện & mức phí:** Phụ thuộc Sổ hộ tịch hoặc CSDL hộ tịch điện tử còn lưu và tra cứu được thông tin; phí **8.000đ/bản sao** (Điều 4 Thông tư 281/2016/TT-BTC). Nếu chưa chắc UBND địa bàn yêu cầu chứng thực văn bản ủy quyền thế nào, bạn liên hệ trước bộ phận Tư pháp – Hộ tịch nơi tiếp nhận.',
      overrideSuggestions: ['Chưa tra được dữ liệu trên hệ thống', 'Hỏi thủ tục khác'],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (extractEventKind) {
    const eventLabel =
      extractEventKind === 'BIRTH'
        ? 'khai sinh'
        : extractEventKind === 'MARRIAGE'
          ? 'kết hôn'
          : 'khai tử';
    return {
      displayTextOverride:
        `Để xin **bản sao Trích lục ${eventLabel}** (\`TTHC-HT-04\`, mã DVCQG \`2.000635\`), bạn thực hiện theo điều kiện tại **Điều 63, 64 Luật Hộ tịch 2014** và **Thông tư 04/2020/TT-BTP**:\n\n` +
        '• **Điều kiện áp dụng:** Chỉ cấp được bản sao trích lục khi Sổ hộ tịch vẫn còn lưu hoặc cơ quan hộ tịch **tra cứu được thông tin** trên Cơ sở dữ liệu hộ tịch điện tử *(lưu ý phân biệt: nếu bạn còn giữ bản chính và chỉ cần sao y nhiều bản, bạn làm Chứng thực bản sao từ bản chính `TTHC-CT-01`)*.\n' +
        '• **Hồ sơ:** Tờ khai cấp bản sao trích lục hộ tịch + xuất trình CCCD hoặc Căn cước điện tử (VNeID); nếu người khác đi xin thay cần thêm **văn bản ủy quyền hợp pháp**.\n' +
        '• **Nơi nộp & lệ phí:** Nộp tại UBND cấp xã nơi đã đăng ký trước đây, UBND cấp xã nơi cư trú (nếu tra cứu được dữ liệu điện tử) hoặc trực tuyến qua Cổng DVCQG. Giải quyết trong ngày làm việc khi dữ liệu đầy đủ; phí **8.000đ/bản sao** (Điều 4 Thông tư 281/2016/TT-BTC).\n' +
        '• *Lưu ý:* Nếu **chưa tra được dữ liệu** và đã đăng ký trước `01/01/2016`, bạn cần kiểm tra Sổ hộ tịch giấy tại UBND nơi đã đăng ký cũ.',
      overrideSuggestions: ['Xin trích lục hộ người thân', 'Chưa tra được dữ liệu trên hệ thống', 'Hỏi thủ tục khác'],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  return {
    displayTextOverride:
      'Để xin **Cấp bản sao Trích lục hộ tịch** (`TTHC-HT-04`, mã DVCQG `2.000635`), bạn lưu ý hai điều kiện quan trọng theo **Điều 63, 64 Luật Hộ tịch 2014**:\n\n' +
      '• **Xin bản sao trích lục chỉ thực hiện được khi Sổ hộ tịch còn lưu hoặc tra cứu được dữ liệu** trên Cơ sở dữ liệu hộ tịch điện tử (mức phí **8.000đ/bản sao** theo Điều 4 Thông tư 281/2016/TT-BTC; nộp tại UBND nơi đã đăng ký, UBND nơi cư trú hoặc Cổng DVCQG). *Nếu còn bản chính và chỉ cần photo sao y, bạn dùng thủ tục Chứng thực bản sao (`TTHC-CT-01`); nếu người thân xin thay cần văn bản ủy quyền hợp pháp.*\n' +
      '• **Nếu dữ liệu chưa tra được và mất cả bản chính:** Cần kiểm tra lại Sổ hộ tịch giấy tại UBND nơi đã đăng ký cũ trước khi xem xét đăng ký lại (chỉ áp dụng nếu đăng ký trước `01/01/2016`).\n\n' +
      '**Cho mình hỏi một thông tin:** Bạn đang cần xin **trích lục khai sinh / kết hôn / khai tử**, **xin hộ người thân**, hay gặp tình trạng **chưa tra được dữ liệu** ạ?',
    overrideSuggestions: [
      'Trích lục khai sinh',
      'Trích lục kết hôn',
      'Xin trích lục hộ mẹ',
      'Chưa tra được dữ liệu trên hệ thống',
    ],
    pendingQuestionSignal: 'EXTRACT_EVENT_OR_RECORD_STATUS',
    preferredSectionId: null,
    scenarioMatched: true,
  };
}

function resolveMarriageScenario(resolution: ContextTurnResolution): PostDecisionPresentation {
  const frame = resolution.nextFrame;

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
    marriageSituation,
    lostPaperKind,
    registrationYear,
    registrationPeriod,
    hasCivilRegistryBook,
    bothSpousesAlive,
    recordLookupUnavailable,
  } = frame.confirmedFacts;

  if (marriageSituation === 'FOREIGN_ELEMENT') {
    return {
      displayTextOverride:
        'Trường hợp kết hôn hoặc mất Giấy chứng nhận kết hôn **có yếu tố nước ngoài** không áp dụng quy trình cấp trong nước (`TTHC-HT-02`), mà thuộc thẩm quyền và thành phần hồ sơ riêng *(ví dụ `TTHC-HT-09`, mã `2.000513` đối với đăng ký lại kết hôn có yếu tố nước ngoài)*.\n\n' +
        '• **Bước tiếp theo:** Bạn chuẩn bị giấy tờ tùy thân (CCCD/Hộ chiếu), giấy tờ chứng minh tình trạng hôn nhân từ nước ngoài đã hợp pháp hóa lãnh sự & dịch công chứng (nếu đăng ký mới) và liên hệ trực tiếp **bộ phận Tư pháp – Hộ tịch tại UBND cấp xã / cấp có thẩm quyền theo phân cấp địa bàn** để được rà soát đúng bộ hồ sơ và lệ phí theo HĐND tỉnh.',
      overrideSuggestions: ['Hỏi thủ tục khác'],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (marriageSituation === 'FIRST_TIME_DOMESTIC') {
    return {
      displayTextOverride:
        'Khi **đăng ký kết hôn trong nước** (`TTHC-HT-02`, mã DVCQG `1.000894`), kể cả trường hợp hai bên **khác tỉnh / khác quê**, quy định hiện hành theo **Nghị định 07/2025/NĐ-CP** (có hiệu lực từ `09/01/2025`, khoản 10 Điều 2 bãi bỏ khoản 1 Điều 10 Nghị định 123/2015/NĐ-CP) đã **bỏ yêu cầu bắt buộc tự nộp Giấy xác nhận tình trạng hôn nhân (giấy độc thân) bản giấy**.\n\n' +
        '• **Cơ chế xử lý:** Bộ phận Tư pháp – Hộ tịch nơi tiếp nhận sẽ trực tiếp **tra cứu thông tin tình trạng hôn nhân** của cả hai bên trên Cơ sở dữ liệu hộ tịch điện tử và Cơ sở dữ liệu quốc gia về dân cư.\n' +
        '• **Điều kiện & hồ sơ cơ bản (Điều 17, 18 Luật Hộ tịch 2014; Điều 8 Luật HNGĐ 2014):** Nam từ đủ 20 tuổi, Nữ từ đủ 18 tuổi; nộp Tờ khai đăng ký kết hôn (`TK-KH`), hai bên có mặt ký Sổ hộ tịch, xuất trình CCCD/Căn cước điện tử (VNeID); **miễn lệ phí (0đ)** cho công dân trong nước.\n' +
        '• **Lưu ý ngoại lệ nếu chưa tra được dữ liệu điện tử:** Nếu thông tin cư trú/hôn nhân trước đây chưa đồng bộ trên hệ thống, UBND nơi tiếp nhận sẽ hướng dẫn phối hợp xác minh hoặc đối chiếu bổ sung — bạn liên hệ trực tiếp bộ phận hộ tịch nơi dự định nộp để kiểm tra nhanh tình trạng dữ liệu trước khi đi.',
      overrideSuggestions: ['Từng ly hôn muốn kết hôn lại', 'Mất Giấy chứng nhận kết hôn', 'Hỏi thủ tục khác'],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (marriageSituation === 'PREVIOUSLY_MARRIED') {
    return {
      displayTextOverride:
        'Nếu một hoặc hai bên **đã từng ly hôn** (hoặc người vợ/chồng trước đã mất) và nay muốn đăng ký kết hôn lại (`TTHC-HT-02`, mã `1.000894`):\n\n' +
        '• Theo **Nghị định 07/2025/NĐ-CP**, UBND nơi tiếp nhận sẽ **tra cứu tình trạng hôn nhân trên Cơ sở dữ liệu hộ tịch điện tử / CSDLQG về dân cư** thay cho việc bắt buộc nộp giấy độc thân bản giấy.\n' +
        '• **Tuy nhiên**, bạn cần chuẩn bị sẵn **Bản sao Trích lục bản án / Quyết định ly hôn đã có hiệu lực pháp luật** (hoặc Trích lục ghi chú ly hôn / Trích lục khai tử của vợ, chồng cũ nếu góa) để xuất trình/nộp đối chiếu trong trường hợp dữ liệu điện tử chưa cập nhật hoặc bản án ly hôn ở nước ngoài/trước năm 2016.\n' +
        '• **Điều kiện & lệ phí:** Nam >= 20 tuổi, Nữ >= 18 tuổi (Điều 8 Luật HNGĐ 2014); **miễn lệ phí** cho công dân trong nước; rà soát quy định trước `01/03/2027` theo Luật Hộ tịch `03/2026/QH16`.',
      overrideSuggestions: ['Mất Giấy chứng nhận kết hôn', 'Hỏi thủ tục khác'],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // Case: Mất Giấy chứng nhận kết hôn -> phân biệt bản sao vs bản chính, mốc 01/01/2016, Sổ hộ tịch, và điều kiện cả hai còn sống (K3 Đ24 & Đ27)
  if (marriageSituation === 'LOST_CERTIFICATE') {
    if (lostPaperKind === 'COPY') {
      return {
        displayTextOverride:
          'Nếu bạn chỉ **mất bản sao Trích lục kết hôn**, bạn **không phải đăng ký lại** mà làm thủ tục **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã `2.000635`) với điều kiện Sổ hộ tịch hoặc CSDL hộ tịch điện tử vẫn còn lưu và tra cứu được thông tin.\n\n' +
          '• **Hồ sơ & mức phí:** Tờ khai cấp bản sao trích lục hộ tịch + xuất trình CCCD/VNeID; phí **8.000đ/bản sao** (Điều 4 Thông tư 281/2016/TT-BTC).',
        overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    const isFrom2016Onward =
      (registrationYear !== undefined && registrationYear >= 2016) ||
      registrationPeriod === 'FROM_2016_ONWARD';

    if (isFrom2016Onward) {
      const yearText = registrationYear ? `năm **${registrationYear}**` : '**từ ngày 01/01/2016 trở lại đây**';
      if (recordLookupUnavailable) {
        return {
          displayTextOverride:
            `Việc đăng ký kết hôn ${yearText} nằm **ngoài điều kiện đăng ký lại kết hôn** theo Điều 24 Nghị định 123/2015/NĐ-CP (hợp nhất tại 401/VBHN-BTP), vì chỉ hồ sơ đăng ký **trước 01/01/2016** mới được xét đăng ký lại.\n\n` +
            '• **Lưu ý quan trọng:** Thủ tục **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, `2.000635`) vẫn **phụ thuộc vào việc tra cứu được thông tin** trên CSDL hộ tịch điện tử hoặc Sổ hộ tịch gốc, nên chưa thể khẳng định sẽ cấp bản sao ngay khi dữ liệu chưa tra được.\n' +
            '• **Bước tiếp theo cần làm:** Vợ hoặc chồng mang CCCD/VNeID cùng giấy tờ cũ liên quan (giấy khai sinh của con, ảnh chụp giấy kết hôn cũ nếu có) đến trực tiếp **bộ phận Tư pháp – Hộ tịch tại UBND cấp xã nơi đã đăng ký kết hôn** để kiểm tra **Sổ hộ tịch giấy** và hỗ trợ đồng bộ dữ liệu trước khi xin bản sao (`8.000đ/bản sao`).',
          overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      return {
        displayTextOverride:
          `Vì việc kết hôn được đăng ký ${yearText}, trường hợp này **nằm ngoài diện đăng ký lại** theo Điều 24 Nghị định 123/2015/NĐ-CP (401/VBHN-BTP).\n\n` +
          '• **Hướng xử lý:** Bạn làm thủ tục **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã `2.000635`, mức phí **8.000đ/bản sao**) nếu cơ quan hộ tịch **tra cứu được thông tin** trên CSDL hộ tịch điện tử hoặc Sổ hộ tịch gốc.\n' +
          '• **Nếu chưa tra được trên hệ thống:** Mang CCCD/VNeID liên hệ bộ phận Tư pháp – Hộ tịch tại UBND nơi đã đăng ký kết hôn để rà Sổ hộ tịch giấy và cập nhật dữ liệu.',
        overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    if (registrationPeriod === 'UNKNOWN') {
      return {
        displayTextOverride:
          'Nếu **không nhớ rõ năm đăng ký kết hôn**, hai vợ chồng mang CCCD/VNeID cùng giấy tờ có ghi thông tin kết hôn (như Giấy khai sinh của con, hộ khẩu cũ) tới **bộ phận Tư pháp – Hộ tịch UBND cấp xã nơi nhớ đã đăng ký** hoặc **UBND nơi thường trú** để tra cứu CSDL hộ tịch điện tử và Sổ hộ tịch gốc:\n\n' +
          '• Còn Sổ hộ tịch / tra được dữ liệu → xin **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, `8.000đ/bản sao`).\n' +
          '• Đăng ký **trước 01/01/2016**, mất cả bản chính lẫn Sổ hộ tịch và **cả hai vợ chồng đều còn sống** → xem xét **Đăng ký lại kết hôn** (Điều 24, Điều 27 `401/VBHN-BTP`; **`05 ngày làm việc`**, trường hợp phải xác minh thì **`không quá 25 ngày`**).',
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
            `Vì đăng ký kết hôn ${yearLabel} nhưng **Sổ hộ tịch vẫn còn lưu giữ**, hai vợ chồng **không cần đăng ký lại** (Điều 24 \`401/VBHN-BTP\`). Bạn làm **Cấp bản sao trích lục hộ tịch** (\`TTHC-HT-04\`, mã \`2.000635\`, phí **8.000đ/bản sao**) khi đối chiếu khớp thông tin trong Sổ hộ tịch / CSDL hộ tịch điện tử.`,
          overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      if (hasCivilRegistryBook === false) {
        if (bothSpousesAlive === false) {
          return {
            displayTextOverride:
              `Dù đăng ký ${yearLabel} và mất cả bản chính lẫn Sổ hộ tịch, theo **Khoản 3 Điều 24 Nghị định 123/2015/NĐ-CP (\`401/VBHN-BTP\`)**, việc **đăng ký lại kết hôn chỉ thực hiện nếu cả hai vợ chồng đều còn sống** tại thời điểm tiếp nhận hồ sơ.\n\n` +
              '• **Bước tiếp theo:** Vì một bên đã mất, trường hợp này **không đủ điều kiện đăng ký lại kết hôn** theo thủ tục hành chính thông thường. Bạn mang các giấy tờ nhân thân liên quan liên hệ trực tiếp **bộ phận Tư pháp – Hộ tịch tại UBND cấp xã** để được hướng dẫn xác nhận sự kiện hộ tịch hoặc thủ tục phù hợp theo quy định.',
            overrideSuggestions: ['Hỏi thủ tục khác'],
            pendingQuestionSignal: null,
            preferredSectionId: null,
            scenarioMatched: true,
          };
        }

        if (bothSpousesAlive === true) {
          return {
            displayTextOverride:
              `Với trường hợp kết hôn ${yearLabel}, **mất cả bản chính lẫn Sổ hộ tịch** và **cả hai vợ chồng đều còn sống**, hai bạn đáp ứng nhóm điều kiện xem xét **Đăng ký lại kết hôn** (Điều 24, Điều 27 Nghị định 123/2015/NĐ-CP / \`401/VBHN-BTP\`).\n\n` +
              '• **Hồ sơ (Khoản 1 Điều 27):** Tờ khai đăng ký lại kết hôn; bản sao Giấy chứng nhận kết hôn cũ (nếu còn) hoặc bản sao giấy tờ cá nhân có thông tin quan hệ vợ chồng (như Giấy khai sinh của con...); xuất trình CCCD/VNeID và giấy tờ cư trú nếu nộp tại UBND không phải nơi đã đăng ký cũ.\n' +
              '• **Thời hạn công bố (Cổng DVCQG / Điều 27):** **05 ngày làm việc**; trường hợp phức tạp phải xác minh nơi đăng ký cũ thì thời hạn **không quá 25 ngày**.\n' +
              '• **Lưu ý địa bàn:** Mức lệ phí và quy trình xác minh thực tế có thể khác nhau theo từng địa bàn, bạn liên hệ trực tiếp **bộ phận Tư pháp – Hộ tịch tại UBND cấp xã / TTPVHCC** để đối chiếu trước khi nộp *(lưu ý mã `TTHC-HT-09` trong danh mục chỉ dành cho trường hợp có yếu tố nước ngoài)*.',
            overrideSuggestions: ['Hỏi thủ tục khác', 'Cấp bản sao trích lục hộ tịch'],
            pendingQuestionSignal: null,
            preferredSectionId: null,
            scenarioMatched: true,
          };
        }

        return {
          displayTextOverride:
            `Trường hợp kết hôn ${yearLabel} và **mất cả bản chính lẫn Sổ hộ tịch**, theo **Khoản 3 Điều 24 Nghị định 123/2015/NĐ-CP (\`401/VBHN-BTP\`)**, một điều kiện bắt buộc để **Đăng ký lại kết hôn** là **cả hai vợ chồng đều phải còn sống** tại thời điểm cơ quan hộ tịch tiếp nhận hồ sơ.\n\n` +
            '**Cho mình hỏi một thông tin để chốt hướng:** Hiện tại **cả hai vợ chồng đều còn sống** hay có một bên đã mất rồi ạ?',
          overrideSuggestions: ['Cả hai vợ chồng đều còn sống', 'Một bên đã mất'],
          pendingQuestionSignal: 'MARRIAGE_BOTH_ALIVE_STATUS',
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      if (hasCivilRegistryBook === 'UNKNOWN') {
        return {
          displayTextOverride:
            `Với mất bản chính Giấy chứng nhận kết hôn ${yearLabel} và **chưa rõ Sổ hộ tịch còn lưu không**, bạn kiểm tra theo 2 bước:\n\n` +
            '1. **Bước 1 — Liên hệ bộ phận Tư pháp – Hộ tịch để kiểm tra Sổ hộ tịch:** Mang CCCD/VNeID và giấy tờ liên quan (Giấy khai sinh của con, sổ cũ...) tới UBND cấp xã nơi đã đăng ký trước đây hoặc UBND nơi đang thường trú để rà Sổ hộ tịch và CSDL hộ tịch điện tử.\n' +
            '2. **Bước 2 — Điều kiện áp dụng sau khi kiểm tra:**\n' +
            '   • **Nếu còn Sổ hộ tịch / tra được dữ liệu:** Làm **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã `2.000635`, **8.000đ/bản sao**).\n' +
            '   • **Nếu mất cả bản chính lẫn Sổ hộ tịch** và **cả hai vợ chồng còn sống**: Đủ điều kiện xem xét **Đăng ký lại kết hôn** (Điều 24, Điều 27 `401/VBHN-BTP`; thời hạn công bố **05 ngày làm việc**, trường hợp phải xác minh thì **không quá 25 ngày**). Cách thức nộp và lệ phí cụ thể xác nhận trực tiếp với bộ phận hộ tịch tiếp nhận.',
          overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      return {
        displayTextOverride:
          `Giấy chứng nhận kết hôn bản chính đăng ký ${yearLabel} có hai hướng xử lý tùy tình trạng Sổ hộ tịch:\n\n` +
          '• **Xin bản sao trích lục** (`TTHC-HT-04`, `8.000đ/bản sao`) nếu Sổ hộ tịch hoặc CSDL hộ tịch điện tử vẫn còn và tra cứu được thông tin.\n' +
          '• **Xét điều kiện Đăng ký lại kết hôn** (Điều 24, Điều 27 `401/VBHN-BTP`; **`05 ngày làm việc`**, xác minh **`không quá 25 ngày`**) nếu mất cả bản chính lẫn Sổ hộ tịch và **cả hai vợ chồng đều còn sống**.\n\n' +
          '**Cho mình hỏi:** Hiện tại **Sổ hộ tịch tại UBND nơi đã đăng ký kết hôn trước đây có còn lưu không**, hay bạn chưa rõ ạ?',
        overrideSuggestions: ['Không biết sổ còn không', 'Sổ hộ tịch vẫn còn', 'Sổ hộ tịch cũng mất rồi'],
        pendingQuestionSignal: 'CIVIL_REGISTRY_BOOK_STATUS',
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    return {
      displayTextOverride:
        'Khi bị **mất Giấy chứng nhận kết hôn**, điều kiện xin bản sao hay xét đăng ký lại phụ thuộc vào **năm đã đăng ký**:\n\n' +
        '• **Đăng ký từ ngày 01/01/2016 trở lại đây:** Nằm ngoài điều kiện đăng ký lại (Điều 24 `401/VBHN-BTP`); bạn làm **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, `8.000đ/bản sao`) khi cơ quan hộ tịch **tra cứu được thông tin** trên CSDL điện tử hoặc Sổ hộ tịch.\n' +
        '• **Đăng ký trước ngày 01/01/2016:** Nếu còn sổ vẫn xin bản sao; chỉ xét **Đăng ký lại kết hôn** khi mất cả bản chính lẫn Sổ hộ tịch và **cả hai vợ chồng đều còn sống**.\n\n' +
        '**Cho mình hỏi:** Hai vợ chồng đã **đăng ký kết hôn vào năm nào** (hoặc **trước hay từ năm 2016**) ạ?',
      overrideSuggestions: ['Trước năm 2016', 'Từ năm 2016 trở lại đây', 'Không nhớ rõ năm đăng ký'],
      pendingQuestionSignal: 'REGISTRATION_YEAR',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  return {
    displayTextOverride:
      'Mình hỗ trợ bạn kiểm tra đúng quy định hiện hành cho thủ tục **Kết hôn** (đã cập nhật **Nghị định 07/2025/NĐ-CP** bãi bỏ yêu cầu tự nộp giấy độc thân bản giấy khi tra cứu được CSDL điện tử, rà soát lại trước `01/03/2027` theo Luật Hộ tịch `03/2026/QH16`).\n\n' +
      '**Cho mình hỏi một thông tin:** Bạn đang hỏi về **đăng ký kết hôn lần đầu trong nước**, **từng ly hôn muốn kết hôn lại**, **mất Giấy chứng nhận kết hôn**, hay **có yếu tố nước ngoài** ạ?',
    overrideSuggestions: [
      'Đăng ký kết hôn lần đầu trong nước',
      'Từng ly hôn muốn kết hôn lại',
      'Mất Giấy chứng nhận kết hôn',
      'Kết hôn có yếu tố nước ngoài',
    ],
    pendingQuestionSignal: 'MARRIAGE_SITUATION_KIND',
    preferredSectionId: null,
    scenarioMatched: true,
  };
}

function resolveDeathRegistrationScenario(resolution: ContextTurnResolution): PostDecisionPresentation {
  const frame = resolution.nextFrame;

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
    deathSituation,
    lostPaperKind,
    registrationYear,
    registrationPeriod,
    hasCivilRegistryBook,
    recordLookupUnavailable,
  } = frame.confirmedFacts;

  if (deathSituation === 'DISAMBIGUATE_LOST_DOC') {
    return {
      displayTextOverride:
        'Câu hỏi của bạn vừa nhắc đến **người đã mất**, vừa nhắc đến **mất giấy tờ / thủ tục liên quan** — hiện có **02 hướng xử lý hoàn toàn khác nhau**:\n\n' +
        '• **1. Nhóm Khai tử / Trích lục khai tử (`1.000656` / `2.000635`):** Nếu gia đình cần **đăng ký khai tử**, **cấp lại / xin bản sao Trích lục khai tử** do bị thất lạc, hoặc làm liên thông mai táng phí (`NĐ 301/2026`).\n' +
        '• **2. Nhóm giấy tờ tùy thân, chứng thực hoặc di sản / đất đai của người đã mất:** Nếu cần xử lý **di sản thừa kế** (`TTHC-CT-04/07/08`), **sang tên biến động đất đai** (`TTHC-DC-01`) hoặc giấy tờ đứng tên người đã mất *(không phải làm khai tử mới)*.\n\n' +
        '**Cho mình hỏi để hướng dẫn đúng cửa:** Bạn đang cần **xin lại Trích lục / đăng ký khai tử**, hay cần **xử lý giấy tờ cá nhân / tài sản thừa kế** của người đã mất ạ?',
      overrideSuggestions: [
        'Mất trích lục khai tử đã đăng ký trước đây',
        'Người nhà mới mất tại nhà chưa có giấy báo tử',
        'Xử lý văn bản phân chia di sản hoặc sang tên đất',
      ],
      pendingQuestionSignal: 'DEATH_SITUATION_KIND',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (deathSituation === 'FOREIGN_ELEMENT') {
    return {
      displayTextOverride:
        'Trường hợp **đăng ký khai tử hoặc đăng ký lại khai tử có yếu tố nước ngoài / khu vực biên giới** áp dụng quy định riêng *(như `TTHC-HT-03` mã `1.004827` hoặc `TTHC-HT-10` mã `2.000497`)*, không dùng quy trình khai tử trong nước `TTHC-HT-13`.\n\n' +
        '• **Bước tiếp theo:** Bạn chuẩn bị giấy tờ tùy thân, giấy tờ chứng minh sự kiện chết do cơ quan có thẩm quyền nước ngoài/y tế cấp (đã hợp pháp hóa lãnh sự & dịch công chứng nếu từ nước ngoài) và liên hệ trực tiếp **bộ phận Tư pháp – Hộ tịch tại UBND cấp xã / cấp có thẩm quyền địa bàn** để được hướng dẫn cụ thể.',
      overrideSuggestions: ['Hỏi thủ tục khác'],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (deathSituation === 'WITH_NOTICE') {
    return {
      displayTextOverride:
        'Trường hợp người thân đã **có Giấy báo tử do cơ sở y tế (hoặc cơ quan có thẩm quyền) cấp**, bạn thực hiện **Đăng ký khai tử** (mã DVCQG `1.000656`, ánh xạ nội bộ `TTHC-HT-13` — https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=934):\n\n' +
        '• **Thời hạn đi khai tử & cơ quan giải quyết (Điều 32, 33 Luật Hộ tịch 2014):** Trong vòng **15 ngày** kể từ ngày có người chết tại **UBND cấp xã nơi cư trú cuối cùng** của người đã mất (rà soát quy định trước `01/03/2027` theo Luật Hộ tịch `03/2026/QH16`).\n' +
        '• **Hồ sơ (Điều 34):** Tờ khai đăng ký khai tử; bản chính Giấy báo tử; xuất trình CCCD của người đi khai tử (và giấy tờ nhân thân/nơi cư trú cuối cùng của người mất để đối chiếu).\n' +
        '• **Thời gian trả kết quả:** Giải quyết **ngay trong ngày tiếp nhận** hồ sơ hợp lệ; trường hợp nhận hồ sơ **sau 15 giờ** mà chưa giải quyết được ngay thì **trả kết quả vào ngày làm việc tiếp theo**.\n' +
        '• **Lệ phí:** **Miễn lệ phí** đối với trường hợp đăng ký **đúng hạn** (trong 15 ngày) và các đối tượng thuộc diện miễn (người có công với cách mạng, hộ nghèo, người khuyết tật...); nếu đăng ký **quá hạn / ngoài diện miễn**, mức thu do **địa phương (HĐND cấp tỉnh/thành phố) quy định** *(chưa xác minh mức cụ thể tại địa bàn — vui lòng kiểm tra tại bộ phận Tư pháp – Hộ tịch / TTPVHCC)*.\n' +
        '• *Mẹo tiết kiệm thời gian:* Nếu muốn giải quyết đồng thời xóa thường trú và trợ cấp mai táng/tử tuất, bạn có thể chọn nộp trực tuyến theo **liên thông điện tử (Nghị định 63/2024/NĐ-CP được sửa đổi bởi Nghị định 301/2026/NĐ-CP, hiệu lực từ `01/09/2026`)** trên Cổng DVCQG / VNeID.',
      overrideSuggestions: [
        'Làm liên thông khai tử, xóa thường trú, mai táng phí',
        'Khai tử quá hạn có mất phí không?',
        'Mất tại nhà chưa có Giấy báo tử',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (deathSituation === 'AT_HOME_NO_NOTICE') {
    return {
      displayTextOverride:
        'Trường hợp người thân **mất tại nhà (do già yếu, bệnh tật) hoặc mất đã lâu nên chưa có Giấy báo tử của bệnh viện**, pháp luật vẫn có cơ chế xử lý hợp lệ trong thủ tục **Đăng ký khai tử** (mã DVCQG `1.000656`, ánh xạ nội bộ `TTHC-HT-13` — https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=934):\n\n' +
        '• **Nếu mới mất tại nhà (Điểm đ Khoản 2 Điều 4 Nghị định 123/2015/NĐ-CP / `401/VBHN-BTP`):** **UBND cấp xã nơi người đó chết có trách nhiệm cấp Giấy báo tử** thay thế giấy báo tử bệnh viện để gia đình làm đăng ký khai tử tại UBND nơi cư trú cuối cùng của người mất.\n' +
        '• **Nếu mất tại nhà đã lâu hoặc không còn giấy y tế (Điều 13 Thông tư 04/2020/TT-BTP):** Gia đình cung cấp **giấy tờ, tài liệu, chứng cứ chứng minh sự kiện chết** (giấy tờ tùy thân/hộ khẩu cũ của người mất, hồ sơ quản lý, giấy xác nhận của chính quyền cơ sở/công an xã hoặc giấy mai táng/hỏa táng) kết hợp **lấy lời khai người làm chứng** để UBND cấp xã kiểm tra, xác minh thực tế.\n' +
        '• **Thời gian trả kết quả & lệ phí:** Khi đủ căn cứ hợp lệ, hồ sơ giải quyết **ngay trong ngày tiếp nhận** (nếu nhận **sau 15 giờ** mà chưa xử lý được ngay thì **trả kết quả vào ngày làm việc tiếp theo**). **Miễn lệ phí** khi đăng ký **đúng hạn** (trong 15 ngày) hoặc thuộc diện miễn; trường hợp **quá hạn / ngoài diện miễn** áp dụng mức thu theo **quy định của địa phương (HĐND cấp tỉnh)**. Cách thức lập biên bản xác minh/mẫu lời khai làm chứng áp dụng theo hướng dẫn trực tiếp của **bộ phận Tư pháp – Hộ tịch UBND cấp xã nơi tiếp nhận** *(rà soát trước `01/03/2027` theo Luật Hộ tịch `03/2026/QH16`)*.',
      overrideSuggestions: [
        'Khai tử quá hạn có mất phí không?',
        'Làm liên thông khai tử, xóa thường trú, mai táng phí',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (deathSituation === 'LATE_REGISTRATION_FEE') {
    return {
      displayTextOverride:
        'Về **lệ phí khi đăng ký khai tử quá hạn** (theo thủ tục **Đăng ký khai tử** cấp xã mã DVCQG `1.000656`, ánh xạ nội bộ `TTHC-HT-13` — https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=934):\n\n' +
        '• **Khi nào được miễn lệ phí:** Pháp luật **miễn lệ phí** đối với trường hợp đăng ký khai tử **đúng thời hạn** (trong vòng **15 ngày** kể từ ngày có người chết) và một số **đối tượng thuộc diện miễn** (người thuộc gia đình có công với cách mạng, hộ nghèo, người khuyết tật... theo quy định ưu đãi).\n' +
        '• **Khi đăng ký khai tử quá hạn (quá 15 ngày) và không thuộc diện miễn:** Người đi khai tử **có thể phải nộp lệ phí** theo **mức thu do địa phương (HĐND cấp tỉnh/thành phố) quy định** *(chưa xác minh mức thu cụ thể tại từng địa bàn — bạn kiểm tra trực tiếp với bộ phận Tư pháp – Hộ tịch / TTPVHCC cấp xã hoặc Cổng DVC địa phương trước khi nộp)*.\n' +
        '• **Thời gian trả kết quả & giấy tờ kèm theo:** Khi đủ hồ sơ hợp lệ, UBND cấp xã giải quyết **ngay trong ngày tiếp nhận**; nếu tiếp nhận **sau 15 giờ** mà chưa giải quyết được ngay thì **trả kết quả vào ngày làm việc tiếp theo**. Nếu mất đã lâu và không còn Giấy báo tử của bệnh viện, bạn chuẩn bị thêm tài liệu chứng minh sự kiện chết và người làm chứng để xác minh theo Điều 13 Thông tư 04/2020/TT-BTP *(rà soát quy định trước `01/03/2027` theo Luật Hộ tịch `03/2026/QH16`)*.',
      overrideSuggestions: [
        'Mất tại nhà chưa có Giấy báo tử',
        'Làm liên thông khai tử, xóa thường trú, mai táng phí',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (deathSituation === 'INTERCONNECTED_ONLINE') {
    return {
      displayTextOverride:
        'Theo **Nghị định 63/2024/NĐ-CP được sửa đổi, bổ sung bởi Nghị định 301/2026/NĐ-CP** (hiệu lực từ **`01/09/2026`** — https://chinhphu.vn/?classid=1&docid=219043&orggroupid=2&pageid=27160), bạn có thể nộp **1 lần trực tuyến** trên **Cổng Dịch vụ công Quốc gia (`dichvucong.gov.vn`)** hoặc **VNeID** cho nhóm thủ tục **liên thông điện tử về khai tử** *(rà soát trước `01/03/2027` theo Luật Hộ tịch `03/2026/QH16`)*:\n\n' +
        '• **Nhóm thủ tục liên thông phối hợp giải quyết (tùy đối tượng thụ hưởng):**\n' +
        '  1. **Đăng ký khai tử + Xóa đăng ký thường trú** (Công an cấp xã xóa thường trú sau khi nhận kết quả khai tử điện tử).\n' +
        '  2. Kết hợp (tùy diện hưởng): **Giải quyết trợ cấp tuất, trợ cấp mai táng** (qua cơ quan **Bảo hiểm xã hội**), **mai táng phí đối với người có công**, hoặc **hỗ trợ chi phí mai táng đối với đối tượng bảo trợ xã hội** (hệ thống tự động luân chuyển hồ sơ điện tử tới cơ quan **Nội vụ / Y tế / BHXH** có thẩm quyền).\n' +
        '• **Quy định giấy tờ & thao tác điện tử theo NĐ 301/2026/NĐ-CP:**\n' +
        '  - Kê khai 1 lần trên **Tờ khai điện tử tích hợp**; thông tin có sẵn trên CSDLQG về dân cư/hộ tịch/bảo hiểm được **tự động điền** và **không yêu cầu nộp lại bản giấy** cho dữ liệu đã số hóa, **không bắt buộc người dân ký số trên biểu mẫu điện tử tương tác** khi nộp qua VNeID/DVCQG.\n' +
        '  - **Giấy báo tử:** Ưu tiên dùng **Giấy báo tử điện tử có ký số** chia sẻ từ cơ sở khám, chữa bệnh; nếu chưa có bản điện tử thì đính kèm bản chụp/scan Giấy báo tử hoặc giấy tờ thay thế hợp lệ (+ giấy tờ chứng minh quyền hưởng mai táng phí/tử tuất nếu dữ liệu chưa đồng bộ).\n' +
        '• **Trả kết quả từng phần & lệ phí:** Cơ quan có thẩm quyền **trả ngay kết quả sau khi hoàn thành từng thủ tục thành phần** (không phải chờ xong toàn bộ chuỗi); đăng ký khai tử liên thông giải quyết trong **24 giờ** kể từ khi hệ thống hộ tịch điện tử nhận đủ hồ sơ hợp lệ (**không quá 03 ngày làm việc** nếu cần xác minh). Phần đăng ký khai tử **miễn lệ phí khi đúng hạn** (trong 15 ngày) hoặc thuộc diện miễn; quá hạn/ngoài diện miễn áp dụng theo quy định địa phương.',
      overrideSuggestions: [
        'Mất tại nhà chưa có Giấy báo tử',
        'Khai tử quá hạn có mất phí không?',
        'Có Giấy báo tử bệnh viện',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // Case: Mất Trích lục khai tử -> Điều 24 & Điều 28 (KHÁC khai sinh/kết hôn: 05 ngày làm việc, xác minh KHÔNG QUÁ 10 NGÀY LÀM VIỆC)
  if (deathSituation === 'LOST_EXTRACT') {
    if (lostPaperKind === 'COPY') {
      return {
        displayTextOverride:
          'Nếu bạn chỉ **mất bản sao Trích lục khai tử**, bạn **không cần đăng ký lại** mà làm thủ tục **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã `2.000635`) với điều kiện Sổ hộ tịch hoặc CSDL hộ tịch điện tử vẫn còn lưu và tra cứu được thông tin; mức phí **8.000đ/bản sao** (Điều 4 Thông tư 281/2016/TT-BTC).',
        overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    const isFrom2016Onward =
      (registrationYear !== undefined && registrationYear >= 2016) ||
      registrationPeriod === 'FROM_2016_ONWARD';

    if (isFrom2016Onward) {
      const yearText = registrationYear ? `năm **${registrationYear}**` : '**từ ngày 01/01/2016 trở lại đây**';
      if (recordLookupUnavailable) {
        return {
          displayTextOverride:
            `Việc khai tử đã đăng ký ${yearText} nằm **ngoài điều kiện đăng ký lại** theo Điều 24 Nghị định 123/2015/NĐ-CP (\`401/VBHN-BTP\`), vì chỉ hồ sơ đăng ký **trước 01/01/2016** mới được xem xét đăng ký lại.\n\n` +
            '• **Lưu ý quan trọng:** Việc xin **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, `2.000635`) vẫn **phụ thuộc vào khả năng tra cứu thông tin** trên CSDL hộ tịch điện tử hoặc Sổ hộ tịch gốc, nên chưa thể khẳng định cấp được ngay khi dữ liệu chưa tra được.\n' +
            '• **Bước tiếp theo:** Người có quyền/ủy quyền hợp pháp mang CCCD/VNeID cùng giấy tờ liên quan tới **bộ phận Tư pháp – Hộ tịch tại UBND cấp xã nơi đã đăng ký khai tử** để kiểm tra Sổ hộ tịch giấy và đồng bộ dữ liệu trước khi xin bản sao (`8.000đ/bản sao`).',
          overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      return {
        displayTextOverride:
          `Việc khai tử đăng ký ${yearText} **nằm ngoài diện đăng ký lại** theo Điều 24 Nghị định 123/2015/NĐ-CP (\`401/VBHN-BTP\`).\n\n` +
          '• **Hướng xử lý:** Bạn làm thủ tục **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, `2.000635`, phí **8.000đ/bản sao**) khi bộ phận hộ tịch **tra cứu được thông tin** trên CSDL hộ tịch điện tử hoặc Sổ hộ tịch gốc (nếu chưa tra được trên hệ thống, liên hệ UBND nơi đã đăng ký để kiểm tra Sổ hộ tịch giấy).',
        overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    if (registrationPeriod === 'UNKNOWN') {
      return {
        displayTextOverride:
          'Nếu **không nhớ rõ năm đăng ký khai tử**, bạn mang CCCD/VNeID và giấy tờ cũ liên quan tới **bộ phận Tư pháp – Hộ tịch UBND cấp xã nơi nhớ đã đăng ký** hoặc nơi cư trú để kiểm tra Sổ hộ tịch và CSDL điện tử:\n\n' +
          '• Nếu còn sổ / tra được dữ liệu → xin **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, `8.000đ/bản sao`).\n' +
          '• Nếu đăng ký **trước 01/01/2016** và mất cả bản chính lẫn Sổ hộ tịch → xem xét **Đăng ký lại khai tử** (Điều 24, Điều 28 `401/VBHN-BTP`; thời hạn giải quyết **05 ngày làm việc**, trường hợp cần xác minh thì **không quá 10 ngày làm việc**).',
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
            `Vì việc khai tử đăng ký ${yearLabel} nhưng **Sổ hộ tịch vẫn còn lưu giữ**, trường hợp này **không đăng ký lại** (Điều 24 \`401/VBHN-BTP\`). Bạn làm **Cấp bản sao trích lục hộ tịch** (\`TTHC-HT-04\`, mã \`2.000635\`, phí **8.000đ/bản sao**) khi đối chiếu khớp thông tin trong Sổ hộ tịch / CSDL hộ tịch điện tử.`,
          overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      if (hasCivilRegistryBook === false) {
        return {
          displayTextOverride:
            `Vì việc khai tử đăng ký ${yearLabel} và **cả bản chính lẫn Sổ hộ tịch đều bị mất**, người thân/người có quyền liên quan có thể làm **Đăng ký lại khai tử** theo **Điều 24 và Điều 28 Nghị định 123/2015/NĐ-CP (\`401/VBHN-BTP\`)**:\n\n` +
            '• **Hồ sơ (Điều 28):** Tờ khai đăng ký lại khai tử; bản sao giấy tờ, tài liệu chứng minh sự kiện chết (giấy tờ y tế, xác nhận chính quyền/cơ quan quản lý trước đây...); xuất trình CCCD/VNeID.\n' +
            '• **Thời hạn giải quyết (Điều 28):** **05 ngày làm việc**; trường hợp phải xác minh thêm thông tin thì thời hạn giải quyết **không quá 10 ngày làm việc** *(khác mốc 25 ngày của khai sinh/kết hôn)*.\n' +
            '• **Lưu ý địa bàn:** Cách thức xác minh cụ thể và lệ phí theo HĐND tỉnh bạn xác nhận trực tiếp tại **bộ phận Tư pháp – Hộ tịch UBND cấp xã** nơi tiếp nhận *(lưu ý mã `TTHC-HT-10` trong danh mục chỉ áp dụng cho trường hợp có yếu tố nước ngoài)*.',
          overrideSuggestions: ['Hỏi thủ tục khác', 'Cấp bản sao trích lục hộ tịch'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      if (hasCivilRegistryBook === 'UNKNOWN') {
        return {
          displayTextOverride:
            `Với trường hợp mất Trích lục khai tử đăng ký ${yearLabel} và **chưa rõ Sổ hộ tịch còn lưu không**, bạn thực hiện theo 2 bước:\n\n` +
            '1. **Bước 1 — Liên hệ bộ phận Tư pháp – Hộ tịch để kiểm tra Sổ hộ tịch:** Mang CCCD/VNeID và giấy tờ liên quan tới **UBND cấp xã nơi đã đăng ký khai tử trước đây** hoặc nơi cư trú để kiểm tra Sổ hộ tịch gốc và CSDL hộ tịch điện tử.\n' +
            '2. **Bước 2 — Điều kiện áp dụng sau kiểm tra:**\n' +
            '   • **Nếu còn Sổ hộ tịch / tra được dữ liệu:** Làm **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, mã `2.000635`, phí **8.000đ/bản sao**).\n' +
            '   • **Nếu xác nhận mất cả bản chính lẫn Sổ hộ tịch:** Xem xét **Đăng ký lại khai tử** (Điều 24, Điều 28 `401/VBHN-BTP`); thời hạn giải quyết **05 ngày làm việc**, trường hợp cần xác minh thì **không quá 10 ngày làm việc**. Lệ phí và hồ sơ đối chiếu tại địa bàn bạn xác nhận trực tiếp tại bộ phận hộ tịch tiếp nhận.',
          overrideSuggestions: ['Cấp bản sao trích lục hộ tịch', 'Hỏi thủ tục khác'],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      return {
        displayTextOverride:
          `Trích lục khai tử đăng ký ${yearLabel} có hai hướng xử lý tùy tình trạng Sổ hộ tịch:\n\n` +
          '• **Xin bản sao trích lục** (`TTHC-HT-04`, `8.000đ/bản sao`) nếu Sổ hộ tịch hoặc CSDL hộ tịch điện tử vẫn còn và tra cứu được thông tin.\n' +
          '• **Xét điều kiện Đăng ký lại khai tử** (Điều 24, Điều 28 `401/VBHN-BTP`; **`05 ngày làm việc`**, xác minh **`không quá 10 ngày làm việc`**) khi cả bản chính lẫn Sổ hộ tịch đều bị mất.\n\n' +
          '**Cho mình hỏi:** Hiện tại **Sổ hộ tịch tại UBND nơi đã đăng ký khai tử trước đây có còn lưu không**, hay bạn chưa rõ ạ?',
        overrideSuggestions: ['Không biết sổ còn không', 'Sổ hộ tịch vẫn còn', 'Sổ hộ tịch cũng mất rồi'],
        pendingQuestionSignal: 'CIVIL_REGISTRY_BOOK_STATUS',
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    return {
      displayTextOverride:
        'Khi bị **mất Trích lục / Giấy chứng tử**, điều kiện xin bản sao hay xét đăng ký lại phụ thuộc vào **năm đã đăng ký khai tử**:\n\n' +
        '• **Đăng ký từ ngày 01/01/2016 trở lại đây:** Nằm ngoài điều kiện đăng ký lại (Điều 24 `401/VBHN-BTP`); bạn xin **Cấp bản sao trích lục hộ tịch** (`TTHC-HT-04`, `8.000đ/bản sao`) khi cơ quan hộ tịch **tra cứu được thông tin**.\n' +
        '• **Đăng ký trước ngày 01/01/2016:** Còn sổ thì xin bản sao; chỉ xét **Đăng ký lại khai tử** (Điều 28 `401/VBHN-BTP`: `05 ngày làm việc`, xác minh **`không quá 10 ngày làm việc`**) khi mất cả bản chính lẫn Sổ hộ tịch.\n\n' +
        '**Cho mình hỏi:** Sự kiện khai tử này đã được **đăng ký vào năm nào** (hoặc **trước hay từ năm 2016**) ạ?',
      overrideSuggestions: ['Trước năm 2016', 'Từ năm 2016 trở lại đây', 'Không nhớ rõ năm đăng ký'],
      pendingQuestionSignal: 'REGISTRATION_YEAR',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  return {
    displayTextOverride:
      'Mình hỗ trợ bạn định hướng đúng thủ tục về **Khai tử** (mã DVCQG `1.000656`, tại UBND cấp xã nơi cư trú cuối cùng trong vòng **15 ngày**, hoặc liên thông trực tuyến theo **Nghị định 63/2024/NĐ-CP sửa đổi bởi Nghị định 301/2026/NĐ-CP** hiệu lực từ `01/09/2026`; rà soát quy định trước `01/03/2027` theo Luật Hộ tịch `03/2026/QH16`).\n\n' +
      '**Cho mình hỏi một thông tin:** Gia đình đang thuộc tình huống **đã có Giấy báo tử bệnh viện**, **mất tại nhà chưa có Giấy báo tử**, **làm liên thông khai tử – xóa thường trú – mai táng phí**, **khai tử quá hạn**, hay **bị mất Trích lục khai tử** đã đăng ký trước đây ạ?',
    overrideSuggestions: [
      'Có Giấy báo tử bệnh viện',
      'Mất tại nhà chưa có Giấy báo tử',
      'Làm liên thông khai tử, xóa thường trú, mai táng phí',
      'Khai tử quá hạn có mất phí không?',
      'Mất trích lục khai tử',
    ],
    pendingQuestionSignal: 'DEATH_SITUATION_KIND',
    preferredSectionId: null,
    scenarioMatched: true,
  };
}

export function resolveCivilStatusScenario(
  resolution: ContextTurnResolution,
  reply?: BotReplyContextSignal | null
): PostDecisionPresentation | null {
  // Security & RBAC guardrails always take strict precedence over any scenario guidance.
  if (isSafetyBlockedReply(reply)) {
    return null;
  }

  switch (resolution.nextFrame.activeScenario) {
    case 'LOST_BIRTH_CERTIFICATE':
      return resolveLostBirthScenarioInternal(resolution);
    case 'CIVIL_EXTRACT':
      return resolveCivilExtractScenario(resolution);
    case 'MARRIAGE_SITUATION':
      return resolveMarriageScenario(resolution);
    case 'DEATH_REGISTRATION_SITUATION':
      return resolveDeathRegistrationScenario(resolution);
    default:
      return null;
  }
}

export function resolveLostBirthCertificateScenario(
  resolution: ContextTurnResolution,
  reply?: BotReplyContextSignal | null
): PostDecisionPresentation | null {
  if (isSafetyBlockedReply(reply) || resolution.nextFrame.activeScenario !== 'LOST_BIRTH_CERTIFICATE') {
    return null;
  }
  return resolveLostBirthScenarioInternal(resolution);
}
