/**
 * Verified Situation-Based Land, Environment & Construction Guidance (M2-04D + FIX-03) for Web & Mobile:
 *   Group: LAND_CONSTRUCTION_SITUATION — 5 mục catalog:
 *     1. TTHC-DC-02 (3.000780): Đăng ký đất đai, tài sản gắn liền với đất, cấp GCN lần đầu
 *     2. TTHC-DC-01 (3.000758): Đăng ký biến động QSDĐ / sang tên / sửa thông tin
 *     3. TTHC-MT-01 (1.010839): Đăng ký môi trường cấp xã
 *     4. TTHC-XD-01 (3.000761): Cấp giấy phép xây dựng nhà ở riêng lẻ
 *     5. TTHC-XD-02 (3.000785): Miễn GPXD & Thông báo khởi công (tách rõ ngoại lệ hộ gia đình/cá nhân tại Đ48 VBHN 146/VBHN-VPQH)
 *
 * Pure TypeScript module with zero runtime or storage dependencies.
 * Active statutory check date: 14/12/2026.
 */

import {
  isSafetyBlockedReply,
  type BotReplyContextSignal,
  type ContextTurnResolution,
  type PostDecisionPresentation,
} from './chatContextFrame';

export const LAND_CONSTRUCTION_SOURCE_VERIFIED_DATE = '2026-12-14';

export type LandConstructionIntent =
  | 'FIRST_CERTIFICATE'
  | 'LAND_VARIATION_OR_UPDATE'
  | 'LAND_INFO_REQUEST'
  | 'LAND_DISPUTE_OR_OUT_OF_SCOPE'
  | 'LAND_CONTRACT_DISPUTE'
  | 'ENV_REGISTRATION'
  | 'BUILD_PERMIT_CHECK'
  | 'BUILD_EXEMPT_NOTICE'
  | 'MULTI_INTENT'
  | 'AMBIGUOUS';

export interface VerifiedLandConstructionSource {
  id: string;
  documentNumber: string;
  effectiveStatus: string;
  provisions: string;
  verifiedAsOf: string;
  scope: string;
  sourceUrl?: string;
}

