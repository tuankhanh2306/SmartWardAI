/**
 * Verified Situation-Based Residency Guidance (M2-02) for Web & Mobile:
 *   Group: LANDLORD_RESIDENCY_DOCS — Chủ trọ yêu cầu giấy tờ cư trú
 *   Distinguishes:
 *     1. Xác nhận thông tin về cư trú (CT07 — TTHC-CR-08, mã DVCQG 1.010041)
 *     2. Đăng ký tạm trú (CT01 — TTHC-CR-03, mã DVCQG 1.116789 / 1.004194)
 *     3. Thông báo lưu trú (< 30 ngày — TTHC-CR-06, mã DVCQG 2.001159)
 *     4. Chủ trọ không ký / chưa có hợp đồng thuê công chứng (NĐ 58/2026/NĐ-CP)
 *
 * Pure TypeScript module with zero runtime or storage dependencies.
 * Active statutory check date: 14/12/2026 (Thông tư 116/2026/TT-BCA hiệu lực từ 01/07/2026
 * đã thay thế Thông tư 55/2021, 56/2021, 57/2021, 66/2023 và Đ1-Đ2 TT 53/2025/TT-BCA).
 */

import {
  isSafetyBlockedReply,
  type BotReplyContextSignal,
  type ContextTurnResolution,
  type PostDecisionPresentation,
} from './chatContextTypes';

export const RESIDENCY_SOURCE_VERIFIED_DATE = '2026-12-14';

export interface VerifiedResidencySource {
  id: string;
  documentNumber: string;
  effectiveStatus: string;
  provisions: string;
  verifiedAsOf: string;
  scope: string;
  sourceUrl?: string;
}

