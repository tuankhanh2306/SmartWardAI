/**
 * Verified Situation-Based Social Assistance Guidance (M2-02) for Web & Mobile:
 *   Group: SOCIAL_ASSISTANCE_ELIGIBILITY — Trợ cấp hưu trí xã hội vs Trợ cấp xã hội hằng tháng
 *   Starts from: "Bà mình có được hưởng trợ cấp hằng tháng không?"
 *   Distinguishes:
 *     1. Trợ cấp hưu trí xã hội hằng tháng (Luật BHXH 41/2024/QH15, NĐ 176/2025/NĐ-CP sửa bởi NĐ 335/2026/NĐ-CP, mã 1.014027)
 *     2. Trợ cấp xã hội hằng tháng (NĐ 335/2026/NĐ-CP, TTHC-BT-01, mã 1.116909)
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

export const SOCIAL_ASSISTANCE_SOURCE_VERIFIED_DATE = '2026-12-14';

export interface VerifiedSocialAssistanceSource {
  id: string;
  documentNumber: string;
  effectiveStatus: string;
  provisions: string;
  verifiedAsOf: string;
  scope: string;
  sourceUrl?: string;
}

export const SOCIAL_ASSISTANCE_LEGAL_SOURCES: VerifiedSocialAssistanceSource[] = [
  {
    id: 'SA-LUAT-BHXH-41-2024-ND-176-2025',
    documentNumber:
      'Luật Bảo hiểm xã hội 41/2024/QH15 & Nghị định 176/2025/NĐ-CP (sửa đổi bởi Nghị định 335/2026/NĐ-CP)',
    effectiveStatus:
      'Luật BHXH 41/2024 & NĐ 176/2025 hiệu lực từ 01/07/2025; NĐ 335/2026 hiệu lực từ 05/10/2026 (áp dụng mức mới từ 01/07/2026)',
    provisions: 'Điều 21–24 Luật BHXH 2024; Điều 2, Điều 3 (sửa bởi NĐ 335/2026), Điều 4 NĐ 176/2025/NĐ-CP',
    verifiedAsOf: SOCIAL_ASSISTANCE_SOURCE_VERIFIED_DATE,
    scope:
      'Trợ cấp hưu trí xã hội hằng tháng (mã TTHC cấp xã 1.014027): công dân Việt Nam từ đủ 75 tuổi trở lên, hoặc từ đủ 70 đến dưới 75 tuổi thuộc hộ nghèo/hộ cận nghèo, không hưởng lương hưu hoặc trợ cấp BHXH hằng tháng (hoặc đang hưởng thấp hơn mức trợ cấp hưu trí xã hội), có văn bản đề nghị theo Mẫu số 01. Mức chuẩn trung ương 540.000đ/tháng (HĐND cấp tỉnh có thể quyết định hỗ trợ thêm). Nếu đồng thời thuộc diện hưởng trợ cấp xã hội hằng tháng thì được hưởng chế độ có mức cao hơn. Kèm BHYT do ngân sách đóng và hỗ trợ chi phí mai táng khi qua đời.',
    sourceUrl: 'https://dichvucong.gov.vn',
  },
  {
    id: 'SA-ND-335-2026',
    documentNumber: 'Nghị định 335/2026/NĐ-CP ngày 21/08/2026 của Chính phủ quy định về chính sách trợ giúp xã hội',
    effectiveStatus: 'Hiệu lực từ 05/10/2026 (mức chuẩn áp dụng từ 01/07/2026, thay thế NĐ 20/2021/NĐ-CP & NĐ 76/2024/NĐ-CP)',
    provisions: 'Điều 4, Điều 5, Điều 6, Khoản 2 Điều 8',
    verifiedAsOf: SOCIAL_ASSISTANCE_SOURCE_VERIFIED_DATE,
    scope:
      'Trợ cấp xã hội hằng tháng (TTHC-BT-01, mã 1.116909): mức chuẩn trợ giúp xã hội chung toàn quốc 540.000đ/tháng (HĐND cấp tỉnh có thể ban hành mức cao hơn). Hệ số trung ương: người cao tuổi hộ nghèo không người phụng dưỡng 60–dưới 75 tuổi (1,5 = 810.000đ/tháng), từ đủ 75 tuổi trở lên (2,0 = 1.080.000đ/tháng), có người nhận chăm sóc tại cộng đồng (3,0 = 1.620.000đ/tháng); người khuyết tật nặng >= 60 tuổi (2,0 = 1.080.000đ/tháng), khuyết tật đặc biệt nặng >= 60 tuổi (2,5 = 1.350.000đ/tháng), dưới 60 tuổi khuyết tật nặng (1,5 = 810.000đ) / đặc biệt nặng (2,0 = 1.080.000đ). Chủ tịch UBND cấp xã giải quyết trong 07 ngày làm việc từ khi nhận đủ hồ sơ hợp lệ (Mẫu số 01), miễn lệ phí (0đ), hưởng từ tháng ký quyết định.',
    sourceUrl: 'https://chinhphu.vn',
  },
  {
    id: 'SA-ANGIANG-QD-4595-2026',
    documentNumber: 'Quyết định 4595/QĐ-UBND ngày 07/10/2026 của UBND tỉnh An Giang về TTHC lĩnh vực Bảo trợ xã hội',
    effectiveStatus: 'Còn hiệu lực năm 2026 tại An Giang',
    provisions: 'Danh mục TTHC cấp xã mã 1.014027 và 1.116909',
    verifiedAsOf: SOCIAL_ASSISTANCE_SOURCE_VERIFIED_DATE,
    scope:
      'Chuẩn hóa tiếp nhận phi địa giới và giải quyết trong 07 ngày làm việc tại Chủ tịch UBND / TTPVHCC cấp xã, qua bưu chính hoặc Cổng DVCQG cho 02 thủ tục 1.014027 (Trợ cấp hưu trí xã hội) và 1.116909 (Trợ cấp xã hội hằng tháng). Tại An Giang hiện bám sát mức chuẩn chung 540.000đ/tháng của Chính phủ (chưa ghi nhận nghị quyết riêng của HĐND tỉnh nâng mức chuẩn cao hơn trong dữ liệu đã xác minh).',
  },
];

function buildLocalityNote(mentionedAnGiang?: boolean): string {
  if (mentionedAnGiang) {
    return '*(Mức trên tính theo mức chuẩn trung ương **`540.000đ/tháng`** tại Nghị định `335/2026/NĐ-CP`; tại **An Giang** hiện bám sát khung chuẩn trung ương này và chưa ghi nhận nghị quyết riêng nâng mức hỗ trợ thêm trong dữ liệu đã xác minh — bạn nên đối chiếu lại tại UBND xã/phường nơi bà cư trú nếu địa phương mới ban hành chính sách bổ sung).*';
  }
  return '*(Lưu ý địa bàn: Đây là **mức chuẩn trung ương** theo Nghị định `335/2026/NĐ-CP`; **mức thực nhận cụ thể có thể cao hơn** nếu HĐND cấp tỉnh/thành phố nơi bà cư trú ban hành nghị quyết nâng chuẩn hoặc hỗ trợ thêm — cần xác minh theo đúng địa bàn cư trú).*';
}

function buildSubmissionFooter(procedureLabel: string, extraDocs?: string): string {
  const docsText = extraDocs
    ? `**Mẫu số 01** (ban hành kèm NĐ \`335/2026/NĐ-CP\`) + ${extraDocs} + thông tin CCCD/\`VNeID\` để đối chiếu dữ liệu dân cư.`
    : '**Mẫu số 01** (*Tờ khai đề nghị trợ cấp xã hội, trợ cấp hưu trí xã hội* theo NĐ `335/2026/NĐ-CP`) + thông tin CCCD/`VNeID` để đối chiếu CSDLQG về dân cư.';
  return (
    `• **Hồ sơ & nơi nộp (${procedureLabel}):** ${docsText} Nộp trực tiếp tại **UBND/TTPVHCC cấp xã**, qua **dịch vụ bưu chính** hoặc trực tuyến trên **Cổng DVCQG**.\n` +
    '• **Thời hạn & lệ phí:** **Chủ tịch UBND cấp xã** giải quyết trong **`07 ngày làm việc`** kể từ ngày nhận đủ hồ sơ hợp lệ *(Khoản 2 Điều 8 NĐ `335/2026/NĐ-CP` / Quyết định `4595/QĐ-UBND`)*; **lệ phí `0đ`**; hưởng từ tháng ký quyết định và được cấp **thẻ BHYT** (ngân sách đóng) + hỗ trợ chi phí mai táng theo quy định.'
  );
}

export function resolveSocialAssistanceScenario(
  resolution: ContextTurnResolution,
  reply?: BotReplyContextSignal | null
): PostDecisionPresentation | null {
  if (isSafetyBlockedReply(reply)) {
    return null;
  }

  const frame = resolution.nextFrame;
  if (frame.activeScenario !== 'SOCIAL_ASSISTANCE_ELIGIBILITY') {
    return null;
  }

  const facts = frame.confirmedFacts;
  const age = facts.socialAge;
  const hasPension = facts.socialHasPensionOrBhxh;
  const household = facts.socialHouseholdType;
  const noCaregiver = facts.socialNoCaregiver;
  const disability = facts.socialDisabilityLevel;
  const localityNote = buildLocalityNote(facts.socialMentionedAnGiang);

  // 1. Severe or extreme disability -> Social Assistance monthly allowance (1.116909), independent of age 75 or poor household
  if (disability === 'SEVERE' || disability === 'EXTREME') {
    const isExtreme = disability === 'EXTREME';
    const typeLabel = isExtreme ? 'người khuyết tật đặc biệt nặng' : 'người khuyết tật nặng';
    const seniorCoeff = isExtreme ? '2,5' : '2,0';
    const seniorAmount = isExtreme ? '1.350.000đ/tháng' : '1.080.000đ/tháng';
    const under60Coeff = isExtreme ? '2,0' : '1,5';
    const under60Amount = isExtreme ? '1.080.000đ/tháng' : '810.000đ/tháng';

    if (age === undefined) {
      return {
        displayTextOverride:
          `Vì bà có **Giấy xác nhận ${typeLabel}**, bà thuộc nhóm đối tượng xét hưởng **Trợ cấp xã hội hằng tháng** *(\`TTHC-BT-01\`, mã **\`1.116909\`**, Điều 5 & Điều 6 **Nghị định \`335/2026/NĐ-CP\`**)* — **không phụ thuộc hộ nghèo và không cần chờ đủ \`75 tuổi\`**.\n\n` +
          `• **Khung hệ số trung ương theo độ tuổi:** Từ đủ \`60 tuổi\` trở lên áp dụng hệ số **\`${seniorCoeff}\`**; dưới \`60 tuổi\` áp dụng hệ số **\`${under60Coeff}\`** *(nhân với mức chuẩn trợ giúp xã hội tại địa bàn; chưa chốt một con số tiền cụ thể khi chưa biết tuổi của bà và địa bàn cư trú)*.\n` +
          '• **Nguyên tắc hưởng:** Nếu bà đồng thời đủ điều kiện Trợ cấp hưu trí xã hội (`1.014027`), sẽ **hưởng chế độ có mức cao hơn**, không cộng dồn cả hai.\n' +
          `${buildSubmissionFooter('mã `1.116909`', 'bản sao **Giấy xác nhận mức độ khuyết tật**')}\n\n` +
          '**Cho mình hỏi thêm để tính đúng khung hưởng:** Bà năm nay **bao nhiêu tuổi** và đang cư trú ở **tỉnh/phường nào** ạ?',
        overrideSuggestions: [
          'Bà 70 tuổi, ở An Giang',
          'Bà 58 tuổi, không có lương hưu',
          'Hỏi thủ tục khác',
        ],
        pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    const isSenior = age >= 60;
    const coeff = isSenior ? seniorCoeff : under60Coeff;
    const amount = isSenior ? seniorAmount : under60Amount;

    return {
      displayTextOverride:
        `Với thông tin bà **\`${age}\` tuổi** và có **Giấy xác nhận ${typeLabel}**, bà **đủ điều kiện xét hưởng Trợ cấp xã hội hằng tháng** *(\`TTHC-BT-01\`, mã **\`1.116909\`**, Điều 5 & Điều 6 **Nghị định \`335/2026/NĐ-CP\`** hiệu lực \`05/10/2026\`)* — **không yêu cầu phải thuộc hộ nghèo hay chờ đủ \`75 tuổi\`**.\n\n` +
        `• **Mức trợ cấp theo chuẩn trung ương:** Với người ${isSenior ? 'cao tuổi (từ đủ `60 tuổi` trở lên)' : 'dưới `60 tuổi`'} là ${typeLabel}, hệ số áp dụng là **\`${coeff}\`**, tương ứng **\`${amount}\`** theo mức chuẩn trung ương \`540.000đ/tháng\`.\n` +
        `• ${localityNote}\n` +
        '• **Lưu ý:** Nếu bà đồng thời đủ điều kiện Trợ cấp hưu trí xã hội (`1.014027`), bà được **hưởng mức cao hơn** (`1.116909`), không nhận song song cả hai.\n' +
        buildSubmissionFooter('mã `1.116909`', 'bản sao **Giấy xác nhận mức độ khuyết tật**'),
      overrideSuggestions: [
        'Bà đang ở Phường Rạch Giá, An Giang',
        'Hồ sơ chứng thực giấy tờ cần bản chính không?',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // 2. Mild disability explicitly mentioned -> clarify that mild disability is ineligible under disability group, then continue checking age/pension/household
  if (disability === 'MILD') {
    const canRetireSocial =
      hasPension === false &&
      age !== undefined &&
      (age >= 75 || (age >= 70 && age < 75 && (household === 'POOR' || household === 'NEAR_POOR')));
    if (!canRetireSocial && hasPension !== true && !(household === 'POOR' && noCaregiver)) {
      return {
        displayTextOverride:
          'Người có **Giấy xác nhận khuyết tật nhẹ** **KHÔNG thuộc diện hưởng Trợ cấp xã hội hằng tháng** theo nhóm người khuyết tật *(**Nghị định `335/2026/NĐ-CP`** chỉ áp dụng trợ cấp hằng tháng cho **khuyết tật nặng** và **khuyết tật đặc biệt nặng**)*. Vì chưa đủ căn cứ áp mức hưởng, mình chưa nêu số tiền cụ thể lúc này.\n\n' +
          '• **Hướng rà soát thay thế:** Bà vẫn có thể được xét **Trợ cấp hưu trí xã hội hằng tháng** *(mã **`1.014027`**, Luật BHXH `41/2024/QH15` & NĐ `176/2025/NĐ-CP`)* nếu **từ đủ `75 tuổi`** (hoặc **`70–dưới 75 tuổi` thuộc hộ nghèo/cận nghèo**) và **không hưởng lương hưu/trợ cấp BHXH hằng tháng**; hoặc xét **`1.116909`** nếu thuộc **hộ nghèo không có người phụng dưỡng** (`>= 60 tuổi`).\n\n' +
          '**Cho mình hỏi để rà soát đúng diện:** Bà hiện **bao nhiêu tuổi**, có **lương hưu/BHXH** không và có thuộc **hộ nghèo/hộ cận nghèo** không ạ?',
        overrideSuggestions: [
          'Bà 76 tuổi, không có lương hưu',
          'Bà 72 tuổi, hộ cận nghèo, không có lương hưu',
          'Bà 72 tuổi, hộ bình thường, không có lương hưu',
        ],
        pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }
  }

  // 3. Currently receiving pension / monthly BHXH allowance
  if (hasPension === true) {
    return {
      displayTextOverride:
        'Nếu bà **đang hưởng lương hưu hoặc trợ cấp BHXH hằng tháng**, bà **không thuộc diện hưởng Trợ cấp hưu trí xã hội** *(mã **`1.014027`**, Điều 21 **Luật BHXH `41/2024/QH15`** & Điều 2 **Nghị định `176/2025/NĐ-CP`**)* — **trừ trường hợp** mức lương hưu/trợ cấp BHXH đang hưởng **thấp hơn mức chuẩn trợ cấp hưu trí xã hội** (`540.000đ/tháng` theo NĐ `335/2026/NĐ-CP`, hoặc mức cao hơn nếu HĐND cấp tỉnh có hỗ trợ thêm).\n\n' +
        '• **Trường hợp ngoại lệ cần kiểm tra thêm (`1.116909`):** Nếu bà thuộc nhóm đối tượng bảo trợ xã hội đặc thù (ví dụ có **Giấy xác nhận khuyết tật nặng/đặc biệt nặng** theo Điều 5 **Nghị định `335/2026/NĐ-CP`**), bạn mang hồ sơ tới **UBND/TTPVHCC cấp xã** để rà soát đối chiếu điều kiện hưởng Trợ cấp xã hội hằng tháng (`TTHC-BT-01`, mã `1.116909`). Vì chưa xác minh đủ điều kiện đặc thù và mức lương hưu thực tế, hệ thống không chốt mức tiền được nhận.',
      overrideSuggestions: [
        'Bà 70 tuổi, có giấy xác nhận khuyết tật nặng',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // 4. Poor elderly without caregiver (Điểm a Khoản 5 Điều 5 & Điều 6 NĐ 335/2026) -> 1.116909
  if (household === 'POOR' && noCaregiver === true) {
    if (age === undefined) {
      return {
        displayTextOverride:
          'Nếu bà thuộc **hộ nghèo và không có người có nghĩa vụ và quyền phụng dưỡng** (hoặc người phụng dưỡng đang hưởng trợ cấp xã hội hằng tháng), nếu bà từ đủ `60 tuổi` trở lên thì thuộc diện **Trợ cấp xã hội hằng tháng** *(\`TTHC-BT-01\`, mã **\`1.116909\`**, Điểm a Khoản 5 Điều 5 & Điều 6 **Nghị định \`335/2026/NĐ-CP\`**)*.\n\n' +
          '• **Hệ số theo độ tuổi (nhân mức chuẩn tại địa bàn):** Từ đủ `60` đến dưới `75 tuổi` áp dụng hệ số **`1,5`**; từ đủ `75 tuổi` trở lên áp dụng hệ số **`2,0`** *(nếu có người nhận chăm sóc, nuôi dưỡng tại cộng đồng áp dụng hệ số **`3,0`**)*. Mình chưa nêu một con số tiền cụ thể khi chưa rõ tuổi của bà và địa bàn cư trú.\n\n' +
          '**Cho mình hỏi thêm:** Bà năm nay **bao nhiêu tuổi** và đang cư trú tại **tỉnh/phường nào** ạ?',
        overrideSuggestions: [
          'Bà 68 tuổi, hộ nghèo không có người phụng dưỡng',
          'Bà 76 tuổi, hộ nghèo không có người phụng dưỡng',
          'Hỏi thủ tục khác',
        ],
        pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    if (age < 60) {
      return {
        displayTextOverride:
          `Ở độ tuổi **\`${age}\` tuổi** (dưới \`60 tuổi\`), bà **chưa thuộc nhóm người cao tuổi hộ nghèo** để hưởng trợ cấp theo Điều 5 Nghị định \`335/2026/NĐ-CP\` và **chưa đến mốc tuổi Trợ cấp hưu trí xã hội**.\n\n` +
          '• **Hướng rà soát:** Bà chỉ được xét **Trợ cấp xã hội hằng tháng (`1.116909`)** dưới `60 tuổi` nếu thuộc diện **khuyết tật nặng/đặc biệt nặng** hoặc nhóm bảo trợ đặc thù khác theo Điều 5 NĐ `335/2026/NĐ-CP`. Bạn có thể liên hệ trực tiếp **UBND cấp xã** để rà soát hồ sơ hộ nghèo và hoàn cảnh cụ thể.',
        overrideSuggestions: [
          'Bà có giấy xác nhận khuyết tật nặng',
          'Hỏi thủ tục khác',
        ],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    const is75Plus = age >= 75;
    const coeff = is75Plus ? '2,0' : '1,5';
    const amount = is75Plus ? '1.080.000đ/tháng' : '810.000đ/tháng';

    return {
      displayTextOverride:
        `Với thông tin bà **\`${age}\` tuổi**, thuộc **hộ nghèo và không có người có nghĩa vụ, quyền phụng dưỡng**, bà **đủ điều kiện xét hưởng Trợ cấp xã hội hằng tháng** *(\`TTHC-BT-01\`, mã **\`1.116909\`**, Điểm a Khoản 5 Điều 5 & Điều 6 **Nghị định \`335/2026/NĐ-CP\`** hiệu lực \`05/10/2026\`)*.\n\n` +
        `• **Mức trợ cấp theo chuẩn trung ương:** Nhóm ${is75Plus ? 'từ đủ `75 tuổi` trở lên' : 'từ đủ `60` đến dưới `75 tuổi`'} áp dụng hệ số **\`${coeff}\`**, tương ứng **\`${amount}\`** tính theo mức chuẩn trung ương \`540.000đ/tháng\` *(nếu đủ điều kiện và có người nhận chăm sóc tại cộng đồng theo Mẫu số 02 thì áp dụng hệ số \`3,0\` = \`1.620.000đ/tháng\` theo chuẩn trung ương; trường hợp đồng thời đủ điều kiện Trợ cấp hưu trí xã hội \`1.014027\` thì hưởng mức cao hơn là \`1.116909\`, không cộng dồn)*.\n` +
        `• ${localityNote}\n` +
        buildSubmissionFooter('mã `1.116909`', 'giấy tờ xác nhận thuộc **hộ nghèo** theo rà soát tại địa bàn nếu chưa đồng bộ trên CSDL'),
      overrideSuggestions: [
        'Bà đang ở Phường Rạch Giá, An Giang',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // 5. Eligible for Social Retirement Allowance (1.014027): (age >= 75 || (age >= 70 && POOR/NEAR_POOR)) && no pension
  const eligibleSocialRetirement =
    hasPension === false &&
    age !== undefined &&
    (age >= 75 || (age >= 70 && age < 75 && (household === 'POOR' || household === 'NEAR_POOR')));

  if (eligibleSocialRetirement) {
    const eligibilityConditionText =
      age >= 75
        ? `từ đủ \`75 tuổi\` trở lên (\`${age}\` tuổi) và **không hưởng lương hưu/trợ cấp BHXH hằng tháng**`
        : `từ đủ \`70\` đến dưới \`75 tuổi\` (\`${age}\` tuổi), thuộc **${household === 'POOR' ? 'hộ nghèo' : 'hộ cận nghèo'}** và **không hưởng lương hưu/trợ cấp BHXH hằng tháng**`;

    return {
      displayTextOverride:
        `Với thông tin bà ${eligibilityConditionText}, bà **đủ điều kiện xét hưởng Trợ cấp hưu trí xã hội hằng tháng** *(mã thủ tục cấp xã **\`1.014027\`**, Điều 21–24 **Luật Bảo hiểm xã hội \`41/2024/QH15\`** và **Nghị định \`176/2025/NĐ-CP\`** sửa đổi bởi **Nghị định \`335/2026/NĐ-CP\`** hiệu lực \`05/10/2026\`)*.\n\n` +
        '• **Mức trợ cấp hưu trí xã hội theo chuẩn trung ương:** **`540.000đ/tháng`** *(đã tăng từ `500.000đ` lên `540.000đ/tháng` theo NĐ `335/2026/NĐ-CP`)*.\n' +
        `• ${localityNote}\n` +
        '• **Lưu ý nếu thuộc diện cao hơn (`1.116909`):** Nếu bà còn thuộc **hộ nghèo không có người phụng dưỡng** hoặc có **Giấy xác nhận khuyết tật nặng/đặc biệt nặng**, bà sẽ được **hưởng Trợ cấp xã hội hằng tháng (`1.116909`)** với mức cao hơn thay vì `540.000đ/tháng`.\n' +
        buildSubmissionFooter('mã `1.014027`'),
      overrideSuggestions: [
        'Bà đang ở An Giang',
        'Nếu bà có giấy xác nhận khuyết tật nặng thì sao?',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // 6. Explicit ineligibility counterexamples (enough facts provided, does not qualify) -> DO NOT state payout amount
  const isNormal70To74Ineligible =
    age !== undefined &&
    age >= 70 &&
    age < 75 &&
    household === 'NORMAL' &&
    (disability === 'NONE' || disability === 'MILD' || disability === undefined);

  const isUnder70NonPoorNonDisabledIneligible =
    age !== undefined &&
    age < 70 &&
    (household === 'NORMAL' || (household === 'POOR' && noCaregiver === false)) &&
    (disability === 'NONE' || disability === 'MILD' || disability === undefined) &&
    hasPension !== undefined;

  const isUnder75MildOrNonDisabledNormal =
    age !== undefined &&
    age < 75 &&
    household === 'NORMAL' &&
    hasPension === false &&
    (disability === 'NONE' || disability === 'MILD' || disability === undefined);

  if (isNormal70To74Ineligible || isUnder70NonPoorNonDisabledIneligible || isUnder75MildOrNonDisabledNormal) {
    const mildSuffix =
      disability === 'MILD'
        ? ' Người **khuyết tật nhẹ** cũng không thuộc diện trợ cấp xã hội hằng tháng theo nhóm khuyết tật (`1.116909` chỉ xét khuyết tật **nặng** hoặc **đặc biệt nặng**).'
        : '';
    return {
      displayTextOverride:
        `Với thông tin bà **\`${age}\` tuổi**, thuộc **hộ gia đình bình thường** (không phải hộ nghèo/cận nghèo) và **không có Giấy xác nhận khuyết tật nặng hoặc đặc biệt nặng**, bà **CHƯA đủ điều kiện hưởng cả Trợ cấp hưu trí xã hội (\`1.014027\`) lẫn Trợ cấp xã hội hằng tháng (\`1.116909\`)** ở thời điểm hiện tại.${mildSuffix}\n\n` +
        '• **Lý do theo quy định:**\n' +
        '  1. **Trợ cấp hưu trí xã hội (`1.014027`, Luật BHXH `41/2024/QH15` & NĐ `176/2025/NĐ-CP`):** Hộ gia đình bình thường cần **từ đủ `75 tuổi` trở lên** *(mốc `70–dưới 75 tuổi` chỉ áp dụng cho công dân thuộc **hộ nghèo hoặc hộ cận nghèo**)*.\n' +
        '  2. **Trợ cấp xã hội hằng tháng (`1.116909`, NĐ `335/2026/NĐ-CP`):** Chỉ áp dụng cho đối tượng bảo trợ đặc thù (như người cao tuổi hộ nghèo không người phụng dưỡng từ đủ `60 tuổi`, hoặc người **khuyết tật nặng/đặc biệt nặng**).\n' +
        '• **Hướng xử lý tiếp theo:** Bà sẽ được xét **Trợ cấp hưu trí xã hội (`1.014027`)** khi **đủ `75 tuổi`** (nếu không hưởng lương hưu/BHXH hằng tháng); hoặc nếu có suy giảm khả năng tự phục vụ nặng, gia đình liên hệ **UBND cấp xã** để làm thủ tục xác định mức độ khuyết tật theo quy định.',
      overrideSuggestions: [
        'Bà 76 tuổi, không có lương hưu',
        'Bà có giấy xác nhận khuyết tật nặng',
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // 7. Age known, missing deciding conditions -> ask 1 clarifying question, DO NOT state payout amount yet
  if (age !== undefined) {
    if (age >= 75) {
      return {
        displayTextOverride:
          `Bà **\`${age}\` tuổi** đã đạt mốc tuổi để xét **Trợ cấp hưu trí xã hội hằng tháng** *(từ đủ \`75 tuổi\`, mã **\`1.014027\`**, Luật BHXH \`41/2024/QH15\` & NĐ \`176/2025/NĐ-CP\` sửa bởi NĐ \`335/2026/NĐ-CP\`)* — nhưng **chưa thể kết luận ngay hay nêu mức hưởng cụ thể** khi chưa biết điều kiện về lương hưu và diện bảo trợ.\n\n` +
          '**Cho mình hỏi một thông tin quyết định để xác định đúng chế độ:** Bà có đang hưởng **lương hưu / trợ cấp BHXH hằng tháng** không, và bà có thuộc **hộ nghèo không có người phụng dưỡng** hoặc có **Giấy xác nhận khuyết tật nặng/đặc biệt nặng** (để xét **Trợ cấp xã hội hằng tháng `1.116909`**) không ạ?',
        overrideSuggestions: [
          'Bà không có lương hưu, ở An Giang',
          'Bà đang hưởng lương hưu',
          'Bà thuộc hộ nghèo không có người phụng dưỡng',
          'Bà có giấy xác nhận khuyết tật nặng',
        ],
        pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    if (age >= 70) {
      return {
        displayTextOverride:
          `Ở độ tuổi **\`${age}\` tuổi** (từ \`70\` đến dưới \`75 tuổi\`), bà **chưa đủ mốc \`75 tuổi\` của hộ bình thường**, nên điều kiện hưởng phụ thuộc trực tiếp vào **diện hộ** và **tình trạng khuyết tật/lương hưu** *(mình chưa nêu mức tiền khi chưa xác định đúng diện và địa bàn)*:\n\n` +
          '• **Trợ cấp hưu trí xã hội (`1.014027`):** Chỉ áp dụng từ `70–dưới 75 tuổi` nếu thuộc **hộ nghèo hoặc hộ cận nghèo** và **không hưởng lương hưu/trợ cấp BHXH**.\n' +
          '• **Trợ cấp xã hội hằng tháng (`1.116909`):** Áp dụng nếu bà thuộc **hộ nghèo không người phụng dưỡng** hoặc có **Giấy xác nhận khuyết tật nặng/đặc biệt nặng**.\n\n' +
          '**Cho mình hỏi thêm để kết luận đúng hướng:** Bà có thuộc **hộ nghèo/cận nghèo** hay có **Giấy xác nhận khuyết tật nặng** không, và bà có **lương hưu/BHXH** không ạ?',
        overrideSuggestions: [
          'Bà 72 tuổi, hộ cận nghèo, không có lương hưu',
          'Bà 72 tuổi, hộ bình thường, không có lương hưu',
          'Bà có giấy xác nhận khuyết tật nặng',
          'Bà thuộc hộ nghèo không có người phụng dưỡng',
        ],
        pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    return {
      displayTextOverride:
        `Ở độ tuổi **\`${age}\` tuổi** (dưới \`70 tuổi\`), bà **chưa đến mốc tuổi xét Trợ cấp hưu trí xã hội (\`1.014027\`)** *(\`70 tuổi\` với hộ nghèo/cận nghèo; \`75 tuổi\` với hộ bình thường)* — nên hệ thống chưa nêu mức hưởng cụ thể.\n\n` +
        '• **Hướng rà soát nếu vẫn muốn kiểm tra Trợ cấp xã hội hằng tháng (`1.116909`, NĐ `335/2026/NĐ-CP`):** Bà chỉ thuộc diện xét hưởng trước tuổi `70` nếu:\n' +
        '  1. Có **Giấy xác nhận khuyết tật nặng hoặc đặc biệt nặng** (mọi độ tuổi, không phụ thuộc hộ nghèo); **hoặc**\n' +
        '  2. Từ đủ **`60 tuổi`** thuộc **hộ nghèo và không có người có nghĩa vụ, quyền phụng dưỡng**.\n\n' +
        '**Cho mình hỏi thêm:** Bà có thuộc **hộ nghèo không có người phụng dưỡng** hoặc có **Giấy xác nhận khuyết tật nặng/đặc biệt nặng** không ạ?',
      overrideSuggestions: [
        'Bà 68 tuổi, hộ nghèo không có người phụng dưỡng',
        'Bà có giấy xác nhận khuyết tật nặng',
        'Bà hộ bình thường, không khuyết tật',
      ],
      pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // 8. Opening turn ("Bà mình có được hưởng trợ cấp hằng tháng không?") -> distinguish 2 schemes, NO payout numbers yet, ask 1 deciding question
  return {
    displayTextOverride:
      'Để trả lời chính xác bà có được hưởng hay không, cần phân biệt **02 chế độ trợ cấp hằng tháng khác nhau** *(hệ thống **chưa nêu mức tiền cụ thể** cho tới khi xác minh đúng diện hưởng và địa bàn cư trú)*:\n\n' +
      '• **1. Trợ cấp hưu trí xã hội hằng tháng** *(Luật BHXH `41/2024/QH15` & Nghị định `176/2025/NĐ-CP` sửa đổi bởi Nghị định `335/2026/NĐ-CP`, mã thủ tục cấp xã **`1.014027`**)*: Dành cho công dân **từ đủ `75 tuổi` trở lên** *(hoặc từ đủ `70` đến dưới `75 tuổi` thuộc **hộ nghèo/hộ cận nghèo**)* **không hưởng lương hưu hoặc trợ cấp BHXH hằng tháng** (hoặc hưởng thấp hơn mức quy định).\n' +
      '• **2. Trợ cấp xã hội hằng tháng** *(Nghị định `335/2026/NĐ-CP`, thủ tục `TTHC-BT-01`, mã **`1.116909`**)*: Dành cho đối tượng bảo trợ đặc thù **không cần chờ đủ `75 tuổi`**, phổ biến là **người cao tuổi từ đủ `60 tuổi` thuộc hộ nghèo không có người phụng dưỡng** hoặc **người khuyết tật nặng/đặc biệt nặng** có Giấy xác nhận của Hội đồng cấp xã. *(Nếu đồng thời đủ điều kiện cả hai chế độ thì **hưởng mức cao hơn**, không cộng dồn; mức thực nhận còn phụ thuộc **HĐND cấp tỉnh** tại nơi cư trú).*\n\n' +
      '**Cho mình hỏi một thông tin để phân loại đúng chế độ:** Bà năm nay **bao nhiêu tuổi**, có đang hưởng **lương hưu/trợ cấp BHXH** không, và có thuộc **hộ nghèo/cận nghèo** hoặc có **Giấy xác nhận khuyết tật** không ạ?',
    overrideSuggestions: [
      'Bà 76 tuổi, không có lương hưu',
      'Bà 72 tuổi, hộ cận nghèo, không có lương hưu',
      'Bà 68 tuổi, hộ nghèo không có người phụng dưỡng',
      'Bà 70 tuổi, có giấy xác nhận khuyết tật nặng',
    ],
    pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
    preferredSectionId: null,
    scenarioMatched: true,
  };
}
