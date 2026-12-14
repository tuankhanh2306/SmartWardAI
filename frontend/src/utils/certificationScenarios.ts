/**
 * Verified Situation-Based Certification Guidance (M2-02) for Web & Mobile:
 *   Group: CERTIFICATION_DOC_SITUATION — Chứng thực bản sao từ bản chính vs Chứng thực chữ ký
 *   Starts from: "Mình chỉ có bản photocopy, đi chứng thực được không?"
 *   Distinguishes:
 *     1. Chứng thực bản sao từ bản chính (TTHC-CT-01, mã 1.001606 giấy / 2.000815 điện tử)
 *     2. Chứng thực chữ ký (TTHC-CT-02, mã 1.001590)
 *
 * Pure TypeScript module with zero runtime or storage dependencies.
 * Active statutory check date: 14/12/2026 (Nghị định 23/2015/NĐ-CP sửa đổi bởi NĐ 07/2025 & NĐ 280/2025 hiệu lực 01/11/2025).
 */

import {
  isSafetyBlockedReply,
  type BotReplyContextSignal,
  type ContextTurnResolution,
  type PostDecisionPresentation,
} from './chatContextFrame';

export const CERTIFICATION_SOURCE_VERIFIED_DATE = '2026-12-14';

export interface VerifiedCertificationSource {
  id: string;
  documentNumber: string;
  effectiveStatus: string;
  provisions: string;
  verifiedAsOf: string;
  scope: string;
  sourceUrl?: string;
}

export const CERTIFICATION_LEGAL_SOURCES: VerifiedCertificationSource[] = [
  {
    id: 'CERT-ND-23-2015-280-2025-COPY',
    documentNumber: 'Nghị định 23/2015/NĐ-CP (sửa đổi bởi Nghị định 07/2025/NĐ-CP và Nghị định 280/2025/NĐ-CP)',
    effectiveStatus: 'NĐ 07/2025 hiệu lực từ 09/01/2025; NĐ 280/2025 hiệu lực từ 01/11/2025',
    provisions: 'Điều 7, Điều 20, Điều 22',
    verifiedAsOf: CERTIFICATION_SOURCE_VERIFIED_DATE,
    scope:
      'Chứng thực bản sao từ bản chính (TTHC-CT-01, mã 1.001606 giấy / 2.000815 bản sao điện tử từ bản chính): bắt buộc xuất trình bản chính để đối chiếu; không chứng thực từ bản photocopy/ảnh chụp/bản sao cũ; 6 trường hợp từ chối theo Điều 22 (tẩy xóa, hư hỏng/cũ nát, dấu mật, trái pháp luật, giấy tờ nước ngoài chưa hợp pháp hóa lãnh sự trừ diện miễn, giấy tờ cá nhân tự lập không có xác nhận/đóng dấu cơ quan). Thẩm quyền cấp xã thuộc Chủ tịch UBND cấp xã (hoặc người được ủy quyền/phân công tại TTPVHCC cấp xã) và tổ chức hành nghề công chứng. Giải quyết trong ngày (nhận sau 15 giờ -> trả ngày làm việc tiếp theo). Cơ quan tiếp nhận không yêu cầu bản sao chứng thực giấy nếu đã có bản điện tử hợp pháp / VNeID.',
    sourceUrl: 'https://dichvucong.gov.vn',
  },
  {
    id: 'CERT-ND-23-2015-280-2025-SIG',
    documentNumber: 'Nghị định 23/2015/NĐ-CP (sửa đổi bởi Nghị định 280/2025/NĐ-CP)',
    effectiveStatus: 'Còn hiệu lực (NĐ 280/2025 hiệu lực từ 01/11/2025)',
    provisions: 'Điều 7, Điều 23, Điều 24, Điều 25',
    verifiedAsOf: CERTIFICATION_SOURCE_VERIFIED_DATE,
    scope:
      'Chứng thực chữ ký (TTHC-CT-02, mã 1.001590): áp dụng cho giấy tờ, văn bản cá nhân tự lập (đơn, cam kết, tờ khai, giấy ủy quyền không thù lao/không nghĩa vụ bồi thường/không chuyển tài sản hay bất động sản); xuất trình CCCD/Hộ chiếu/VNeID còn hạn và ký trước mặt cán bộ thực hiện chứng thực; chỉ xác thực chữ ký (không sao y bản photo, không dùng cho hợp đồng giao dịch chuyển nhượng tài sản theo Khoản 4 Điều 25). Thời hạn giải quyết trong ngày (nhận sau 15 giờ -> trả ngày làm việc tiếp theo).',
    sourceUrl: 'https://dichvucong.gov.vn',
  },
  {
    id: 'CERT-TT-226-2016-BTC',
    documentNumber: 'Thông tư 226/2016/TT-BTC của Bộ Tài chính',
    effectiveStatus: 'Còn hiệu lực năm 2025–2026',
    provisions: 'Điều 4',
    verifiedAsOf: CERTIFICATION_SOURCE_VERIFIED_DATE,
    scope:
      'Phí chứng thực bản sao từ bản chính: 2.000đ/trang (trang thứ 1 và 2), 1.000đ/trang từ trang thứ 3 trở lên, tối đa 200.000đ/bản (tính theo số trang bản chính). Phí chứng thực chữ ký: 10.000đ/trường hợp (1 hoặc nhiều chữ ký trong cùng 1 giấy tờ, văn bản).',
  },
];

