/**
 * Verified Situation-Based Land, Environment & Construction Guidance (M2-04D) for Web & Mobile:
 *   Group: LAND_CONSTRUCTION_SITUATION — 5 mục catalog:
 *     1. TTHC-DC-02 (3.000780): Đăng ký đất đai, tài sản gắn liền với đất, cấp GCN lần đầu
 *     2. TTHC-DC-01 (3.000758): Đăng ký biến động QSDĐ / sang tên / sửa thông tin
 *     3. TTHC-MT-01 (1.010839): Đăng ký môi trường cấp xã
 *     4. TTHC-XD-01 (3.000761): Cấp giấy phép xây dựng nhà ở riêng lẻ
 *     5. TTHC-XD-02 (3.000785): Miễn GPXD & Thông báo khởi công nhà ở riêng lẻ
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
    documentNumber: 'Luật Đất đai 31/2024/QH15, Nghị định 151/2025/NĐ-CP và Nghị định 49/2026/NĐ-CP',
    effectiveStatus: 'NĐ 151/2025 hiệu lực 01/07/2025; NĐ 49/2026 hiệu lực 31/01/2026',
    provisions: 'TTHC-DC-02 (3.000780) & TTHC-DC-01 (3.000758)',
    verifiedAsOf: LAND_CONSTRUCTION_SOURCE_VERIFIED_DATE,
    scope:
      'Phân định thẩm quyền 2 cấp: Chủ tịch UBND cấp xã cấp Giấy chứng nhận lần đầu (TTHC-DC-02, 3.000780) đối với trường hợp giao đất, cho thuê, công nhận quyền sử dụng đất thuộc thẩm quyền cấp xã cho cá nhân, hộ gia đình, cộng đồng dân cư. Đăng ký biến động (sang tên, chuyển nhượng, tặng cho, thừa kế, đổi thông tin — TTHC-DC-01, 3.000758) và cung cấp dữ liệu đất đai do Văn phòng Đăng ký đất đai / Chi nhánh VPĐKĐĐ giải quyết; UBND cấp xã phối hợp xác nhận khi có yêu cầu. Tranh chấp đất đai hoặc hồ sơ tổ chức/doanh nghiệp thuộc cấp tỉnh hoặc tòa án ngoài TTHC cấp xã thông thường. Phí/thời hạn cụ thể phụ thuộc Nghị quyết HĐND và bộ TTHC từng tỉnh/thành phố (giữ trạng thái chưa xác minh cho tới khi đối chiếu địa bàn).',
    sourceUrl: 'https://dichvucong.gov.vn',
  },
  {
    id: 'LC-BVMT-ND-05-2025',
    documentNumber: 'Luật Bảo vệ môi trường 72/2020/QH14 & Nghị định 05/2025/NĐ-CP (sửa đổi Nghị định 08/2022/NĐ-CP)',
    effectiveStatus: 'NĐ 05/2025 hiệu lực từ 06/01/2025',
    provisions: 'Điều 49 Luật BVMT; Điều 32 Nghị định 08/2022 (sửa bởi NĐ 05/2025) — TTHC-MT-01 (1.010839)',
    verifiedAsOf: LAND_CONSTRUCTION_SOURCE_VERIFIED_DATE,
    scope:
      'Đăng ký môi trường cấp xã (TTHC-MT-01, 1.010839): dự án, cơ sở có phát sinh chất thải nhưng không thuộc đối tượng phải có Giấy phép môi trường nộp tại UBND cấp xã (nếu nằm trên >= 02 xã thì được chọn một UBND cấp xã). Trường hợp không phát sinh chất thải hoặc quy mô rất nhỏ đạt ngưỡng Điều 32 sửa đổi được miễn đăng ký môi trường; cơ sở xả thải quy mô lớn phải xin Giấy phép môi trường cấp tỉnh/Bộ.',
    sourceUrl: 'https://chinhphu.vn',
  },
  {
    id: 'LC-XAY-DUNG-135-ND-140',
    documentNumber: 'Luật Xây dựng 135/2025/QH15 & Nghị định 140/2025/NĐ-CP',
    effectiveStatus: 'NĐ 140/2025 hiệu lực từ 01/07/2025; Luật Xây dựng 135/2025 hiệu lực từ 01/07/2026',
    provisions: 'Điều 43 Luật Xây dựng 2025; NĐ 140/2025 — TTHC-XD-01 (3.000761) & TTHC-XD-02 (3.000785)',
    verifiedAsOf: LAND_CONSTRUCTION_SOURCE_VERIFIED_DATE,
    scope:
      'Cấp giấy phép xây dựng nhà ở riêng lẻ (TTHC-XD-01, 3.000761) phân cấp về UBND cấp xã theo NĐ 140/2025/NĐ-CP. Điều 43 Luật Xây dựng 2025: nhà ở riêng lẻ quy mô dưới 07 tầng, tổng diện tích sàn dưới 500 m², KHÔNG thuộc khu chức năng/đô thị có quy hoạch hoặc khu có quy chế quản lý kiến trúc được miễn GPXD nhưng phải gửi Thông báo khởi công (TTHC-XD-02, 3.000785) kèm tài liệu thiết kế tới UBND cấp xã trước khi khởi công. Lệ phí và quy chuẩn kiến trúc cụ thể từng địa bàn là chưa xác minh theo quy định riêng của tỉnh/thành phố.',
    sourceUrl: 'https://chinhphu.vn',
  },
];

function buildLocalityDisclaimer(localityName?: string): string {
  const areaText = localityName ? `tại **${localityName}**` : 'tại từng tỉnh/thành phố';
  return (
    `• **Lưu ý địa bàn (${localityName || 'chưa xác định tỉnh/thành phố'}):** Mức phí/lệ phí (lệ phí cấp GCN, lệ phí cấp GPXD theo Nghị quyết HĐND cấp tỉnh), quy hoạch kiến trúc địa phương và thời hạn giải quyết chi tiết ${areaText} hiện là **chưa xác minh theo biểu mức riêng của địa phương** — hệ thống **không áp mặc định một mức phí/nơi nộp chung cho mọi địa bàn**; bạn đối chiếu trực tiếp tại **UBND/TTPVHCC cấp xã** hoặc **Chi nhánh VPĐKĐĐ** nơi có thửa đất/công trình.`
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
        '• **1. Nếu sang tên / cập nhật quyền sử dụng đất (`TTHC-DC-01`, mã `3.000758`):** Hoàn tất đăng ký biến động trước tại **Văn phòng Đăng ký đất đai / Chi nhánh VPĐKĐĐ** *(hoặc UBND cấp xã nếu thuộc diện cấp sổ đỏ lần đầu `TTHC-DC-02`, mã `3.000780`)* để chủ sở hữu đứng tên hợp pháp trên Giấy chứng nhận.\n' +
        '• **2. Sau đó xử lý thủ tục xây dựng (`TTHC-XD-01` `3.000761` hoặc `TTHC-XD-02` `3.000785`):** Kiểm tra quy mô công trình (`< 7 tầng`, `< 500 m²` và khu vực quy hoạch theo Điều 43 Luật Xây dựng `135/2025/QH15`) để nộp hồ sơ **xin GPXD** hoặc **Thông báo khởi công** tại **UBND/TTPVHCC cấp xã** *(theo NĐ `140/2025/NĐ-CP`)*.\n' +
        `• **3. Nếu có hoạt động kinh doanh phát sinh chất thải (\`TTHC-MT-01\`, mã \`1.010839\`):** Kiểm tra ngưỡng miễn theo Điều 32 NĐ \`08/2022/NĐ-CP\` (sửa bởi NĐ \`05/2025/NĐ-CP\`) hoặc đăng ký môi trường tại **UBND cấp xã**.\n${localityNote}\n\n` +
        '**Cho mình hỏi bạn muốn ưu tiên làm bước nào trước** *(cấp sổ mới, sang tên, xin GPXD hay đăng ký môi trường)* để mình hướng dẫn chi tiết bước đó ạ?',
      overrideSuggestions: [
        'Mình muốn cấp sổ đỏ lần đầu',
        'Mình muốn sang tên sổ đỏ',
        'Xây nhà dưới 7 tầng ở nông thôn có cần giấy phép không?',
      ],
      pendingQuestionSignal: 'LAND_CONSTRUCTION_SCOPE',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (intent === 'LAND_DISPUTE_OR_OUT_OF_SCOPE') {
    return {
      displayTextOverride:
        'Tình huống bạn hỏi thuộc nhóm **ngoài phạm vi thủ tục cấp GCN / biến động thông thường tại bộ phận Một cửa** *(hoặc vượt thẩm quyền cấp xã)*:\n\n' +
        '• **Tranh chấp đất đai / ranh giới đất:** Không giải quyết bằng thủ tục đăng ký biến động (`TTHC-DC-01`) hay cấp mới (`TTHC-DC-02`); bước bắt buộc trước tiên là gửi đơn đề nghị **hòa giải tranh chấp đất đai tại UBND cấp xã** nơi có đất theo Luật Đất đai `31/2024/QH15` trước khi khởi kiện Tòa án hoặc đề nghị cơ quan có thẩm quyền giải quyết.\n' +
        '• **Đất doanh nghiệp / tổ chức hoặc dự án cấp tỉnh, cơ sở xả thải công nghiệp quy mô lớn:** Thuộc thẩm quyền cơ quan quản lý đất đai/môi trường **cấp tỉnh hoặc Bộ**, không nộp theo thủ tục cấp xã.\n' +
        `${localityNote}`,
      overrideSuggestions: [
        'Mình muốn sang tên sổ đỏ không tranh chấp',
        'Mình muốn cấp sổ đỏ lần đầu',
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
        '• **Phân định thẩm quyền theo NĐ `151/2025` & NĐ `49/2026`:** **Chủ tịch UBND cấp xã** có thẩm quyền cấp Giấy chứng nhận lần đầu đối với hộ gia đình, cá nhân, cộng đồng dân cư trong nước thuộc các trường hợp cấp xã quyết định giao đất, cho thuê đất, công nhận quyền sử dụng đất hoặc xác định lại diện tích đất ở. Các trường hợp thuộc thẩm quyền giao/thuê của **cấp tỉnh** hoặc đối tượng là **tổ chức/doanh nghiệp** nằm ngoài thẩm quyền cấp xã.\n' +
        '• **Lưu ý giấy tờ gốc:** Chuẩn bị đơn đăng ký đất đai, giấy tờ chứng minh nguồn gốc sử dụng đất/nhà ở và giấy tờ nhân thân (CCCD/VNeID); UBND cấp xã kiểm tra nguồn gốc, tình trạng không tranh chấp và quy hoạch.\n' +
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
    return {
      displayTextOverride:
        'Theo **Điều 43 Luật Xây dựng `135/2025/QH15`** *(hiệu lực `01/07/2026`)* và phân cấp tại **Nghị định `140/2025/NĐ-CP`**, nhà ở riêng lẻ chỉ được **miễn giấy phép xây dựng (`TTHC-XD-02`, mã `3.000785`)** khi đáp ứng **ĐỒNG THỜI** các điều kiện:\n\n' +
        '• **Quy mô:** Dưới **`07 tầng`** VÀ tổng diện tích sàn xây dựng **dưới `500 m²`**;\n' +
        '• **Vị trí quy hoạch:** **KHÔNG** thuộc khu chức năng/khu phát triển đô thị có quy hoạch chung, khu dân cư nông thôn đã xác định quy hoạch chung xã/khu kinh tế/du lịch, và **KHÔNG** thuộc khu vực đã có **quy chế quản lý kiến trúc**.\n' +
        '• **Nghĩa vụ bắt buộc khi được miễn GPXD (`TTHC-XD-02`):** Trước khi khởi công, chủ đầu tư **vẫn phải gửi Thông báo khởi công xây dựng** *(kèm tài liệu thiết kế tương ứng)* đến **UBND cấp xã / cơ quan quản lý trật tự xây dựng** tại địa bàn. Nếu thuộc khu quy hoạch hoặc quy mô từ `7 tầng` / `>= 500 m²` thì phải làm thủ tục **Cấp GPXD (`TTHC-XD-01`, mã `3.000761`)**.\n' +
        `${localityNote}`,
      overrideSuggestions: [
        'Nhà nằm trong khu đô thị có quy hoạch, cần xin GPXD',
        'Xây ở An Giang thì nộp ở đâu?',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (intent === 'BUILD_PERMIT_CHECK') {
    return {
      displayTextOverride:
        'Việc **xây dựng nhà ở riêng lẻ** thuộc diện phải **xin Giấy phép xây dựng (`TTHC-XD-01`, mã `3.000761`)** hay chỉ cần **Thông báo khởi công diện miễn GPXD (`TTHC-XD-02`, mã `3.000785`)** phụ thuộc trực tiếp vào quy mô và quy hoạch vị trí đất theo **Điều 43 Luật Xây dựng `135/2025/QH15`** và **Nghị định `140/2025/NĐ-CP`**:\n\n' +
        '• **Cơ quan giải quyết:** Theo phân định thẩm quyền 2 cấp tại **NĐ `140/2025/NĐ-CP`**, thẩm quyền tiếp nhận và giải quyết cấp GPXD nhà ở riêng lẻ / tiếp nhận thông báo khởi công được phân cấp về **UBND cấp xã** *(tại TTPVHCC cấp xã)*.\n' +
        '• **Điều kiện miễn GPXD (`3.000785`):** Nhà ở riêng lẻ **dưới `07 tầng`**, tổng diện tích sàn **dưới `500 m²`** và **không** nằm trong khu vực có quy hoạch đô thị/nông thôn/khu chức năng hoặc quy chế quản lý kiến trúc.\n' +
        `${localityNote}\n\n` +
        '**Cho mình hỏi một thông tin để phân loại đúng thủ tục:** Công trình của bạn quy mô **dưới 7 tầng / dưới 500 m² ngoài khu quy hoạch**, hay nằm **trong khu đô thị / khu có quy chế kiến trúc** ạ?',
      overrideSuggestions: [
        'Nhà ở nông thôn dưới 7 tầng, dưới 500 m², ngoài khu quy hoạch',
        'Nhà ở nằm trong khu quy hoạch đô thị cần xin giấy phép xây dựng',
        'Hỏi thủ tục khác',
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
      '• **3. Xây dựng nhà ở riêng lẻ (`TTHC-XD-01` `3.000761` / `TTHC-XD-02` `3.000785`) & Đăng ký môi trường (`TTHC-MT-01` `1.010839`):** Phân cấp về **UBND cấp xã** *(Điều 43 Luật Xây dựng `135/2025` & Điều 49 Luật BVMT)*.\n' +
      `${localityNote}\n\n` +
      '**Cho mình hỏi một thông tin để đi đúng cửa:** Bạn đang muốn **cấp sổ đỏ lần đầu**, **sang tên/sửa thông tin sổ**, **xin GPXD/thông báo khởi công**, hay **đăng ký môi trường** ạ?',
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
