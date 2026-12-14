/**
 * Verified Situation-Based Certification Guidance (M2-02) for Web & Mobile:
 *   Group: CERTIFICATION_DOC_SITUATION — Chứng thực bản sao từ bản chính vs Chứng thực chữ ký
 *   Starts from: "Mình chỉ có bản photocopy, đi chứng thực được không?"
 *   Distinguishes:
 *     1. Chứng thực bản sao từ bản chính (TTHC-CT-01, mã công bố tại An Giang: 2.000815)
 *     2. Chứng thực chữ ký (TTHC-CT-02, mã công bố cấp xã tại An Giang: 2.000884)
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
    provisions:
      'Điều 7, Khoản 8 & Khoản 9 Điều 9 (bổ sung bởi Khoản 4 Điều 1 NĐ 280/2025/NĐ-CP), Điều 20, Điều 21, Điều 22',
    verifiedAsOf: CERTIFICATION_SOURCE_VERIFIED_DATE,
    scope:
      'Chứng thực bản sao từ bản chính (TTHC-CT-01, mã công bố chung tại An Giang 2.000815): cần bản chính để đối chiếu hoặc nguồn đối chiếu hợp lệ theo Khoản 8 & Khoản 9 Điều 9; không chứng thực từ bản photocopy/ảnh chụp khi không xuất trình được bản chính và không khai thác được từ VNeID/CSDL; 6 trường hợp từ chối theo Điều 22. Giải quyết ngay trong ngày tiếp nhận; nếu nhận yêu cầu sau 15 giờ thì trả kết quả trong ngày làm việc tiếp theo; trường hợp chứng thực nhiều loại/nhiều trang/phức tạp có thể kéo dài không quá 02 ngày làm việc (hoặc theo thỏa thuận bằng văn bản) kèm phiếu hẹn. Khoản 8 & 9 Điều 9 (NĐ 280/2025): không yêu cầu nộp/xuất trình lại bản chính hoặc bản sao giấy khi đã xuất trình thông tin tích hợp trên VNeID hoặc khi đề nghị và cơ quan khai thác được từ Cơ sở dữ liệu quốc gia về dân cư / CSDL khác.',
    sourceUrl: 'https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/280-cp.signed.pdf#page=4',
  },
  {
    id: 'CERT-ND-23-2015-280-2025-SIG',
    documentNumber: 'Nghị định 23/2015/NĐ-CP (sửa đổi bởi Nghị định 280/2025/NĐ-CP)',
    effectiveStatus: 'Còn hiệu lực (NĐ 280/2025 hiệu lực từ 01/11/2025)',
    provisions: 'Điều 7, Khoản 8 & Khoản 9 Điều 9, Điều 23, Điều 24, Điều 25',
    verifiedAsOf: CERTIFICATION_SOURCE_VERIFIED_DATE,
    scope:
      'Chứng thực chữ ký (TTHC-CT-02, mã cấp xã tại An Giang 2.000884): áp dụng cho giấy tờ, văn bản cá nhân tự lập (đơn, cam kết, tờ khai, giấy ủy quyền không thù lao/không nghĩa vụ bồi thường/không chuyển tài sản hay bất động sản); xuất trình CCCD/Hộ chiếu/thông tin VNeID còn hạn và ký trước mặt người thực hiện chứng thực; chỉ xác thực chữ ký (không sao y bản photo, không dùng cho hợp đồng giao dịch chuyển nhượng tài sản theo Khoản 4 Điều 25). Thời hạn giải quyết tại An Giang & Điều 7: trong ngày tiếp nhận; nếu nhận sau 15 giờ thì trả kết quả trong ngày làm việc tiếp theo.',
    sourceUrl: 'https://phuquoc.angiang.gov.vn/sites/default/files/2026/11/filedinhkembaiviet/phu-luc.pdf#page=3',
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
  {
    id: 'CERT-ANGIANG-TTHC-LIST',
    documentNumber: 'Danh mục TTHC cấp xã công bố tại TTPVHCC Phú Quốc, An Giang (đối chiếu DVCQG)',
    effectiveStatus: 'Còn hiệu lực năm 2026',
    provisions: 'Mã thủ tục cấp xã 2.000815 và 2.000884',
    verifiedAsOf: CERTIFICATION_SOURCE_VERIFIED_DATE,
    scope:
      'Niêm yết thống nhất 02 mã thủ tục lĩnh vực Chứng thực cấp xã tại An Giang: 2.000815 (Chứng thực bản sao từ bản chính) và 2.000884 (Chứng thực chữ ký). Thủ tục chứng thực chữ ký tại cơ quan đại diện Việt Nam ở nước ngoài dùng mã riêng của Bộ Ngoại giao, không áp dụng cho UBND/TTPVHCC cấp xã.',
    sourceUrl: 'https://phuquoc.angiang.gov.vn/sites/default/files/2026/11/filedinhkembaiviet/phu-luc.pdf#page=3',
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

  if (docState === 'PHOTOCOPY_WITH_VNEID_OR_DB') {
    return {
      displayTextOverride:
        'Nếu bạn chỉ có **bản photocopy** nhưng giấy tờ đã **tích hợp trên `VNeID`** (hoặc có thể khai thác từ **cơ sở dữ liệu**), theo **Khoản 8 và Khoản 9 Điều 9 Nghị định `23/2015/NĐ-CP`** *(được bổ sung bởi **Khoản 4 Điều 1 Nghị định `280/2025/NĐ-CP`**, hiệu lực từ `01/11/2025`)*, **không yêu cầu nộp, xuất trình lại bản chính hoặc bản sao giấy** đối với giấy tờ tương ứng:\n\n' +
        '• **Trường hợp 1 — Đã xuất trình thông tin từ `VNeID` (Khoản 8 Điều 9):** Người thực hiện chứng thực **không được yêu cầu** bạn xuất trình bản chính hoặc bản sao các giấy tờ, tài liệu đã được tích hợp trên `VNeID` khi bạn đã xuất trình thông tin tương ứng từ `VNeID`.\n' +
        '• **Trường hợp 2 — Đề nghị khai thác từ Cơ sở dữ liệu (Khoản 9 Điều 9):** Nếu bạn đề nghị và người thực hiện chứng thực **khai thác được thông tin, giấy tờ từ Cơ sở dữ liệu quốc gia về dân cư hoặc cơ sở dữ liệu khác theo quy định**, cơ quan thực hiện chứng thực có trách nhiệm khai thác và **không yêu cầu xuất trình bản chính, bản sao từ sổ gốc hoặc bản sao có chứng thực** đối với phần thông tin đã khai thác.\n' +
        '• **Giới hạn cần lưu ý:** Nếu loại giấy đó **chưa hiển thị đầy đủ dữ liệu trên `VNeID`** hoặc **tại thời điểm tiếp nhận chưa khai thác/đối chiếu được** từ cơ sở dữ liệu, cán bộ mới cần bản chính hợp lệ (hoặc bạn xin **bản sao từ sổ gốc** tại cơ quan đã cấp) để thực hiện `TTHC-CT-01` (mã **`2.000815`**). Ngoài ra, nếu nơi nhận hồ sơ đã chấp nhận thông tin `VNeID`/điện tử thì bạn không cần làm thêm bản sao chứng thực giấy.\n' +
        '• **Thời hạn & lệ phí (nếu vẫn làm `TTHC-CT-01`, mã `2.000815`):** Giải quyết **ngay trong ngày** tiếp nhận; nhận **sau `15 giờ`** -> trả trong **ngày làm việc tiếp theo** *(nếu số lượng nhiều, bản chính nhiều trang hoặc phức tạp có thể kéo dài **không quá `02 ngày làm việc`** hoặc theo thỏa thuận bằng văn bản và có **phiếu hẹn**, Điều 7 & Điều 21)*; phí **`2.000đ/trang`** (trang 1–2), **`1.000đ/trang`** từ trang 3 (tối đa **`200.000đ/bản`**).',
      overrideSuggestions: [
        'Mình có thể lấy bản chính hợp lệ',
        'Văn bản mình tự viết cần ký xác nhận',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (docState === 'PHOTOCOPY_OR_PHOTO_ONLY') {
    return {
      displayTextOverride:
        'Nếu bạn **chỉ có bản photocopy** (hoặc ảnh chụp, bản sao cũ) **và cơ quan chứng thực không có nguồn hợp lệ để đối chiếu** *(chưa xuất trình được thông tin tương ứng trên `VNeID` và chưa khai thác được từ cơ sở dữ liệu)*, thì **KHÔNG thể làm Chứng thực bản sao từ bản chính** *(Điều 20 Nghị định `23/2015/NĐ-CP`)*.\n\n' +
        '• **Ngoại lệ theo Khoản 8 và Khoản 9 Điều 9 *(Nghị định `280/2025/NĐ-CP`, hiệu lực `01/11/2025`)*:** Nếu giấy tờ đã **tích hợp trên `VNeID`** và bạn xuất trình thông tin tương ứng từ `VNeID`, **hoặc** bạn đề nghị và cán bộ **khai thác được từ Cơ sở dữ liệu quốc gia về dân cư / cơ sở dữ liệu khác theo quy định**, thì **không yêu cầu nộp, xuất trình lại bản chính hoặc bản sao giấy** đối với giấy tờ tương ứng.\n' +
        '• **Phân biệt 2 thủ tục cấp xã để tránh đi sai:**\n' +
        '  1. **Chứng thực bản sao từ bản chính (`TTHC-CT-01`, mã công bố tại An Giang `2.000815`):** Cần bản chính để đối chiếu hoặc nguồn đối chiếu hợp lệ trên `VNeID`/cơ sở dữ liệu theo Điều 9; phí **`2.000đ/trang`** (trang 1–2), **`1.000đ/trang`** từ trang 3 (tối đa **`200.000đ/bản`**).\n' +
        '  2. **Chứng thực chữ ký (`TTHC-CT-02`, mã cấp xã tại An Giang `2.000884`):** Chỉ xác thực **chữ ký của bạn trên văn bản cá nhân tự lập** (đơn, cam kết, sơ yếu lý lịch, giấy ủy quyền đơn giản; phí **`10.000đ/trường hợp`**), **không dùng để chứng thực bản photo** giấy tờ do cơ quan khác cấp.\n' +
        '• **Hướng xử lý khi không có bản chính và chưa tra được trên `VNeID`/CSDL:** Lấy bản chính hợp lệ để đối chiếu, hoặc xin **cấp bản sao từ sổ gốc** tại cơ quan đã cấp giấy tờ (**`TTHC-HT-04`** nếu là giấy hộ tịch).\n\n' +
        '**Cho mình hỏi một thông tin để hướng dẫn đúng bước tiếp theo:** Giấy tờ bạn đang xử lý thuộc trường hợp nào dưới đây ạ?',
      overrideSuggestions: [
        'Mình chỉ có bản photo nhưng giấy đã tích hợp trên VNeID',
        'Mình có thể lấy bản chính hợp lệ',
        'Văn bản mình tự viết cần ký xác nhận',
        'Bản chính bị rách/mờ hoặc tẩy xóa',
      ],
      pendingQuestionSignal: 'CERTIFICATION_DOC_STATE',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (docState === 'SELF_WRITTEN_FOR_SIGNATURE') {
    return {
      displayTextOverride:
        'Vì đây là **văn bản do cá nhân tự lập/tự viết cần ký xác nhận** (như đơn từ, cam kết, tờ khai cá nhân, giấy ủy quyền không thù lao/không chuyển tài sản), văn bản này **không làm chứng thực bản sao** *(Khoản 6 Điều 22 Nghị định `23/2015/NĐ-CP`)* mà thực hiện **Chứng thực chữ ký** *(thủ tục `TTHC-CT-02`, mã cấp xã tại An Giang **`2.000884`**, Điều 23–25 Nghị định `23/2015/NĐ-CP` sửa đổi bởi Nghị định `280/2025/NĐ-CP`)*:\n\n' +
        '• **Cơ quan thực hiện:** **Chủ tịch UBND cấp xã** (nộp tại TTPVHCC cấp xã bất kỳ không phụ thuộc nơi cư trú) hoặc **tổ chức hành nghề công chứng**.\n' +
        '• **Giấy tờ cần mang:** **CCCD/Căn cước/Hộ chiếu còn hạn** hoặc xuất trình thông tin định danh từ **`VNeID`** *(theo Khoản 8 Điều 9 NĐ `280/2025`)* cùng **văn bản cần ký** *(lưu ý **KHÔNG ký trước ở nhà**, phải ký trực tiếp trước mặt cán bộ tiếp nhận)*.\n' +
        '• **Thời gian & lệ phí:** Giải quyết **ngay trong ngày** tiếp nhận; nếu nhận hồ sơ **sau `15 giờ`** -> trả kết quả trong **ngày làm việc tiếp theo** *(theo Điều 7 và công bố tại An Giang)*; phí **`10.000đ/trường hợp`** (Thông tư `226/2016/TT-BTC`).\n' +
        '• **Giới hạn quan trọng (Khoản 4 Điều 25):** Không áp dụng chứng thực chữ ký cho **hợp đồng, giao dịch mua bán/tặng cho/chuyển nhượng tài sản, nhà đất** (trừ giấy ủy quyền không thù lao, không bồi hoàn, không chuyển quyền sở hữu tài sản).',
      overrideSuggestions: [
        'Mình chỉ có bản photo nhưng giấy đã tích hợp trên VNeID',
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
        'Khi bạn **đã có bản chính hợp lệ**, bạn làm **Chứng thực bản sao từ bản chính** *(thủ tục `TTHC-CT-01`, mã công bố tại An Giang **`2.000815`**, theo **Điều 7, Khoản 8 & 9 Điều 9, Điều 20, Điều 21 Nghị định `23/2015/NĐ-CP` sửa đổi bởi Nghị định `280/2025/NĐ-CP`** hiệu lực `01/11/2025`)*:\n\n' +
        '• **Nơi nộp:** **Chủ tịch UBND cấp xã** tại TTPVHCC cấp xã bất kỳ (hoặc **tổ chức hành nghề công chứng**); nếu nộp hồ sơ trực tuyến yêu cầu bản sao điện tử từ bản chính trên **Cổng DVCQG (`dichvucong.gov.vn`)**, vẫn cần mang **bản chính** khi đối chiếu *(trừ trường hợp giấy đã tích hợp và xuất trình trên `VNeID` hoặc khai thác được từ CSDL theo Khoản 8–9 Điều 9)*.\n' +
        '• **Hồ sơ:** **Bản chính** giấy tờ cần sao y *(cơ quan tự chụp hoặc đối chiếu với bản chụp bạn mang theo)*; không yêu cầu xuất trình lại bản chính/bản sao giấy với giấy tờ đã xuất trình hợp lệ trên `VNeID` hoặc khai thác được từ CSDL.\n' +
        '• **Thời gian & lệ phí:** Giải quyết **ngay trong ngày** tiếp nhận; nhận hồ sơ **sau `15 giờ`** -> trả kết quả trong **ngày làm việc tiếp theo** *(nếu số lượng nhiều, bản chính nhiều trang hoặc phức tạp có thể kéo dài **không quá `02 ngày làm việc`** hoặc lâu hơn theo thỏa thuận bằng văn bản và có **phiếu hẹn**, Điều 7 & Điều 21)*. Phí **`2.000đ/trang`** (trang 1–2) và **`1.000đ/trang`** từ trang 3 trở lên, tối đa **`200.000đ/bản`** (Thông tư `226/2016/TT-BTC`).',
      overrideSuggestions: [
        'Mình chỉ có bản photo nhưng giấy đã tích hợp trên VNeID',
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
        '• **Bước tiếp theo:** Bạn liên hệ **cơ quan, tổ chức đã cấp bản chính trước đây** để xin **cấp lại bản chính** hoặc xin **Cấp bản sao từ sổ gốc** *(nếu giấy tờ đã tích hợp đầy đủ trên `VNeID` hoặc khai thác được từ CSDLQG về dân cư/CSDL chuyên ngành thì có thể dùng thông tin điện tử đó theo Khoản 8–9 Điều 9 NĐ `280/2025`)*. Nếu là giấy tờ hộ tịch cũ thì làm **Cấp bản sao trích lục hộ tịch `TTHC-HT-04`** hoặc kiểm tra điều kiện **đăng ký lại** nếu trước `01/01/2016`.',
      overrideSuggestions: [
        'Mình chỉ có bản photo nhưng giấy đã tích hợp trên VNeID',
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
        '• **Lưu ý:** Sau khi hoàn tất hợp pháp hóa lãnh sự (nếu thuộc diện phải hợp pháp hóa), bạn mang **bản chính** tới **Chủ tịch UBND cấp xã / TTPVHCC** (hoặc tổ chức hành nghề công chứng) để chứng thực bản sao (`TTHC-CT-01`, mã **`2.000815`**). Diện miễn hợp pháp hóa lãnh sự cụ thể theo từng quốc gia bạn kiểm tra trực tiếp tại **bộ phận Tư pháp / cơ quan đại diện ngoại giao** trước khi nộp.',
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
        'Theo **Khoản 4 Điều 25 Nghị định `23/2015/NĐ-CP`**, **KHÔNG được áp dụng thủ tục Chứng thực chữ ký (`TTHC-CT-02`, mã cấp xã `2.000884`)** đối với giấy tờ, văn bản có nội dung là **hợp đồng, giao dịch** (như hợp đồng mua bán, tặng cho, chuyển nhượng nhà đất, di chúc).\n\n' +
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
      'Hai thủ tục chứng thực phổ biến tại **Chủ tịch UBND cấp xã / TTPVHCC cấp xã** hoặc **tổ chức hành nghề công chứng** khác nhau hoàn toàn về **giấy tờ bạn cần có** *(Nghị định `23/2015/NĐ-CP` sửa đổi bởi Nghị định `280/2025/NĐ-CP` hiệu lực `01/11/2025`)*:\n\n' +
      '• **1. Chứng thực bản sao từ bản chính (`TTHC-CT-01`, mã An Giang `2.000815`):** Cần **bản chính hợp lệ** để đối chiếu *(trừ trường hợp đã xuất trình thông tin tích hợp trên `VNeID` hoặc khai thác được từ CSDL theo **Khoản 8 & Khoản 9 Điều 9 NĐ `280/2025`**)*. Phí **`2.000đ/trang`** (trang 1–2), **`1.000đ/trang`** từ trang 3 (tối đa `200.000đ/bản`).\n' +
      '• **2. Chứng thực chữ ký (`TTHC-CT-02`, mã cấp xã tại An Giang `2.000884`):** Dành cho **văn bản cá nhân tự viết** (đơn, cam kết, sơ yếu lý lịch, giấy ủy quyền không chuyển tài sản); xuất trình CCCD/`VNeID` và **ký trước mặt cán bộ** (không dùng cho hợp đồng mua bán nhà đất). Phí **`10.000đ/trường hợp`**.\n' +
      '• **Thời hạn giải quyết (Điều 7 & công bố tại An Giang):** **Ngay trong ngày** tiếp nhận; nhận hồ sơ **sau `15 giờ`** -> trả kết quả **ngày làm việc tiếp theo** *(riêng `2.000815` khi số lượng nhiều/bản chính nhiều trang/phức tạp có thể kéo dài **không quá `02 ngày làm việc`** hoặc theo thỏa thuận bằng văn bản và có **phiếu hẹn**)*.\n\n' +
      '**Cho mình hỏi một thông tin để hướng dẫn đúng quy trình:** Giấy tờ của bạn hiện thuộc trường hợp nào dưới đây ạ?',
    overrideSuggestions: [
      'Mình chỉ có bản photocopy',
      'Mình chỉ có bản photo nhưng giấy đã tích hợp trên VNeID',
      'Mình có thể lấy bản chính hợp lệ',
      'Văn bản mình tự viết cần ký xác nhận',
    ],
    pendingQuestionSignal: 'CERTIFICATION_DOC_STATE',
    preferredSectionId: null,
    scenarioMatched: true,
  };
}