export const LAND_CONSTRUCTION_LEGAL_SOURCES: VerifiedLandConstructionSource[] = [
  {
    id: 'LC-LUAT-DAT-DAI-ND-151-49',
    documentNumber:
      'Luật Đất đai 31/2024/QH15, Nghị định 151/2025/NĐ-CP, Nghị định 49/2026/NĐ-CP & Nghị quyết 04/2017/NQ-HĐTP',
    effectiveStatus:
      'Luật Đất đai 31/2024 (hiệu lực 01/08/2024); NĐ 151/2025 (hiệu lực 01/07/2025); NĐ 49/2026 (hiệu lực 31/01/2026)',
    provisions:
      'Điều 235 (Khoản 2), Khoản 47 Điều 3 Luật Đất đai 2024; Nghị quyết 04/2017/NQ-HĐTP; TTHC-DC-02 (3.000780) & TTHC-DC-01 (3.000758)',
    verifiedAsOf: LAND_CONSTRUCTION_SOURCE_VERIFIED_DATE,
    scope:
      'Chủ tịch UBND cấp xã cấp Giấy chứng nhận lần đầu (TTHC-DC-02, 3.000780) đối với trường hợp giao đất, cho thuê, công nhận quyền sử dụng đất thuộc thẩm quyền cấp xã cho cá nhân, hộ gia đình, cộng đồng dân cư. Đăng ký biến động (TTHC-DC-01, 3.000758) và cung cấp dữ liệu địa chính thuộc Văn phòng Đăng ký đất đai / Chi nhánh VPĐKĐĐ. Về tranh chấp: tranh chấp ai có quyền sử dụng đất (ranh giới, mốc giới, lấn chiếm) BẮT BUỘC hòa giải tại UBND cấp xã theo Khoản 2 Điều 235 trước khi khởi kiện; ngược lại tranh chấp hợp đồng/giao dịch liên quan QSDĐ (chuyển nhượng, đặt cọc, tặng cho) là tranh chấp dân sự/hợp đồng, KHÔNG bắt buộc hòa giải tại UBND cấp xã theo NQ 04/2017/NQ-HĐTP. Phí/thời hạn cấp tỉnh là chưa xác minh theo HĐND từng địa bàn.',
    sourceUrl: 'https://dichvucong.gov.vn',
  },
  {
    id: 'LC-BVMT-ND-05-2025',
    documentNumber: 'Luật Bảo vệ môi trường 72/2020/QH14 & Nghị định 05/2025/NĐ-CP (sửa đổi Nghị định 08/2022/NĐ-CP)',
    effectiveStatus: 'Luật BVMT 72/2020 hiệu lực 01/01/2022; NĐ 05/2025 hiệu lực từ 06/01/2025',
    provisions: 'Điều 49 Luật BVMT; Điều 32 Nghị định 08/2022 (sửa bởi NĐ 05/2025) — TTHC-MT-01 (1.010839)',
    verifiedAsOf: LAND_CONSTRUCTION_SOURCE_VERIFIED_DATE,
    scope:
      'Đăng ký môi trường cấp xã (TTHC-MT-01, 1.010839): dự án, cơ sở có phát sinh chất thải nhưng không thuộc đối tượng phải có Giấy phép môi trường nộp tại UBND cấp xã (nếu nằm trên >= 02 xã thì được chọn một UBND cấp xã). Trường hợp không phát sinh chất thải hoặc quy mô rất nhỏ đạt ngưỡng Điều 32 sửa đổi được miễn đăng ký môi trường; cơ sở xả thải quy mô lớn thuộc cấp tỉnh/Bộ.',
    sourceUrl: 'https://chinhphu.vn',
  },
  {
    id: 'LC-XAY-DUNG-135-ND-140',
    documentNumber: 'Văn bản hợp nhất 146/VBHN-VPQH (Luật Xây dựng 135/2025/QH15) & Nghị định 140/2025/NĐ-CP',
    effectiveStatus: 'NĐ 140/2025 hiệu lực 01/07/2025; Luật Xây dựng 135/2025 hiệu lực 01/07/2026 (VBHN 146/2026)',
    provisions: 'Khoản 2, Khoản 3 Điều 43 và Điểm đ Khoản 1, Khoản 3 Điều 48 VBHN 146/VBHN-VPQH; TTHC-XD-01 (3.000761) & TTHC-XD-02 (3.000785)',
    verifiedAsOf: LAND_CONSTRUCTION_SOURCE_VERIFIED_DATE,
    scope:
      'Cấp GPXD nhà ở riêng lẻ (TTHC-XD-01, 3.000761) phân cấp về UBND cấp xã theo NĐ 140/2025/NĐ-CP. Điều 43 Khoản 2 quy định miễn GPXD đối với nhà ở riêng lẻ dưới 07 tầng, tổng diện tích sàn dưới 500 m² KHÔNG thuộc khu chức năng/đô thị có quy hoạch chung hoặc khu đã có quy chế quản lý kiến trúc. Về Thông báo khởi công (Điểm đ Khoản 1 & Khoản 3 Điều 48 VBHN 146/VBHN-VPQH): NHÀ Ở RIÊNG LẺ CỦA HỘ GIA ĐÌNH, CÁ NHÂN được MIỄN gửi Thông báo khởi công — điều kiện khởi công là có GPXD (hoặc thuộc diện miễn K2 Đ43) VÀ được xây dựng trên ĐẤT Ở HỢP PHÁP. Với công trình thuộc diện miễn GPXD của CHỦ ĐẦU TƯ KHÁC (tổ chức/doanh nghiệp/dự án không phải nhà ở riêng lẻ của hộ gia đình, cá nhân), nghĩa vụ gửi Thông báo khởi công (3.000785) kèm tài liệu thiết kế áp dụng tùy từng loại công trình miễn GPXD theo khoản 3 Điều 43 và Điều 48 VBHN 146/VBHN-VPQH — chủ đầu tư không mặc nhiên đều có cùng nghĩa vụ như nhau mà phải đối chiếu điểm miễn cụ thể tại Điều 43. Lệ phí và quy chuẩn kiến trúc cụ thể từng địa bàn là chưa xác minh.',
    sourceUrl: 'https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/10/146-vbhn-vpqh.signed.pdf#page=26',
  },
];