export const RESIDENCY_LEGAL_SOURCES: VerifiedResidencySource[] = [
  {
    id: 'RES-LCT-2020-D27-28',
    documentNumber: 'Luật Cư trú số 68/2020/QH14 (Văn bản hợp nhất 06/VBHN-VPQH năm 2026)',
    effectiveStatus: 'Còn hiệu lực',
    provisions: 'Điều 27, Điều 28',
    verifiedAsOf: RESIDENCY_SOURCE_VERIFIED_DATE,
    scope:
      'Đăng ký tạm trú (TTHC-CR-03, mã DVCQG 1.116789 / 1.004194): công dân đến sinh sống tại chỗ ở hợp pháp ngoài phạm vi đơn vị hành chính cấp xã nơi đã đăng ký thường trú từ 30 ngày trở lên phải thực hiện đăng ký tạm trú tại Công an cấp xã (trong cùng xã/phường nơi thường trú thì không phải đăng ký tạm trú); thời hạn tạm trú tối đa 02 năm/lần; giải quyết 03 ngày làm việc.',
    sourceUrl: 'https://thuvienphapluat.vn/van-ban/Quyen-dan-su/Van-ban-hop-nhat-06-VBHN-VPQH-2026-Luat-Cu-tru-694354.aspx',
  },
  {
    id: 'RES-LCT-2020-D30',
    documentNumber: 'Luật Cư trú số 68/2020/QH14 (Văn bản hợp nhất 06/VBHN-VPQH năm 2026)',
    effectiveStatus: 'Còn hiệu lực',
    provisions: 'Khoản 6 Điều 2, Điều 30',
    verifiedAsOf: RESIDENCY_SOURCE_VERIFIED_DATE,
    scope:
      'Thông báo lưu trú (TTHC-CR-06, mã DVCQG 2.001159): lưu trú là việc công dân ở lại một địa điểm không phải nơi thường trú hoặc nơi tạm trú trong thời gian ít hơn 30 ngày; khi ở tại chính nơi thường trú hoặc nơi đã đăng ký tạm trú thì không phải thông báo lưu trú. Người đại diện cơ sở/chủ chỗ ở khai qua VNeID mức 2 hoặc Công an cấp xã trước 23 giờ (đến sau 23 giờ -> trước 08 giờ sáng hôm sau); miễn phí (0đ).',
    sourceUrl: 'https://thuvienphapluat.vn/van-ban/Quyen-dan-su/Van-ban-hop-nhat-06-VBHN-VPQH-2026-Luat-Cu-tru-694354.aspx',
  },
  {
    id: 'RES-ND-154-2024-58-2026',
    documentNumber: 'Nghị định 154/2024/NĐ-CP được sửa đổi, bổ sung bởi Nghị định 58/2026/NĐ-CP',
    effectiveStatus: 'NĐ 154/2024 hiệu lực từ 10/01/2025; NĐ 58/2026 ban hành 13/02/2026',
    provisions: 'Điều 4 NĐ 58/2026/NĐ-CP sửa đổi Điểm a Khoản 3 Điều 5 NĐ 154/2024/NĐ-CP',
    verifiedAsOf: RESIDENCY_SOURCE_VERIFIED_DATE,
    scope:
      'Văn bản cho thuê, cho mượn, cho ở nhờ để chứng minh chỗ ở hợp pháp khi đăng ký cư trú KHÔNG bắt buộc phải công chứng hoặc chứng thực; ưu tiên khai thác dữ liệu điện tử; gia hạn tạm trú khi chủ sở hữu đồng ý không phải nộp lại giấy tờ chứng minh chỗ ở.',
  },
  {
    id: 'RES-TT-116-2026-BCA',
    documentNumber: 'Thông tư 116/2026/TT-BCA của Bộ Công an',
    effectiveStatus:
      'Có hiệu lực từ 01/07/2026 (thay thế & bãi bỏ TT 55/2021, 56/2021, 57/2021, 66/2023/TT-BCA và Đ1-Đ2 TT 53/2025/TT-BCA)',
    provisions: 'Quy định chi tiết Luật Cư trú & hệ thống biểu mẫu CT01–CT16',
    verifiedAsOf: RESIDENCY_SOURCE_VERIFIED_DATE,
    scope:
      'Thủ tục Xác nhận thông tin về cư trú (Mẫu CT07 — TTHC-CR-08, mã DVCQG 1.010041): có giá trị sử dụng 01 năm kể từ ngày cấp (hết giá trị sớm hơn nếu thông tin cư trú thay đổi); nộp trực tuyến qua VNeID/DVCQG hoặc tại bất kỳ Công an cấp xã nào không phụ thuộc nơi cư trú; miễn phí (0đ); giải quyết không quá 1/2 ngày làm việc (tối đa 03 ngày làm việc nếu cần xác minh).',
  },
  {
    id: 'RES-TT-75-2022-BTC',
    documentNumber: 'Thông tư 75/2022/TT-BTC của Bộ Tài chính',
    effectiveStatus: 'Có hiệu lực từ 05/02/2023',
    provisions: 'Điều 3, Điều 4, Biểu mức thu lệ phí đăng ký cư trú',
    verifiedAsOf: RESIDENCY_SOURCE_VERIFIED_DATE,
    scope:
      'Lệ phí đăng ký tạm trú / gia hạn tạm trú (cá nhân, hộ gia đình): 15.000đ/lần khi nộp trực tiếp và 7.000đ/lần khi nộp trực tuyến (theo danh sách: 10.000đ trực tiếp / 5.000đ trực tuyến); miễn lệ phí với trẻ em, người cao tuổi, người khuyết tật, người có công, hộ nghèo, xã biên giới/đảo/ĐBKK. Chính sách miễn/giảm thêm qua dịch vụ công trực tuyến tùy quy định từng tỉnh/thành phố.',
  },
];