export function resolveCertificationScenario(
  resolution: ContextTurnResolution,
  reply?: BotReplyContextSignal | null
): PostDecisionPresentation | null {
  if (isSafetyBlockedReply(reply)) {
    return null;
  }

  const frame = resolution.nextFrame;
  if (frame.activeScenario !== 'CERTIFICATION_DOC_SITUATION') {
    return null;
  }

  const docState = frame.confirmedFacts.certificationDocState;

  if (docState === 'PHOTOCOPY_OR_PHOTO_ONLY') {
    return {
      displayTextOverride:
        'Nếu bạn **chỉ có bản photocopy** (hoặc ảnh chụp điện thoại, bản sao cũ mà không có bản chính đối chiếu), **KHÔNG thể làm Chứng thực bản sao từ bản chính** *(Điều 20 Nghị định `23/2015/NĐ-CP`, sửa đổi bởi Nghị định `280/2025/NĐ-CP` hiệu lực từ `01/11/2025`)*.\n\n' +
        '• **Phân biệt 2 thủ tục để tránh đi sai:**\n' +
        '  1. **Chứng thực bản sao từ bản chính (`TTHC-CT-01`, mã `1.001606` giấy / `2.000815` điện tử):** Bắt buộc xuất trình **bản chính** để cán bộ đối chiếu; phí **`2.000đ/trang`** (trang 1–2), **`1.000đ/trang`** từ trang 3 (tối đa **`200.000đ/bản`**).\n' +
        '  2. **Chứng thực chữ ký (`TTHC-CT-02`, mã `1.001590`):** Chỉ xác thực **chữ ký của bạn trên văn bản cá nhân tự lập** (đơn, cam kết, sơ yếu lý lịch, giấy ủy quyền đơn giản; phí **`10.000đ/trường hợp`**), **không dùng để chứng thực bản photo** giấy tờ do cơ quan khác cấp.\n' +
        '• **Hướng xử lý khi chưa có bản chính trong tay:** Lấy lại bản chính để đối chiếu; xin **cấp bản sao từ sổ gốc** tại cơ quan đã cấp giấy tờ (hoặc **Cấp bản sao trích lục hộ tịch** `TTHC-HT-04` nếu là giấy hộ tịch); hoặc kiểm tra xem giấy tờ đã có **bản điện tử hợp pháp / tích hợp trên `VNeID`** chưa *(theo Nghị định `280/2025/NĐ-CP`, cơ quan tiếp nhận không được yêu cầu nộp bản sao chứng thực giấy khi thông tin đã sẵn bản điện tử hợp pháp)*.\n\n' +
        '**Cho mình hỏi một thông tin để hướng dẫn bước tiếp theo:** Giấy tờ bạn đang cần xử lý hiện thuộc trường hợp nào dưới đây ạ?',
      overrideSuggestions: [
        'Mình có thể lấy bản chính hợp lệ',
        'Văn bản mình tự viết cần ký xác nhận',
        'Bản chính bị rách/mờ hoặc tẩy xóa',
        'Giấy tờ do cơ quan nước ngoài cấp',
      ],
      pendingQuestionSignal: 'CERTIFICATION_DOC_STATE',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (docState === 'SELF_WRITTEN_FOR_SIGNATURE') {
    return {
      displayTextOverride:
        'Vì đây là **văn bản do cá nhân tự lập/tự viết cần ký xác nhận** (như đơn từ, cam kết, tờ khai cá nhân, giấy ủy quyền không thù lao/không chuyển tài sản), văn bản này **không làm chứng thực bản sao** *(Khoản 6 Điều 22 Nghị định `23/2015/NĐ-CP`)* mà thực hiện **Chứng thực chữ ký** *(thủ tục `TTHC-CT-02`, mã DVCQG `1.001590`, Điều 23–25 Nghị định `23/2015/NĐ-CP` sửa đổi bởi Nghị định `280/2025/NĐ-CP`)*:\n\n' +
        '• **Cơ quan thực hiện:** **Chủ tịch UBND cấp xã** (nộp tại TTPVHCC cấp xã bất kỳ không phụ thuộc nơi cư trú) hoặc **tổ chức hành nghề công chứng**.\n' +
        '• **Giấy tờ cần mang:** Bản chính **CCCD/Căn cước/Hộ chiếu còn hạn** (hoặc thông tin định danh trên `VNeID`) và **văn bản cần ký** *(lưu ý **KHÔNG ký trước ở nhà**, phải ký trực tiếp trước mặt cán bộ tiếp nhận)*.\n' +
        '• **Thời gian & lệ phí:** Giải quyết **ngay trong ngày** (nếu tiếp nhận **sau `15 giờ`** -> trả kết quả vào **ngày làm việc tiếp theo** theo Điều 7); phí **`10.000đ/trường hợp`** (Thông tư `226/2016/TT-BTC`).\n' +
        '• **Giới hạn quan trọng (Khoản 4 Điều 25):** Không áp dụng chứng thực chữ ký cho **hợp đồng, giao dịch mua bán/tặng cho/chuyển nhượng tài sản, nhà đất** (trừ giấy ủy quyền không thù lao, không bồi hoàn, không chuyển quyền sở hữu tài sản).',
      overrideSuggestions: [
        'Mình có thể lấy bản chính hợp lệ',
        'Hợp đồng mua bán nhà có chứng thực chữ ký được không?',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (docState === 'HAS_ORIGINAL_VALID') {
    return {
      displayTextOverride:
        'Khi bạn **đã có bản chính hợp lệ**, bạn làm **Chứng thực bản sao từ bản chính** *(thủ tục `TTHC-CT-01`, mã DVCQG `1.001606` bản giấy hoặc `2.000815` bản sao điện tử tái sử dụng nhiều lần, theo **Điều 7, Điều 20 Nghị định `23/2015/NĐ-CP` sửa đổi bởi Nghị định `280/2025/NĐ-CP`** hiệu lực `01/11/2025`)*:\n\n' +
        '• **Nơi nộp:** **Chủ tịch UBND cấp xã** tại TTPVHCC cấp xã bất kỳ (hoặc **tổ chức hành nghề công chứng**); có thể đặt lịch/nộp trước bản sao điện tử `2.000815` trên **Cổng DVCQG (`dichvucong.gov.vn`)** rồi mang **bản chính** tới đối chiếu.\n' +
        '• **Hồ sơ:** **Bản chính** giấy tờ cần sao y + bản photo *(hoặc yêu cầu cơ quan chụp trực tiếp từ bản chính)* + CCCD/VNeID để xuất trình khi cần.\n' +
        '• **Thời gian & lệ phí:** Giải quyết **ngay trong ngày** (nhận hồ sơ **sau `15 giờ`** -> trả kết quả vào **ngày làm việc tiếp theo**, Điều 7); phí **`2.000đ/trang`** cho trang 1–2 và **`1.000đ/trang`** từ trang 3 trở lên, tối đa **`200.000đ/bản`** (Thông tư `226/2016/TT-BTC`).',
      overrideSuggestions: [
        'Văn bản mình tự viết cần ký xác nhận',
        'Bản chính bị rách/mờ hoặc tẩy xóa',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (docState === 'ORIGINAL_DAMAGED_OR_ALTERED') {
    return {
      displayTextOverride:
        'Theo **Khoản 1 và Khoản 2 Điều 22 Nghị định `23/2015/NĐ-CP`** (sửa bởi NĐ `280/2025/NĐ-CP`), bản chính **bị tẩy xóa, sửa chữa, thêm bớt nội dung không hợp lệ** hoặc **hư hỏng, cũ nát, rách/mờ không xác định được nội dung** **KHÔNG được dùng làm cơ sở chứng thực bản sao**.\n\n' +
        '• **Bước tiếp theo:** Bạn liên hệ **cơ quan, tổ chức đã cấp bản chính trước đây** để xin **cấp lại bản chính** hoặc xin **Cấp bản sao từ sổ gốc** (nếu là giấy tờ hộ tịch cũ thì làm **Cấp bản sao trích lục hộ tịch `TTHC-HT-04`** hoặc kiểm tra điều kiện **đăng ký lại** nếu trước `01/01/2016`).',
      overrideSuggestions: [
        'Mình mất giấy khai sinh có cần làm lại không?',
        'Xin trích lục hộ tịch',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (docState === 'FOREIGN_DOCUMENT') {
    return {
      displayTextOverride:
        'Với **giấy tờ, văn bản do cơ quan, tổ chức có thẩm quyền của nước ngoài cấp, công chứng hoặc chứng nhận**, theo **Khoản 5 Điều 22 Nghị định `23/2015/NĐ-CP`**, bản chính **phải được hợp pháp hóa lãnh sự** trước khi dùng làm cơ sở chứng thực bản sao tại Việt Nam *(trừ trường hợp được **miễn hợp pháp hóa lãnh sự** theo điều ước quốc tế mà Việt Nam là thành viên hoặc theo nguyên tắc có đi có lại)*.\n\n' +
        '• **Lưu ý:** Sau khi hoàn tất hợp pháp hóa lãnh sự (nếu thuộc diện phải hợp pháp hóa), bạn mang **bản chính** tới **Chủ tịch UBND cấp xã / TTPVHCC** (hoặc tổ chức hành nghề công chứng) để chứng thực bản sao (`TTHC-CT-01`, mã `1.001606`). Diện miễn hợp pháp hóa lãnh sự cụ thể theo từng quốc gia bạn kiểm tra trực tiếp tại **bộ phận Tư pháp / cơ quan đại diện ngoại giao** trước khi nộp.',
      overrideSuggestions: [
        'Mình có thể lấy bản chính hợp lệ',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (docState === 'CONTRACT_OR_TRANSACTION') {
    return {
      displayTextOverride:
        'Theo **Khoản 4 Điều 25 Nghị định `23/2015/NĐ-CP`**, **KHÔNG được áp dụng thủ tục Chứng thực chữ ký (`TTHC-CT-02`, mã `1.001590`)** đối với giấy tờ, văn bản có nội dung là **hợp đồng, giao dịch** (như hợp đồng mua bán, tặng cho, chuyển nhượng nhà đất, di chúc).\n\n' +
        '• **Ngoại lệ duy nhất (Điều 24):** Chỉ được chứng thực chữ ký trên **giấy ủy quyền** đối với trường hợp ủy quyền **không có thù lao, không có nghĩa vụ bồi thường của bên được ủy quyền và không liên quan đến việc chuyển quyền sở hữu tài sản, quyền sử dụng bất động sản**.\n' +
        '• **Hướng xử lý đúng:** Với hợp đồng mua bán/chuyển nhượng tài sản, bạn làm thủ tục **Chứng thực hợp đồng, giao dịch** (theo thẩm quyền tại **UBND cấp xã**) hoặc **Công chứng** tại tổ chức hành nghề công chứng.',
      overrideSuggestions: [
        'Văn bản mình tự viết cần ký xác nhận',
        'Mình có thể lấy bản chính hợp lệ',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  return {
    displayTextOverride:
      'Hai thủ tục chứng thực phổ biến tại **Chủ tịch UBND cấp xã / TTPVHCC cấp xã** hoặc **tổ chức hành nghề công chứng** khác nhau hoàn toàn về **giấy tờ bạn cần mang theo** *(Nghị định `23/2015/NĐ-CP` sửa đổi bởi Nghị định `280/2025/NĐ-CP` hiệu lực `01/11/2025`)*:\n\n' +
      '• **1. Chứng thực bản sao từ bản chính (`TTHC-CT-01`, mã `1.001606` giấy / `2.000815` điện tử):** Bắt buộc có **bản chính hợp lệ** để đối chiếu (bản photocopy/ảnh chụp không sao y được). Phí **`2.000đ/trang`** (trang 1–2), **`1.000đ/trang`** từ trang 3 (tối đa `200.000đ/bản`).\n' +
      '• **2. Chứng thực chữ ký (`TTHC-CT-02`, mã `1.001590`):** Dành cho **văn bản cá nhân tự viết** (đơn, cam kết, sơ yếu lý lịch, giấy ủy quyền không chuyển tài sản); mang CCCD/VNeID và **ký trước mặt cán bộ** (không dùng cho hợp đồng mua bán nhà đất). Phí **`10.000đ/trường hợp`**.\n' +
      '• **Thời hạn (Điều 7):** Giải quyết **ngay trong ngày** (nhận hồ sơ **sau `15 giờ`** -> trả kết quả **ngày làm việc tiếp theo**).\n\n' +
      '**Cho mình hỏi một thông tin để hướng dẫn đúng quy trình:** Bạn đang **chỉ có bản photocopy**, **đã có bản chính hợp lệ**, **tự viết văn bản cần ký xác nhận**, hay **vướng bản chính bị rách/giấy tờ nước ngoài** ạ?',
    overrideSuggestions: [
      'Mình chỉ có bản photocopy',
      'Mình có thể lấy bản chính hợp lệ',
      'Văn bản mình tự viết cần ký xác nhận',
      'Bản chính bị rách/mờ hoặc tẩy xóa',
    ],
    pendingQuestionSignal: 'CERTIFICATION_DOC_STATE',
    preferredSectionId: null,
    scenarioMatched: true,
  };
}