function buildLocalityDisclaimer(localityName?: string): string {
  const areaText = localityName ? `tại **${localityName}**` : 'tại từng tỉnh/thành phố';
  return (
    `• **Lưu ý địa bàn (${localityName || 'chưa xác định tỉnh/thành phố'}):** Mức phí/lệ phí (lệ phí cấp GCN, lệ phí cấp GPXD theo Nghị quyết HĐND cấp tỉnh), quy hoạch kiến trúc địa phương và bộ thủ tục ` +
    `\`TTHC-DC-01/02\`, \`TTHC-XD-01/02\` chi tiết ${areaText} hiện là **chưa xác minh theo công bố riêng của địa phương** — hệ thống **không áp mặc định một mức phí/quy chuẩn chung**; bạn đối chiếu trực tiếp tại **UBND/TTPVHCC cấp xã** hoặc **Chi nhánh VPĐKĐĐ** nơi có đất/công trình.`
  );
}

export function resolveLandConstructionScenario(
  resolution: ContextTurnResolution,
  reply?: BotReplyContextSignal | null
): PostDecisionPresentation | null {
  if (isSafetyBlockedReply(reply)) {
    return null;
  }

  const frame = resolution.nextFrame;
  if (frame.activeScenario !== 'LAND_CONSTRUCTION_SITUATION') {
    return null;
  }

  const facts = frame.confirmedFacts;
  const intent = facts.landConstructionIntent;
  const locality = facts.socialLocalityName || (facts.socialMentionedAnGiang ? 'An Giang' : undefined);
  const localityNote = buildLocalityDisclaimer(locality);

  if (intent === 'MULTI_INTENT') {
    return {
      displayTextOverride:
        'Vì bạn đang hỏi **nhiều nhu cầu kết hợp** (liên quan đất đai và xây dựng/môi trường), cần thực hiện **tuần tự đúng cơ quan thẩm quyền** thay vì gộp chung một bộ hồ sơ:\n\n' +
        '• **1. Nếu sang tên / cập nhật quyền sử dụng đất (`TTHC-DC-01`, mã `3.000758`):** Hoàn tất đăng ký biến động trước tại **Văn phòng Đăng ký đất đai / Chi nhánh VPĐKĐĐ** *(hoặc UBND cấp xã nếu thuộc diện cấp sổ đỏ lần đầu `TTHC-DC-02`, mã `3.000780`)* để chủ sở hữu đứng tên hợp pháp trên Giấy chứng nhận **đất ở**.\n' +
        '• **2. Sau đó xử lý thủ tục xây dựng (`TTHC-XD-01` `3.000761` hoặc diện miễn tại `VBHN 146/VBHN-VPQH`):** Kiểm tra quy hoạch/quy chế kiến trúc, loại chủ thể (**hộ gia đình, cá nhân** được miễn Thông báo khởi công theo Điểm đ K1 & K3 Điều 48 nếu xây trên **đất ở hợp pháp**; với **tổ chức/chủ đầu tư khác**, nghĩa vụ gửi Thông báo khởi công `TTHC-XD-02`, mã `3.000785` phụ thuộc **từng loại công trình được miễn theo khoản 3 Điều 43** và Điều 48).\n' +
        `• **3. Nếu có hoạt động kinh doanh phát sinh chất thải (\`TTHC-MT-01\`, mã \`1.010839\`):** Kiểm tra ngưỡng miễn theo Điều 32 NĐ \`08/2022/NĐ-CP\` (sửa bởi NĐ \`05/2025/NĐ-CP\`) hoặc đăng ký môi trường tại **UBND cấp xã**.\n${localityNote}\n\n` +
        '**Cho mình hỏi bạn muốn ưu tiên làm bước nào trước** *(cấp sổ mới, sang tên, xây dựng hay đăng ký môi trường)* để mình hướng dẫn chi tiết bước đó ạ?',
      overrideSuggestions: [
        'Mình muốn cấp sổ đỏ lần đầu',
        'Mình muốn sang tên sổ đỏ',
        'Hộ gia đình xây nhà dưới 7 tầng ngoài khu quy hoạch trên đất ở hợp pháp có cần giấy phép hay thông báo khởi công không?',
      ],
      pendingQuestionSignal: 'LAND_CONSTRUCTION_SCOPE',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (intent === 'LAND_CONTRACT_DISPUTE') {
    return {
      displayTextOverride:
        'Tranh chấp bạn nêu thuộc nhóm **tranh chấp hợp đồng / giao dịch dân sự liên quan quyền sử dụng đất** *(hợp đồng chuyển nhượng, đặt cọc, tặng cho, vay thế chấp...)*:\n\n' +
        '• **Không bắt buộc hòa giải tại UBND cấp xã theo thủ tục đất đai:** Theo **Nghị quyết `04/2017/NQ-HĐTP`** của Hội đồng Thẩm phán TAND tối cao, tranh chấp giao dịch/hợp đồng liên quan quyền sử dụng đất **không phải là tranh chấp ai có quyền sử dụng đất** theo Khoản 2 Điều 235 Luật Đất đai `31/2024/QH15`, nên **không bắt buộc** phải qua thủ tục hòa giải tại UBND cấp xã trước khi khởi kiện.\n' +
        '• **Hướng xử lý:** Hai bên có thể thương lượng hoặc nộp đơn khởi kiện trực tiếp tại **Tòa án có thẩm quyền** *(kèm hợp đồng, biên nhận đặt cọc và tài liệu liên quan)*; thủ tục đăng ký biến động (`TTHC-DC-01`) không dùng để giải quyết tranh chấp hợp đồng.\n' +
        `${localityNote}`,
      overrideSuggestions: [
        'Tranh chấp ranh giới, lấn chiếm đất thì sao?',
        'Mình muốn sang tên sổ đỏ không tranh chấp',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (intent === 'LAND_DISPUTE_OR_OUT_OF_SCOPE') {
    return {
      displayTextOverride:
        'Tình huống bạn hỏi thuộc nhóm **ngoài phạm vi thủ tục Một cửa cấp GCN/biến động thông thường** *(cần phân loại đúng đường xử lý)*:\n\n' +
        '• **1. Tranh chấp ai là người có quyền sử dụng đất (ranh giới, mốc giới, lấn chiếm):** Theo **Khoản 2 Điều 235 Luật Đất đai `31/2024/QH15`**, các bên **BẮT BUỘC phải thực hiện hòa giải tranh chấp đất đai tại UBND cấp xã** nơi có đất trước khi yêu cầu cơ quan có thẩm quyền giải quyết hoặc khởi kiện Tòa án *(không giải quyết qua thủ tục biến động `TTHC-DC-01`)*.\n' +
        '• **2. Lưu ý ngoại lệ tranh chấp hợp đồng liên quan QSDĐ:** Nếu chỉ là tranh chấp hợp đồng mua bán, chuyển nhượng, đặt cọc *(không tranh chấp ranh giới/quyền sử dụng gốc)* thì theo **Nghị quyết `04/2017/NQ-HĐTP`**, **không bắt buộc** hòa giải tại UBND cấp xã trước khi khởi kiện Tòa án.\n' +
        '• **3. Đất doanh nghiệp / tổ chức hoặc cơ sở xả thải quy mô lớn:** Thuộc thẩm quyền cơ quan quản lý **cấp tỉnh hoặc Bộ**, không nộp theo thủ tục cấp xã.\n' +
        `${localityNote}`,
      overrideSuggestions: [
        'Tranh chấp hợp đồng đặt cọc mua đất thì sao?',
        'Mình muốn sang tên sổ đỏ không tranh chấp',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (intent === 'LAND_INFO_REQUEST') {
    return {
      displayTextOverride:
        'Yêu cầu **tra cứu / cung cấp thông tin, trích lục dữ liệu địa chính hoặc quy hoạch thửa đất** **khác với thủ tục cấp sổ mới (`TTHC-DC-02`) hay đăng ký biến động (`TTHC-DC-01`)**.\n\n' +
        '• **Nơi có thẩm quyền:** **Văn phòng Đăng ký đất đai / Chi nhánh VPĐKĐĐ** là đơn vị quản lý hồ sơ địa chính và cung cấp thông tin, trích lục bản đồ địa chính; **UBND cấp xã** chỉ hỗ trợ tra cứu thông tin quy hoạch/nguồn gốc quản lý trên địa bàn xã hoặc phối hợp xác nhận khi được yêu cầu.\n' +
        `${localityNote}`,
      overrideSuggestions: [
        'Mình muốn sang tên sổ đỏ',
        'Mình muốn cấp sổ đỏ lần đầu',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (intent === 'FIRST_CERTIFICATE') {
    return {
      displayTextOverride:
        'Trường hợp bạn hỏi thuộc thủ tục **Đăng ký đất đai, tài sản gắn liền với đất, cấp Giấy chứng nhận lần đầu** *(`TTHC-DC-02`, mã **`3.000780`**, Luật Đất đai `31/2024/QH15`, Nghị định `151/2025/NĐ-CP` hiệu lực `01/07/2025` & Nghị định `49/2026/NĐ-CP` hiệu lực `31/01/2026`)*:\n\n' +
        '• **Phân định thẩm quyền theo NĐ `151/2025` & NĐ `49/2026`:** **Chủ tịch UBND cấp xã** có thẩm quyền cấp Giấy chứng nhận lần đầu đối với hộ gia đình, cá nhân, cộng đồng dân cư trong nước thuộc các trường hợp cấp xã quyết định giao đất, cho thuê đất, công nhận quyền sử dụng đất hoặc xác định lại diện tích đất ở. Hồ sơ của tổ chức/doanh nghiệp hoặc thẩm quyền giao/thuê cấp tỉnh nằm ngoài thẩm quyền cấp xã.\n' +
        '• **Lưu ý giấy tờ gốc:** Chuẩn bị đơn đăng ký đất đai, giấy tờ chứng minh nguồn gốc sử dụng đất/nhà ở và giấy tờ nhân thân (CCCD/VNeID); UBND cấp xã kiểm tra nguồn gốc, tình trạng không tranh chấp và phù hợp quy hoạch.\n' +
        `${localityNote}`,
      overrideSuggestions: [
        'Sổ đã có rồi, mình muốn sang tên hoặc đổi thông tin',
        'Đất đang ở TP. Hồ Chí Minh',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (intent === 'LAND_VARIATION_OR_UPDATE') {
    return {
      displayTextOverride:
        'Vì thửa đất **đã có Giấy chứng nhận** và bạn muốn **sang tên, chuyển nhượng, tặng cho, thừa kế, thế chấp hoặc sửa/cập nhật thông tin**, đây là **Đăng ký biến động quyền sử dụng đất** *(`TTHC-DC-01`, mã **`3.000758`**)* — **không làm lại thủ tục cấp lần đầu (`TTHC-DC-02`)**:\n\n' +
        '• **Thẩm quyền giải quyết:** Phần lớn thủ tục đăng ký biến động thuộc **Văn phòng Đăng ký đất đai / Chi nhánh VPĐKĐĐ** *(theo Luật Đất đai `31/2024/QH15` & NĐ `49/2026/NĐ-CP`)*. **UBND cấp xã** tiếp nhận phối hợp hoặc xác nhận tình trạng nguồn gốc/tranh chấp khi quy trình nội bộ địa bàn có yêu cầu.\n' +
        '• **Giấy tờ cốt lõi cần rà soát:** Bản chính Giấy chứng nhận đã cấp, hợp đồng/văn bản công chứng hoặc chứng thực hợp pháp về giao dịch/thừa kế (nếu chuyển quyền), tờ khai thuế/lệ phí trước bạ và CCCD/VNeID.\n' +
        `${localityNote}`,
      overrideSuggestions: [
        'Mình muốn cấp sổ đỏ lần đầu chưa từng có sổ',
        'Đất đang ở An Giang',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (intent === 'ENV_REGISTRATION') {
    return {
      displayTextOverride:
        'Với hoạt động sản xuất, kinh doanh hoặc dự án có phát sinh chất thải, cần phân biệt **3 diện** theo **Điều 49 Luật Bảo vệ môi trường `72/2020/QH14`** và **Nghị định `05/2025/NĐ-CP`** *(sửa Điều 32 NĐ `08/2022/NĐ-CP`)*:\n\n' +
        '• **1. Đăng ký môi trường cấp xã (`TTHC-MT-01`, mã `1.010839`):** Áp dụng cho dự án/cơ sở có phát sinh chất thải nhưng **không thuộc diện phải xin Giấy phép môi trường** — nộp văn bản đăng ký tại **UBND cấp xã** *(nếu nằm trên từ 02 xã trở lên thì được chọn một UBND cấp xã)*.\n' +
        '• **2. Miễn đăng ký môi trường (Điều 32 NĐ `08/2022` sửa bởi NĐ `05/2025`):** Cơ sở **không phát sinh chất thải** hoặc phát sinh lượng nước thải, khí thải, chất thải rắn/nguy hại quy mô rất nhỏ dưới ngưỡng quy định.\n' +
        '• **3. Giấy phép môi trường (ngoài thẩm quyền cấp xã):** Cơ sở có lưu lượng xả thải/nguy cơ ô nhiễm lớn phải xin Giấy phép môi trường ở **cấp tỉnh hoặc Bộ**.\n' +
        `${localityNote}`,
      overrideSuggestions: [
        'Mình muốn xin giấy phép xây dựng nhà ở riêng lẻ',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (intent === 'BUILD_EXEMPT_NOTICE') {
    const buildSubject = facts.landBuildSubject;
    const residentialLegal = facts.landResidentialLegal;
    const planningStatus = facts.landBuildPlanningStatus;

    // 1. Non-household/non-individual investor (enterprise/organization) exempt from permit -> evaluate notice by project category under K3 Điều 43 & Điều 48
    if (buildSubject === 'ORGANIZATION_OTHER') {
      return {
        displayTextOverride:
          'Với công trình của **chủ đầu tư khác (tổ chức / doanh nghiệp / dự án — KHÔNG phải nhà ở riêng lẻ của hộ gia đình, cá nhân)** thuộc diện miễn giấy phép xây dựng theo **Điều 43 Văn bản hợp nhất `146/VBHN-VPQH` (Luật Xây dựng `135/2025/QH15`)**, nghĩa vụ thông báo khởi công **KHÔNG được miễn tự động như nhà ở riêng lẻ hộ gia đình** và **phụ thuộc từng loại công trình cụ thể**:\n\n' +
          '• **Phân loại theo khoản 3 Điều 43 & Điểm đ Khoản 1 Điều 48 VBHN `146/VBHN-VPQH`:** Ngoại lệ miễn **Thông báo khởi công (`TTHC-XD-02`, mã `3.000785`)** theo Khoản 3 Điều 48 chỉ áp dụng cho nhà ở riêng lẻ của **hộ gia đình, cá nhân**; còn với công trình miễn GPXD của **tổ chức / dự án**, việc có phải gửi **Thông báo khởi công** kèm tài liệu thiết kế trước khi khởi công đến cơ quan quản lý trật tự xây dựng tại địa bàn hay không **phụ thuộc điểm miễn tương ứng tại khoản 3 Điều 43 và Điều 48** *(cần đối chiếu đúng loại công trình/dự án, không suy diễn áp dụng một mẫu chung cho mọi công trình của tổ chức)*.\n' +
          '• **Phân cấp GPXD (`TTHC-XD-01`, `3.000761`):** Nếu công trình không thuộc điểm miễn tại Điều 43 hoặc thuộc dự án cần thẩm định chuyên ngành, thực hiện xin GPXD đúng phân cấp tại **Nghị định `140/2025/NĐ-CP`**.\n' +
          `${localityNote}`,
        overrideSuggestions: [
          'Hộ gia đình cá nhân xây nhà ở riêng lẻ thì sao?',
          'Nhà nằm trong khu đô thị có quy hoạch cần xin GPXD',
          'Hỏi thủ tục khác',
        ],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    // 2. Household/individual private dwelling explicitly confirming outside planned area & legal residential land -> Exempt BOTH GPXD and Start Notice!
    if (
      buildSubject === 'HOUSEHOLD_INDIVIDUAL' &&
      residentialLegal === 'VERIFIED_RESIDENTIAL' &&
      planningStatus === 'OUTSIDE_PLANNED_AND_ARCH'
    ) {
      return {
        displayTextOverride:
          'Theo **Khoản 2 Điều 43** và **Điểm đ Khoản 1, Khoản 3 Điều 48 Văn bản hợp nhất `146/VBHN-VPQH` (Luật Xây dựng `135/2025/QH15`, hiệu lực `01/07/2026`)**, trường hợp **hộ gia đình, cá nhân xây dựng nhà ở riêng lẻ**:\n\n' +
          '• **1. Điều kiện miễn Giấy phép xây dựng (Khoản 2 Điều 43):** Quy mô **dưới `07 tầng`**, tổng diện tích sàn **dưới `500 m²`**, **KHÔNG** thuộc khu chức năng/đô thị có quy hoạch chung, khu dân cư nông thôn đã xác định quy hoạch hoặc khu đã có **quy chế quản lý kiến trúc**.\n' +
          '• **2. Ngoại lệ miễn Thông báo khởi công (Điểm đ Khoản 1 & Khoản 3 Điều 48):** **Nhà ở riêng lẻ của hộ gia đình, cá nhân ĐƯỢC MIỄN gửi Thông báo khởi công** — không áp dụng chung nghĩa vụ nộp thông báo khởi công như chủ đầu tư tổ chức/dự án (`TTHC-XD-02` `3.000785`).\n' +
          '• **3. Điều kiện bắt buộc khi khởi công (Khoản 3 Điều 48):** Dù thuộc diện miễn GPXD và miễn thông báo khởi công, công trình **BẮT BUỘC phải xây dựng trên đất ở hợp pháp** *(đất trồng cây/nông nghiệp chưa chuyển mục đích sang đất ở không được khởi công)* và vẫn phải kiểm tra quy hoạch/quy chế kiến trúc địa bàn tại **UBND cấp xã** *(chưa xác minh cho từng xã/phường cụ thể)*.\n' +
          `${localityNote}`,
        overrideSuggestions: [
          'Công trình miễn GPXD của doanh nghiệp/tổ chức thì sao?',
          'Nếu đất chưa phải đất ở hợp pháp thì làm thế nào?',
          'Hỏi thủ tục khác',
        ],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    // 3. Missing subject, planning status, or verified residential land purpose -> DO NOT conclude just from <7 floors / <500m²! Ask 1 clarifying question.
    return {
      displayTextOverride:
        'Chưa thể kết luận ngay việc xây nhà quy mô dưới `07 tầng` / dưới `500 m²` có được miễn giấy phép hay miễn thông báo khởi công hay không chỉ từ số tầng/diện tích, vì **Khoản 2 Điều 43 & Khoản 3 Điều 48 VBHN `146/VBHN-VPQH` (Luật Xây dựng `135/2025/QH15`)** yêu cầu đủ các điều kiện sau:\n\n' +
        '• **1. Điều kiện quy hoạch & địa bàn (chưa xác minh riêng):** Chỉ miễn GPXD khi **KHÔNG** thuộc khu đô thị/khu chức năng có quy hoạch chung hoặc khu đã có **quy chế quản lý kiến trúc** — quy hoạch cụ thể từng thửa cần đối chiếu trực tiếp tại **UBND cấp xã**.\n' +
        '• **2. Phân biệt chủ thể & Thông báo khởi công (`3.000785`, Khoản 3 Điều 43 & Điều 48):** **Nhà ở riêng lẻ của hộ gia đình, cá nhân** thuộc ngoại lệ **được miễn gửi Thông báo khởi công**; ngược lại, với **công trình miễn GPXD của tổ chức / chủ đầu tư khác**, nghĩa vụ gửi **Thông báo khởi công (`TTHC-XD-02`, `3.000785`)** phụ thuộc **từng loại công trình được miễn theo khoản 3 Điều 43 và Điều 48**.\n' +
        '• **3. Điều kiện đất ở hợp pháp (Khoản 3 Điều 48):** Bắt buộc công trình xây dựng trên **đất ở hợp pháp** theo pháp luật đất đai *(chưa rõ mục đích đất ở thì chưa đủ điều kiện khởi công)*.\n' +
        `${localityNote}\n\n` +
        '**Cho mình hỏi thêm để kết luận đúng quy định:** Đây là **nhà ở riêng lẻ của hộ gia đình/cá nhân trên đất ở hợp pháp** *(ngoài khu quy hoạch)*, hay **công trình của tổ chức/doanh nghiệp**, hay thửa đất **chưa xác minh quy hoạch / mục đích đất ở** ạ?',
      overrideSuggestions: [
        'Hộ gia đình xây nhà ở riêng lẻ trên đất ở hợp pháp, ngoài khu quy hoạch',
        'Công trình miễn GPXD của doanh nghiệp / chủ đầu tư khác',
        'Đất chưa rõ quy hoạch hoặc chưa phải đất ở hợp pháp',
      ],
      pendingQuestionSignal: 'LAND_CONSTRUCTION_SCOPE',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (intent === 'BUILD_PERMIT_CHECK') {
    return {
      displayTextOverride:
        'Việc **xây dựng nhà ở riêng lẻ** thuộc diện phải **xin Giấy phép xây dựng (`TTHC-XD-01`, mã `3.000761`)** hay thuộc diện miễn theo **Điều 43 & Điều 48 Văn bản hợp nhất `146/VBHN-VPQH` (Luật Xây dựng `135/2025/QH15`)** và **Nghị định `140/2025/NĐ-CP`** phụ thuộc vào **quy mô, quy hoạch, loại đất ở hợp pháp và chủ thể xây dựng**:\n\n' +
        '• **Thẩm quyền cấp GPXD (`3.000761`):** Theo **NĐ `140/2025/NĐ-CP`**, thẩm quyền cấp GPXD nhà ở riêng lẻ được phân cấp về **UBND cấp xã** *(tại TTPVHCC cấp xã)*.\n' +
        '• **Điều kiện miễn GPXD & ngoại lệ Thông báo khởi công:** Nhà ở riêng lẻ `< 07 tầng`, `< 500 m²` và ngoài khu quy hoạch/quy chế kiến trúc được miễn GPXD (K2 Đ43). Nếu là **hộ gia đình, cá nhân** xây trên **đất ở hợp pháp**, được **miễn cả Thông báo khởi công** (Điểm đ K1 & K3 Đ48); với **tổ chức / chủ đầu tư khác**, nghĩa vụ gửi Thông báo khởi công (`TTHC-XD-02`, `3.000785`) **phụ thuộc từng loại công trình miễn GPXD theo khoản 3 Điều 43 và Điều 48**.\n' +
        `${localityNote}\n\n` +
        '**Cho mình hỏi để phân loại đúng thủ tục:** Công trình là **nhà ở của hộ gia đình/cá nhân trên đất ở hợp pháp** *(trong hay ngoài khu quy hoạch)*, hay thuộc **chủ đầu tư là tổ chức/doanh nghiệp** ạ?',
      overrideSuggestions: [
        'Hộ gia đình xây nhà dưới 7 tầng trên đất ở hợp pháp, ngoài khu quy hoạch',
        'Nhà ở nằm trong khu quy hoạch đô thị cần xin giấy phép xây dựng',
        'Công trình miễn GPXD của doanh nghiệp / chủ đầu tư khác',
      ],
      pendingQuestionSignal: 'LAND_CONSTRUCTION_SCOPE',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // AMBIGUOUS land/construction query -> explain core distinction & ask 1 scope question
  return {
    displayTextOverride:
      'Nhóm thủ tục **Địa chính – Đất đai – Môi trường – Xây dựng** có các đầu mối và thẩm quyền khác nhau tùy việc bạn cần làm:\n\n' +
      '• **1. Cấp Sổ đỏ lần đầu (`TTHC-DC-02`, mã `3.000780`):** Cho thửa đất chưa từng cấp GCN — **Chủ tịch UBND cấp xã** giải quyết với trường hợp thuộc thẩm quyền cấp xã *(NĐ `151/2025` & NĐ `49/2026`)*.\n' +
      '• **2. Đăng ký biến động / sang tên / sửa thông tin (`TTHC-DC-01`, mã `3.000758`):** Cho đất đã có sổ — giải quyết tại **Văn phòng Đăng ký đất đai / Chi nhánh VPĐKĐĐ** *(UBND cấp xã phối hợp khi có yêu cầu)*.\n' +
      '• **3. Xây dựng (`TTHC-XD-01` `3.000761` / miễn theo Đ43 & Đ48 VBHN `146/VBHN-VPQH`) & Đăng ký môi trường (`TTHC-MT-01` `1.010839`):** Phân cấp về **UBND cấp xã** *(tách rõ hộ gia đình/cá nhân với tổ chức khác)*.\n' +
      `${localityNote}\n\n` +
      '**Cho mình hỏi một thông tin để đi đúng cửa:** Bạn đang muốn **cấp sổ đỏ lần đầu**, **sang tên/sửa thông tin sổ**, **xin GPXD / kiểm tra điều kiện khởi công**, hay **đăng ký môi trường** ạ?',
    overrideSuggestions: [
      'Mình muốn cấp sổ đỏ lần đầu',
      'Mình muốn sang tên sổ đỏ',
      'Xây nhà ở riêng lẻ có cần xin giấy phép không?',
      'Đăng ký môi trường cho cơ sở kinh doanh nhỏ',
    ],
    pendingQuestionSignal: 'LAND_CONSTRUCTION_SCOPE',
    preferredSectionId: null,
    scenarioMatched: true,
  };
}