export function resolveResidencyScenario(
  resolution: ContextTurnResolution,
  reply?: BotReplyContextSignal | null
): PostDecisionPresentation | null {
  if (isSafetyBlockedReply(reply)) {
    return null;
  }

  const frame = resolution.nextFrame;
  if (frame.activeScenario !== 'LANDLORD_RESIDENCY_DOCS') {
    return null;
  }

  const purpose = frame.confirmedFacts.residencyPurpose;
  const locationRelation = frame.confirmedFacts.residencyLocationRelation;

  if (purpose === 'CONFIRM_CURRENT_RESIDENCE_CT07') {
    return {
      displayTextOverride:
        'Nếu chủ trọ chỉ cần **giấy xác nhận thông tin cư trú hiện có của bạn** (tương tự vai trò sổ hộ khẩu cũ để làm hợp đồng, kiểm tra nhân thân), giấy tờ đúng là **Giấy xác nhận thông tin về cư trú (Mẫu `CT07`)** *(thủ tục `TTHC-CR-08`, mã DVCQG `1.010041`, theo **Thông tư 116/2026/TT-BCA** hiệu lực từ `01/07/2026`)*:\n\n' +
        '• **Cơ quan giải quyết & kênh nộp:** Thực hiện trực tuyến qua **VNeID (mức độ 2)** / **Cổng DVCQG (`dichvucong.gov.vn`)** hoặc nộp trực tiếp tại **bất kỳ Công an cấp xã nào** trên cả nước (không bắt buộc về quê, không nộp ở UBND phường).\n' +
        '• **Hồ sơ:** Kê khai điện tử **Mẫu `CT01`** trên DVCQG/VNeID hoặc xuất trình CCCD/VNeID khi nộp trực tiếp.\n' +
        '• **Thời gian & lệ phí:** Giải quyết **không quá `1/2 ngày làm việc`** (tối đa **`03 ngày làm việc`** nếu cần xác minh); **miễn phí (`0đ`)**. Mẫu **`CT07` có giá trị `01 năm`** kể từ ngày cấp (hoặc hết hiệu lực sớm hơn khi thông tin cư trú thay đổi).\n' +
        '• **Lưu ý quan trọng:** Nếu hai bên đồng ý, bạn có thể xuất trình trước thông tin cư trú trên **VNeID mức 2**. Tuy nhiên, **`CT07` không thay thế nghĩa vụ đăng ký tạm trú** — nếu bạn chuyển đến sinh sống tại chỗ ở hợp pháp **ngoài phạm vi đơn vị hành chính cấp xã nơi đã đăng ký thường trú từ `30 ngày` trở lên** (Điều 27 Luật Cư trú), bạn vẫn phải làm **Đăng ký tạm trú (`CT01`)** tại Công an cấp xã.',
      overrideSuggestions: [
        'Mình thuê trọ từ 30 ngày trở lên',
        'Mình chỉ ở tạm dưới 30 ngày',
        'Chủ trọ không ký cho đăng ký tạm trú',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (purpose === 'REGISTER_TEMP_RESIDENCE_30D_PLUS') {
    if (locationRelation === 'SAME_PERMANENT_WARD' || locationRelation === 'ALREADY_REGISTERED_PLACE') {
      return {
        displayTextOverride:
          'Nếu bạn thuê trọ **trong cùng đơn vị hành chính cấp xã/phường nơi đã đăng ký thường trú** (hoặc đã có đăng ký cư trú hợp pháp tại chính chỗ đó), dù ở **từ `30 ngày` trở lên** bạn vẫn **KHÔNG thuộc diện phải đăng ký tạm trú**:\n\n' +
          '• **Căn cứ (Điều 27 Luật Cư trú — `06/VBHN-VPQH`):** Nghĩa vụ đăng ký tạm trú chỉ phát sinh khi công dân đến sinh sống tại chỗ ở hợp pháp **ngoài phạm vi đơn vị hành chính cấp xã nơi đã đăng ký thường trú** **và** trong thời hạn **từ `30 ngày` trở lên**.\n' +
          '• **Cách đáp ứng yêu cầu của chủ trọ:** Bạn có thể xuất trình thông tin cư trú trên **VNeID mức 2** nếu hai bên đồng ý, hoặc xin **Giấy xác nhận thông tin về cư trú (`Mẫu CT07`, mã `1.010041`, miễn phí `0đ`, cấp trong `1/2 ngày làm việc`)**. Nếu bạn chuyển chỗ ở hợp pháp lâu dài trong cùng xã/phường, bạn xem xét thủ tục cập nhật nơi thường trú khi đủ điều kiện.',
        overrideSuggestions: [
          'Chủ trọ cần giấy xác nhận cư trú (CT07)',
          'Chủ trọ không ký cho đăng ký tạm trú',
          'Hỏi thủ tục khác',
        ],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    if (locationRelation === 'OUTSIDE_PERMANENT_WARD' || locationRelation === 'OTHER_PLACE_NOT_REGISTERED') {
      return {
        displayTextOverride:
          'Vì bạn thuê trọ **ngoài phạm vi đơn vị hành chính cấp xã nơi đã đăng ký thường trú** và ở **từ `30 ngày` trở lên**, theo **Điều 27, 28 Luật Cư trú (`06/VBHN-VPQH`)** bạn thuộc diện phải thực hiện **Đăng ký tạm trú (Mẫu `CT01`)** *(thủ tục `TTHC-CR-03`, mã DVCQG `1.116789` / `1.004194`)* — đây là thủ tục **hoàn toàn khác** với xin giấy `CT07`:\n\n' +
          '• **Nơi tiếp nhận:** **Công an cấp xã nơi có phòng trọ**, hoặc nộp trực tuyến qua **Cổng DVCQG / VNeID (mức độ 2)** *(UBND phường không giải quyết đăng ký cư trú)*.\n' +
          '• **Hồ sơ đơn giản (Nghị định 58/2026/NĐ-CP sửa đổi Nghị định 154/2024/NĐ-CP):**\n' +
          '  1. Tờ khai thay đổi thông tin cư trú (**Mẫu `CT01`** theo Thông tư `116/2026/TT-BCA`);\n' +
          '  2. **Văn bản cho thuê, cho mượn, cho ở nhờ** của chủ trọ *(theo Điều 4 Nghị định `58/2026/NĐ-CP`, văn bản này **không bắt buộc phải công chứng hoặc chứng thực**)*;\n' +
          '  3. **Ý kiến đồng ý** của chủ sở hữu chỗ ở hợp pháp (ký xác nhận trên `CT01`, ghi trong hợp đồng hoặc **xác nhận trực tuyến qua VNeID**).\n' +
          '• **Thời hạn & kết quả:** Giải quyết trong **`03 ngày làm việc`** kể từ khi nhận đủ hồ sơ hợp lệ; thời hạn tạm trú tối đa **`02 năm`/lần** (cập nhật vào CSDL về cư trú và hiển thị trên VNeID). Gia hạn tạm trú khi chủ nhà đồng ý không cần nộp lại giấy tờ chứng minh chỗ ở.\n' +
          '• **Lệ phí (Thông tư 75/2022/TT-BTC):** Cá nhân/hộ gia đình **`15.000đ/lần`** (trực tiếp) hoặc **`7.000đ/lần`** (trực tuyến); theo danh sách `10.000đ` / `5.000đ`; **miễn lệ phí** đối với trẻ em, người cao tuổi, người khuyết tật, người có công, hộ nghèo, xã biên giới/đảo/ĐBKK *(chính sách miễn/giảm thêm khi nộp trực tuyến tùy quy định từng tỉnh/thành phố)*.',
        overrideSuggestions: [
          'Chủ trọ cần giấy xác nhận cư trú (CT07)',
          'Chủ trọ không ký cho đăng ký tạm trú',
          'Hỏi thủ tục khác',
        ],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    return {
      displayTextOverride:
        'Theo **Điều 27 Luật Cư trú (`06/VBHN-VPQH`)**, nghĩa vụ **Đăng ký tạm trú (`CT01`, mã `1.116789` / `1.004194`)** chỉ áp dụng khi đủ **cả 2 điều kiện**: sinh sống tại chỗ ở hợp pháp **ngoài phạm vi đơn vị hành chính cấp xã nơi đã đăng ký thường trú** **và** từ **`30 ngày` trở lên**:\n\n' +
        '• **Nếu khác xã/phường nơi thường trú:** Thuộc diện **Đăng ký tạm trú** tại Công an cấp xã / VNeID / DVCQG.\n' +
        '• **Nếu trong cùng xã/phường nơi thường trú:** **Không phải đăng ký tạm trú** dù thuê từ 30 ngày trở lên (nếu chủ trọ cần kiểm tra nhân thân, có thể dùng `VNeID` mức 2 hoặc xin `CT07`).\n\n' +
        '**Cho mình hỏi để kết luận đúng trường hợp của bạn:** Chỗ thuê trọ này nằm **ngoài phạm vi xã/phường nơi bạn đăng ký thường trú**, hay nằm **trong cùng xã/phường nơi thường trú** ạ?',
      overrideSuggestions: [
        'Khác xã/phường nơi thường trú',
        'Cùng xã/phường nơi thường trú',
      ],
      pendingQuestionSignal: 'RESIDENCY_LOCATION_RELATION',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (purpose === 'STAY_NOTICE_UNDER_30D') {
    if (locationRelation === 'ALREADY_REGISTERED_PLACE') {
      return {
        displayTextOverride:
          'Nếu bạn ở lại dưới `30 ngày` **tại chính nơi thường trú hoặc nơi bạn đã đăng ký tạm trú**, bạn **KHÔNG thuộc diện lưu trú** và **KHÔNG phải làm Thông báo lưu trú**:\n\n' +
          '• **Căn cứ (Khoản 6 Điều 2 và Điều 30 Luật Cư trú — `06/VBHN-VPQH`):** Lưu trú chỉ áp dụng khi công dân ở lại một địa điểm **không phải nơi thường trú hoặc nơi tạm trú của mình** trong thời gian **ít hơn `30 ngày`**.\n' +
          '• **Bước tiếp theo:** Nếu chủ nhà/cơ quan kiểm tra, bạn chỉ cần xuất trình **CCCD hoặc thông tin cư trú trên VNeID mức 2** thể hiện nơi đó đã đăng ký thường trú hoặc tạm trú hợp pháp.',
        overrideSuggestions: [
          'Chủ trọ cần giấy xác nhận cư trú (CT07)',
          'Hỏi thủ tục khác',
        ],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    if (locationRelation === 'OTHER_PLACE_NOT_REGISTERED' || locationRelation === 'OUTSIDE_PERMANENT_WARD') {
      return {
        displayTextOverride:
          'Vì bạn ở lại dưới `30 ngày` tại địa điểm **không phải nơi thường trú hoặc nơi tạm trú đã đăng ký**, bạn **không phải làm Đăng ký tạm trú (`CT01`)** mà thực hiện **Thông báo lưu trú** *(thủ tục `TTHC-CR-06`, mã DVCQG `2.001159`, theo **Khoản 6 Điều 2 và Điều 30 Luật Cư trú `06/VBHN-VPQH`**)*:\n\n' +
          '• **Ai có trách nhiệm khai báo:** **Chủ nhà trọ / đại diện cơ sở cho thuê** có trách nhiệm thông báo lưu trú với **Công an cấp xã** *(chỉ khi chủ nhà/thành viên hộ gia đình không có mặt thì người đến lưu trú tự thực hiện thông báo)*.\n' +
          '• **Thời hạn thông báo:** Trước **`23 giờ`** của ngày bắt đầu lưu trú; nếu đến sau `23 giờ` thì thông báo trước **`08 giờ` sáng ngày hôm sau**.\n' +
          '• **Cách thực hiện & lệ phí:** Khai báo nhanh qua **VNeID (mức độ 2)** mục *Thủ tục hành chính -> Thông báo lưu trú* hoặc trực tiếp tại Công an cấp xã; **hoàn toàn miễn phí (`0đ`)**. *(Chủ trọ vẫn có thể đề nghị xem CCCD/VNeID để ghi thông tin lưu trú đúng quy định.)*',
        overrideSuggestions: [
          'Mình thuê trọ từ 30 ngày trở lên',
          'Chủ trọ cần giấy xác nhận cư trú (CT07)',
          'Hỏi thủ tục khác',
        ],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    return {
      displayTextOverride:
        'Theo **Khoản 6 Điều 2 và Điều 30 Luật Cư trú (`06/VBHN-VPQH`)**, **Thông báo lưu trú (`2.001159`)** chỉ áp dụng khi đủ **cả 2 điều kiện**: ở lại một địa điểm **không phải nơi thường trú hoặc nơi tạm trú của mình** **và** thời gian **ít hơn `30 ngày`** *(nếu ở ngay tại nơi đã đăng ký thường trú hoặc đã đăng ký tạm trú thì **không phải thông báo lưu trú**)*.\n\n' +
        '**Cho mình hỏi để kết luận chính xác:** Địa điểm bạn ở dưới `30 ngày` là **nơi khác (không phải nơi thường trú hoặc nơi tạm trú đã đăng ký)**, hay là **chính nơi bạn đã đăng ký tạm trú / thường trú** ạ?',
      overrideSuggestions: [
        'Khác nơi thường trú và tạm trú',
        'Nơi đã đăng ký tạm trú / thường trú',
      ],
      pendingQuestionSignal: 'RESIDENCY_LOCATION_RELATION',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  if (purpose === 'LANDLORD_REFUSES_OR_NO_CONTRACT') {
    return {
      displayTextOverride:
        'Nếu gặp tình huống **chủ trọ chưa có hợp đồng công chứng hoặc không ký/không hợp tác đăng ký tạm trú**, bạn lưu ý 3 điểm sau theo quy định hiện hành:\n\n' +
        '1. **Không mất phí công chứng hợp đồng thuê:** Theo **Điều 4 Nghị định `58/2026/NĐ-CP`** sửa đổi **Nghị định `154/2024/NĐ-CP`**, văn bản cho thuê, cho mượn, cho ở nhờ **không bắt buộc phải công chứng hoặc chứng thực**. Chỉ cần giấy thỏa thuận thuê phòng trọ có chữ ký hai bên hoặc **chủ trọ xác nhận đồng ý trên `VNeID` / ký trên `CT01`** là đủ chứng minh chỗ ở hợp pháp.\n' +
        '2. **Không dùng `CT07` để thay đăng ký tạm trú:** Giấy xác nhận thông tin về cư trú (`CT07`, mã `1.010041`) chỉ xác nhận lịch sử/nơi cư trú hiện có (thường trú hoặc nơi ở cũ), **không thay thế nghĩa vụ đăng ký tạm trú** khi ở thuê **ngoài phạm vi cấp xã nơi thường trú từ `30 ngày` trở lên** (Điều 27 Luật Cư trú).\n' +
        '3. **Bước tiếp theo nếu chủ trọ vẫn từ chối ký/xác nhận:** Bạn **liên hệ trực tiếp Công an cấp xã** phụ trách địa bàn nơi thuê trọ (mang CCCD/VNeID và bằng chứng giao dịch/hóa đơn thuê phòng nếu có) để được hướng dẫn khai báo, xác minh thực tế cư trú đúng quy định.',
      overrideSuggestions: [
        'Mình thuê trọ từ 30 ngày trở lên',
        'Chủ trọ cần giấy xác nhận cư trú (CT07)',
        'Mình chỉ ở tạm dưới 30 ngày',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  return {
    displayTextOverride:
      'Khi **chủ trọ yêu cầu giấy tờ cư trú**, cần phân biệt rõ các thủ tục tại **Công an cấp xã** theo **địa bàn và thời gian ở** *(UBND phường không giải quyết; sổ hộ khẩu/tạm trú giấy đã hết giá trị từ `01/01/2023`, bạn cũng có thể xuất trình thông tin cư trú qua `VNeID mức 2` nếu chủ trọ đồng ý)*:\n\n' +
      '• **1. Xác nhận thông tin về cư trú (`Mẫu CT07`, mã `1.010041` — Thông tư `116/2026/TT-BCA`):** Dùng khi chủ trọ cần giấy chứng minh nơi thường trú/lịch sử cư trú hiện có của bạn. Nộp ở **bất kỳ Công an cấp xã nào** hoặc **VNeID/DVCQG**; **miễn phí (`0đ`)**, giải quyết **`1/2 ngày làm việc`** (tối đa `03 ngày` nếu xác minh), có giá trị **`01 năm`**. *Lưu ý: `CT07` không thay thế đăng ký tạm trú khi ở ngoài cấp xã thường trú từ 30 ngày trở lên.*\n' +
      '• **2. Đăng ký tạm trú (`Mẫu CT01`, mã `1.116789` / `1.004194` — Điều 27, 28 Luật Cư trú `06/VBHN-VPQH`):** Chỉ bắt buộc khi bạn sinh sống tại chỗ ở hợp pháp **ngoài phạm vi cấp xã nơi đã đăng ký thường trú** **và** **từ `30 ngày` trở lên** *(cùng xã/phường nơi thường trú thì không phải đăng ký tạm trú)*. Văn bản thuê **không bắt buộc công chứng/chứng thực** (NĐ `58/2026/NĐ-CP`), cần chủ trọ ký/xác nhận VNeID; giải quyết **`03 ngày làm việc`**, lệ phí **`15.000đ`** trực tiếp / **`7.000đ`** trực tuyến (TT `75/2022/TT-BTC`).\n' +
      '• **3. Thông báo lưu trú (`2.001159` — Khoản 6 Điều 2 & Điều 30 Luật Cư trú):** Áp dụng khi ở lại địa điểm **không phải nơi thường trú hoặc nơi tạm trú của mình** dưới **`30 ngày`** *(nếu ở ngay tại nơi đã đăng ký thường trú/tạm trú thì không phải thông báo)*; chủ nhà trọ khai qua VNeID/Công an xã **trước `23 giờ`**, **miễn phí (`0đ`)**.\n\n' +
      '**Cho mình hỏi một thông tin để hướng dẫn đúng hồ sơ:** Chủ trọ đang yêu cầu **giấy xác nhận nơi cư trú hiện tại (`CT07`)**, bạn **thuê ở từ `30 ngày` trở lên**, **chỉ ở tạm dưới `30 ngày`**, hay **chủ trọ đang từ chối ký / chưa có hợp đồng** ạ?',
    overrideSuggestions: [
      'Chủ trọ cần giấy xác nhận cư trú (CT07)',
      'Mình thuê trọ từ 30 ngày trở lên',
      'Mình chỉ ở tạm dưới 30 ngày',
      'Chủ trọ không ký cho đăng ký tạm trú',
    ],
    pendingQuestionSignal: 'RESIDENCY_DOC_PURPOSE',
    preferredSectionId: null,
    scenarioMatched: true,
  };
}
