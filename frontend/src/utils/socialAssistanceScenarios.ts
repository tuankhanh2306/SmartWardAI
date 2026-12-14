/**
 * Verified Situation-Based Social Assistance Guidance (M2-02 / M2-04C) for Web & Mobile:
 *   Group: SOCIAL_ASSISTANCE_ELIGIBILITY — Trợ cấp hưu trí xã hội vs Trợ cấp xã hội hằng tháng & 6 mã TTHC-BT/NCC
 *   Starts from: "Bà mình có được hưởng trợ cấp hằng tháng không?"
 *   Distinguishes:
 *     1. Trợ cấp hưu trí xã hội hằng tháng (Luật BHXH 41/2024/QH15, Điều 2 NĐ 176/2025/NĐ-CP sửa bởi NĐ 335/2026/NĐ-CP, mã 1.014027)
 *     2. Trợ cấp xã hội hằng tháng (NĐ 335/2026/NĐ-CP, TTHC-BT-01, mã 1.116909)
 *     3. Catalog M2-04C: TTHC-BT-01..05 & TTHC-NCC-01 (đối chiếu 6 mã)
 *
 * Pure TypeScript module with zero runtime or storage dependencies.
 * Active statutory check date: 14/12/2026.
 */

import {
  isSafetyBlockedReply,
  type BotReplyContextSignal,
  type ContextTurnResolution,
  type PostDecisionPresentation,
  type SocialSubjectRole,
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
      'Trợ cấp hưu trí xã hội hằng tháng (mã TTHC cấp xã 1.014027): công dân Việt Nam từ đủ 75 tuổi trở lên, hoặc từ đủ 70 đến dưới 75 tuổi thuộc hộ nghèo/hộ cận nghèo, không hưởng lương hưu hoặc trợ cấp BHXH hằng tháng — HOẶC đang hưởng lương hưu/trợ cấp BHXH hằng tháng nhưng THẤP HƠN mức trợ cấp hưu trí xã hội quy định tại Nghị định (Điều 2 NĐ 176/2025/NĐ-CP), có văn bản đề nghị theo Mẫu số 01. Mức chuẩn trung ương 540.000đ/tháng (HĐND cấp tỉnh có thể quyết định hỗ trợ thêm). Nếu đồng thời thuộc diện hưởng trợ cấp xã hội hằng tháng thì được hưởng chế độ có mức cao hơn. Kèm BHYT do ngân sách đóng và hỗ trợ chi phí mai táng (TTHC-BT-04, mã 1.014028).',
    sourceUrl: 'https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/7/176nd.signed.pdf#page=1',
  },
  {
    id: 'SA-ND-335-2026',
    documentNumber: 'Nghị định 335/2026/NĐ-CP ngày 21/08/2026 của Chính phủ quy định về chính sách trợ giúp xã hội',
    effectiveStatus: 'Hiệu lực từ 05/10/2026 (mức chuẩn áp dụng từ 01/07/2026, thay thế NĐ 20/2021/NĐ-CP & NĐ 76/2024/NĐ-CP)',
    provisions: 'Điều 4, Điểm a Khoản 5 Điều 5, Điều 6, Khoản 2 Điều 8',
    verifiedAsOf: SOCIAL_ASSISTANCE_SOURCE_VERIFIED_DATE,
    scope:
      'Trợ cấp xã hội hằng tháng (TTHC-BT-01, mã 1.116909): mức chuẩn trợ giúp xã hội chung toàn quốc 540.000đ/tháng (HĐND cấp tỉnh có thể ban hành mức cao hơn). Điểm a Khoản 5 Điều 5 áp dụng cho người cao tuổi thuộc hộ nghèo KHÔNG có người có nghĩa vụ và quyền phụng dưỡng HOẶC có người có nghĩa vụ và quyền phụng dưỡng nhưng người này ĐANG HƯỞNG trợ cấp xã hội hằng tháng: 60–dưới 75 tuổi (1,5 = 810.000đ/tháng), từ đủ 75 tuổi trở lên (2,0 = 1.080.000đ/tháng), đủ điều kiện sống tại cơ sở trợ giúp nhưng có người nhận chăm sóc tại cộng đồng (3,0 = 1.620.000đ/tháng). Người khuyết tật nặng >= 60 tuổi (2,0 = 1.080.000đ), đặc biệt nặng >= 60 tuổi (2,5 = 1.350.000đ); dưới 60 tuổi khuyết tật nặng (1,5 = 810.000đ) / đặc biệt nặng (2,0 = 1.080.000đ). Chủ tịch UBND cấp xã giải quyết trong 07 ngày làm việc (Mẫu số 01), 0đ lệ phí, hưởng từ tháng ký quyết định. Ngoài ra: TTHC-BT-02 (1.116910) hỗ trợ chi phí mai táng BTXH; TTHC-BT-03 (1.116907) tiếp nhận vào cơ sở trợ giúp xã hội.',
    sourceUrl: 'https://congbaocdn.chinhphu.vn/180507251028987904/2026/9/4/470340-1787910774_v1_1788515197_signed.pdf#page=1',
  },
  {
    id: 'SA-ANGIANG-QD-4595-2026',
    documentNumber: 'Quyết định 4595/QĐ-UBND ngày 07/10/2026 của UBND tỉnh An Giang về TTHC lĩnh vực Bảo trợ xã hội',
    effectiveStatus: 'Còn hiệu lực năm 2026 tại An Giang (TTHC-BT-05 mã 3.000731 đang chờ đối chiếu QĐ 4937/QĐ-UBND)',
    provisions: 'Danh mục TTHC cấp xã mã 1.014027, 1.116909, 1.116910, 1.116907, 1.014028, 3.000731 và TTHC-NCC-01 (1.009472)',
    verifiedAsOf: SOCIAL_ASSISTANCE_SOURCE_VERIFIED_DATE,
    scope:
      'Chuẩn hóa tiếp nhận phi địa giới và giải quyết trong 07 ngày làm việc tại Chủ tịch UBND / TTPVHCC cấp xã, qua bưu chính hoặc Cổng DVCQG cho 02 thủ tục 1.014027 (Trợ cấp hưu trí xã hội) và 1.116909 (TTHC-BT-01: Trợ cấp xã hội hằng tháng). Đối chiếu đủ 6 mã catalog M2-04C gồm TTHC-BT-01 (1.116909), TTHC-BT-02 (1.116910), TTHC-BT-03 (1.116907), TTHC-BT-04 (1.014028), TTHC-BT-05 (3.000731 — chờ xác minh An Giang) và TTHC-NCC-01 (1.009472). Mức thực nhận / mức hỗ trợ bổ sung theo Nghị quyết HĐND riêng tại từng tỉnh/thành phố (kể cả rà soát cập nhật mới nhất tại An Giang hoặc các tỉnh khác) đang giữ ở trạng thái chưa xác minh cho tới khi đối chiếu trực tiếp tại UBND cấp xã hoặc cổng công bố địa phương.',
  },
];

function subjectLabel(role?: SocialSubjectRole): string {
  switch (role) {
    case 'ONG':
      return 'ông';
    case 'ME':
      return 'mẹ';
    case 'BO':
      return 'bố';
    default:
      return 'bà';
  }
}

function capitalizeWord(word: string): string {
  if (!word) return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function buildLocalityNote(mentionedAnGiang?: boolean, localityName?: string): string {
  if (mentionedAnGiang) {
    return '*(Mức tiền trên là **mức chuẩn trung ương `540.000đ/tháng`** theo Nghị định `335/2026/NĐ-CP`. Tại **An Giang**, mức thực nhận / hỗ trợ bổ sung riêng từ HĐND tỉnh hiện **`chưa xác minh`** trên dữ liệu số hóa địa phương, và khoản hỗ trợ địa phương nếu có cũng **không tự động thay đổi ngưỡng đủ điều kiện hưởng chung** — vui lòng đối chiếu trực tiếp tại **UBND/TTPVHCC xã, phường** nơi cư trú).*';
  }
  if (localityName) {
    return `*(Lưu ý địa bàn **${localityName}**: Mức tiền trên là **mức chuẩn trung ương \`540.000đ/tháng\`** theo Nghị định \`335/2026/NĐ-CP\`. Mức thực nhận / hỗ trợ riêng theo Nghị quyết HĐND cấp tỉnh tại **${localityName}** hiện **\`chưa xác minh\`**, và khoản hỗ trợ thêm tại địa phương không tự suy diễn thành ngưỡng đủ điều kiện chung — cần đối chiếu trực tiếp tại **UBND/TTPVHCC cấp xã nơi cư trú**).*`;
  }
  return '*(Lưu ý địa bàn: Đây là **mức chuẩn trung ương** theo Nghị định `335/2026/NĐ-CP`; **mức thực nhận** cụ thể tại tỉnh/thành phố nơi cư trú hiện **`chưa xác minh`** vì có thể cao hơn nếu **HĐND cấp tỉnh** có nghị quyết hỗ trợ thêm, nhưng khoản địa phương không tự suy diễn thành ngưỡng đủ điều kiện hưởng — cần đối chiếu tại **UBND/TTPVHCC cấp xã** nơi cư trú).*';
}

function buildSubmissionFooter(procedureLabel: string, extraDocs?: string): string {
  const docsText = extraDocs
    ? `**Mẫu số 01** (ban hành kèm NĐ \`335/2026/NĐ-CP\`) + ${extraDocs} + thông tin CCCD/\`VNeID\` để đối chiếu dữ liệu dân cư.`
    : '**Mẫu số 01** (*Tờ khai đề nghị trợ cấp xã hội, trợ cấp hưu trí xã hội* theo NĐ `335/2026/NĐ-CP`) + thông tin CCCD/`VNeID` để đối chiếu CSDLQG về dân cư.';
  return (
    `• **Hồ sơ & nơi nộp (${procedureLabel}):** ${docsText} Nộp trực tiếp tại **UBND/TTPVHCC cấp xã**, qua **dịch vụ bưu chính** hoặc trực tuyến trên **Cổng DVCQG**.\n` +
    '• **Thời hạn, lệ phí & mốc bắt đầu hưởng:** **Chủ tịch UBND cấp xã** giải quyết trong **`07 ngày làm việc`** kể từ ngày nhận đủ hồ sơ hợp lệ *(Khoản 2 Điều 8 NĐ `335/2026/NĐ-CP` / Quyết định `4595/QĐ-UBND`)*; **lệ phí `0đ`**; thời điểm hưởng tính từ **tháng Chủ tịch UBND cấp xã ký quyết định** *(Điểm b Khoản 1 Điều 4 NĐ `176/2025/NĐ-CP` — không tính theo tháng sinh hay tháng nộp đơn)* và được cấp **thẻ BHYT** (ngân sách đóng) + hỗ trợ chi phí mai táng theo quy định.\n' +
    '• **Lưu ý mã chờ xác minh (`TTHC-BT-05`):** Thủ tục `TTHC-BT-05` (`3.000731` — hỗ trợ mai táng/đột xuất địa phương) hiện giữ trạng thái **`chưa xác minh`** tại An Giang cho tới khi đối chiếu đủ QĐ công bố địa phương.'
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
  const subj = subjectLabel(facts.socialSubjectRole);
  const Subj = capitalizeWord(subj);
  const age = facts.socialAge;
  const hasPension = facts.socialHasPensionOrBhxh;
  const pensionRelation = facts.socialPensionRelation;
  const pensionAmountVnd = facts.socialPensionAmountVnd;
  const household = facts.socialHouseholdType;
  const noCaregiver = facts.socialNoCaregiver;
  const caregiverReceivingAllowance = facts.socialCaregiverReceivingAllowance;
  const disability = facts.socialDisabilityLevel;
  const disabilityPendingCert = facts.socialDisabilityPendingCertificate;
  const localityNote = buildLocalityNote(facts.socialMentionedAnGiang, facts.socialLocalityName);

  // 0. Disability claimed WITHOUT a verified disability certificate yet (Mẫu số 01 requires certificate!) -> do NOT state payout figures yet
  if (disabilityPendingCert && disability !== 'SEVERE' && disability !== 'EXTREME') {
    return {
      displayTextOverride:
        `Nếu ${subj} **chưa có Giấy xác nhận mức độ khuyết tật** do **Hội đồng xác định mức độ khuyết tật cấp xã** cấp, ${subj} **chưa đủ căn cứ pháp lý nộp Mẫu số 01** *(Tờ khai NĐ \`335/2026/NĐ-CP\` yêu cầu điền số, ngày cấp, dạng tật và mức độ khuyết tật)* để hưởng **Trợ cấp xã hội hằng tháng (\`TTHC-BT-01\`, mã \`1.116909\`)** theo diện khuyết tật.\n\n` +
        '• **Bước cần làm trước tiên:** Gia đình nộp đơn đề nghị **UBND cấp xã thành lập Hội đồng xác định mức độ khuyết tật** để đánh giá và cấp **Giấy xác nhận khuyết tật** *(chỉ diện **nặng** hoặc **đặc biệt nặng** mới thuộc nhóm hưởng trợ cấp hằng tháng)*.\n' +
        '• **Hướng rà soát song song (nếu cao tuổi):** Nếu đồng thời thuộc diện **người cao tuổi (`>= 75 tuổi`, hoặc `70–dưới 75 tuổi` hộ nghèo/cận nghèo)** và không có lương hưu (hoặc lương hưu thấp hơn mức quy định theo Điều 2 NĐ `176/2025/NĐ-CP`), vẫn có thể xem xét **Trợ cấp hưu trí xã hội (`1.014027`)**.\n\n' +
        `**Cho mình hỏi thêm:** ${Subj} năm nay **bao nhiêu tuổi**, có thuộc **hộ nghèo/cận nghèo** hoặc đang hưởng **lương hưu/BHXH** không để mình kiểm tra song song trong lúc chờ giám định khuyết tật ạ?`,
      overrideSuggestions: [
        `${Subj} 76 tuổi, không có lương hưu`,
        `${Subj} 55 tuổi, chỉ đang chờ xác nhận khuyết tật`,
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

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
          `Vì ${subj} có **Giấy xác nhận ${typeLabel}**, ${subj} thuộc nhóm đối tượng xét hưởng **Trợ cấp xã hội hằng tháng** *(\`TTHC-BT-01\`, mã **\`1.116909\`**, Điều 5 & Điều 6 **Nghị định \`335/2026/NĐ-CP\`**)* — **không phụ thuộc hộ nghèo và không cần chờ đủ \`75 tuổi\`**.\n\n` +
          `• **Khung hệ số trung ương theo độ tuổi:** Từ đủ \`60 tuổi\` trở lên áp dụng hệ số **\`${seniorCoeff}\`**; dưới \`60 tuổi\` áp dụng hệ số **\`${under60Coeff}\`** *(nhân với mức chuẩn trợ giúp xã hội tại địa bàn; chưa chốt một con số tiền cụ thể khi chưa biết tuổi của ${subj} và địa bàn cư trú)*.\n` +
          `• **Nguyên tắc hưởng:** Nếu ${subj} đồng thời đủ điều kiện Trợ cấp hưu trí xã hội (\`1.014027\`), sẽ **hưởng chế độ có mức cao hơn**, không cộng dồn cả hai.\n` +
          `${buildSubmissionFooter('mã `1.116909`', 'bản sao **Giấy xác nhận mức độ khuyết tật**')}\n\n` +
          `**Cho mình hỏi thêm để tính đúng khung hưởng:** ${Subj} năm nay **bao nhiêu tuổi** và đang cư trú ở **tỉnh/phường nào** ạ?`,
        overrideSuggestions: [
          `${Subj} 70 tuổi, ở An Giang`,
          `${Subj} 58 tuổi, không có lương hưu`,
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
        `Với thông tin ${subj} **\`${age}\` tuổi** và có **Giấy xác nhận ${typeLabel}**, ${subj} **đủ điều kiện xét hưởng Trợ cấp xã hội hằng tháng** *(\`TTHC-BT-01\`, mã **\`1.116909\`**, Điều 5 & Điều 6 **Nghị định \`335/2026/NĐ-CP\`** hiệu lực \`05/10/2026\`)* — **không yêu cầu phải thuộc hộ nghèo hay chờ đủ \`75 tuổi\`**.\n\n` +
        `• **Mức trợ cấp theo chuẩn trung ương:** Với người ${isSenior ? 'cao tuổi (từ đủ `60 tuổi` trở lên)' : 'dưới `60 tuổi`'} là ${typeLabel}, hệ số áp dụng là **\`${coeff}\`**, tương ứng **\`${amount}\`** theo mức chuẩn trung ương \`540.000đ/tháng\`.\n` +
        `• ${localityNote}\n` +
        `• **Lưu ý:** Nếu ${subj} đồng thời đủ điều kiện Trợ cấp hưu trí xã hội (\`1.014027\`), ${subj} được **hưởng mức cao hơn** (\`1.116909\`), không nhận song song cả hai.\n` +
        buildSubmissionFooter('mã `1.116909`', 'bản sao **Giấy xác nhận mức độ khuyết tật**'),
      overrideSuggestions: [
        `${Subj} đang ở Phường Rạch Giá, An Giang`,
        `${Subj} đang ở TP. Hồ Chí Minh`,
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // 2. Mild disability explicitly mentioned -> clarify that mild disability is ineligible under disability group
  if (disability === 'MILD') {
    const canRetireSocial =
      (hasPension === false || pensionRelation === 'BELOW_THRESHOLD') &&
      age !== undefined &&
      (age >= 75 || (age >= 70 && age < 75 && (household === 'POOR' || household === 'NEAR_POOR')));
    if (
      !canRetireSocial &&
      hasPension !== true &&
      !(household === 'POOR' && (noCaregiver === true || caregiverReceivingAllowance === true))
    ) {
      return {
        displayTextOverride:
          'Người có **Giấy xác nhận khuyết tật nhẹ** **KHÔNG thuộc diện hưởng Trợ cấp xã hội hằng tháng** theo nhóm người khuyết tật *(**Nghị định `335/2026/NĐ-CP`** chỉ áp dụng trợ cấp hằng tháng cho **khuyết tật nặng** và **khuyết tật đặc biệt nặng**)*. Vì chưa đủ căn cứ áp mức hưởng, mình chưa nêu số tiền cụ thể lúc này.\n\n' +
          `• **Hướng rà soát thay thế:** ${Subj} vẫn có thể được xét **Trợ cấp hưu trí xã hội hằng tháng** *(mã **\`1.014027\`**, Luật BHXH \`41/2024/QH15\` & Điều 2 NĐ \`176/2025/NĐ-CP\`)* nếu **từ đủ \`75 tuổi\`** (hoặc **\`70–dưới 75 tuổi\` thuộc hộ nghèo/cận nghèo**) và **không hưởng lương hưu/trợ cấp BHXH hằng tháng — hoặc đang hưởng thấp hơn mức trợ cấp hưu trí xã hội quy định**; hoặc xét **\`1.116909\`** nếu thuộc **hộ nghèo không có người phụng dưỡng hoặc người phụng dưỡng đang hưởng trợ cấp xã hội hằng tháng** (\`>= 60 tuổi\`).\n\n` +
          `**Cho mình hỏi để rà soát đúng diện:** ${Subj} hiện **bao nhiêu tuổi**, có **lương hưu/BHXH** không *(nếu có thì mức bao nhiêu/tháng)* và có thuộc **hộ nghèo/hộ cận nghèo** không ạ?`,
        overrideSuggestions: [
          `${Subj} 76 tuổi, không có lương hưu`,
          `${Subj} 72 tuổi, hộ cận nghèo, không có lương hưu`,
          `${Subj} 72 tuổi, hộ bình thường, không có lương hưu`,
        ],
        pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }
  }

  // 3. Poor elderly qualifying under Điểm a Khoản 5 Điều 5 NĐ 335/2026 (no caregiver OR caregiver receiving monthly social assistance) -> 1.116909
  const qualifiesPoorCaregiverClause =
    household === 'POOR' && (noCaregiver === true || caregiverReceivingAllowance === true);

  if (qualifiesPoorCaregiverClause) {
    const reasonText =
      caregiverReceivingAllowance && !noCaregiver
        ? '**hộ nghèo có người có nghĩa vụ, quyền phụng dưỡng nhưng người đó đang hưởng trợ cấp xã hội hằng tháng**'
        : noCaregiver && caregiverReceivingAllowance
          ? '**hộ nghèo không có người phụng dưỡng / người phụng dưỡng đang hưởng trợ cấp xã hội hằng tháng**'
          : '**hộ nghèo và không có người có nghĩa vụ, quyền phụng dưỡng**';

    if (age === undefined) {
      return {
        displayTextOverride:
          `Vì ${subj} thuộc diện ${reasonText} *(Điểm a Khoản 5 Điều 5 & Điều 6 **Nghị định \`335/2026/NĐ-CP\`** hiệu lực \`05/10/2026\`)*, nếu ${subj} từ đủ \`60 tuổi\` trở lên thì thuộc diện xét hưởng **Trợ cấp xã hội hằng tháng** *(\`TTHC-BT-01\`, mã **\`1.116909\`**)*.\n\n` +
          `• **Hệ số theo độ tuổi (nhân mức chuẩn tại địa bàn):** Từ đủ \`60\` đến dưới \`75 tuổi\` áp dụng hệ số **\`1,5\`**; từ đủ \`75 tuổi\` trở lên áp dụng hệ số **\`2,0\`** *(trường hợp đủ điều kiện sống tại cơ sở trợ giúp nhưng có người nhận chăm sóc tại cộng đồng áp dụng hệ số **\`3,0\`**)*. Mình chưa chốt một con số tiền cụ thể khi chưa rõ tuổi của ${subj} và địa bàn cư trú.\n\n` +
          `**Cho mình hỏi thêm:** ${Subj} năm nay **bao nhiêu tuổi** và đang cư trú tại **tỉnh/phường nào** ạ?`,
        overrideSuggestions: [
          `${Subj} 68 tuổi, hộ nghèo không có người phụng dưỡng`,
          `${Subj} 76 tuổi, hộ nghèo, con đang hưởng trợ cấp xã hội hằng tháng`,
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
          `Ở độ tuổi **\`${age}\` tuổi** (dưới \`60 tuổi\`), ${subj} **chưa thuộc nhóm người cao tuổi hộ nghèo** để hưởng trợ cấp theo Điểm a Khoản 5 Điều 5 Nghị định \`335/2026/NĐ-CP\` và **chưa đến mốc tuổi Trợ cấp hưu trí xã hội**.\n\n` +
          `• **Hướng rà soát:** ${Subj} chỉ được xét **Trợ cấp xã hội hằng tháng (\`1.116909\`)** dưới \`60 tuổi\` nếu thuộc diện **khuyết tật nặng/đặc biệt nặng** hoặc nhóm bảo trợ đặc thù khác theo Điều 5 NĐ \`335/2026/NĐ-CP\`. Bạn có thể liên hệ trực tiếp **UBND cấp xã** để rà soát hồ sơ hộ nghèo và hoàn cảnh cụ thể.`,
        overrideSuggestions: [
          `${Subj} có giấy xác nhận khuyết tật nặng`,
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
        `Với thông tin ${subj} **\`${age}\` tuổi**, thuộc ${reasonText}, ${subj} **đủ điều kiện xét hưởng Trợ cấp xã hội hằng tháng** *(\`TTHC-BT-01\`, mã **\`1.116909\`**, Điểm a Khoản 5 Điều 5 & Điều 6 **Nghị định \`335/2026/NĐ-CP\`** hiệu lực \`05/10/2026\`)*.\n\n` +
        `• **Mức trợ cấp theo chuẩn trung ương:** Nhóm ${is75Plus ? 'từ đủ `75 tuổi` trở lên' : 'từ đủ `60` đến dưới `75 tuổi`'} áp dụng hệ số **\`${coeff}\`**, tương ứng **\`${amount}\`** tính theo mức chuẩn trung ương \`540.000đ/tháng\` *(nếu có người nhận chăm sóc, nuôi dưỡng tại cộng đồng theo Mẫu số 02 thì áp dụng hệ số \`3,0\` = \`1.620.000đ/tháng\` theo chuẩn trung ương; trường hợp đồng thời đủ điều kiện Trợ cấp hưu trí xã hội \`1.014027\` thì hưởng mức cao hơn là \`1.116909\`, không cộng dồn)*.\n` +
        `• ${localityNote}\n` +
        buildSubmissionFooter('mã `1.116909`', 'giấy tờ xác nhận thuộc **hộ nghèo** theo rà soát tại địa bàn nếu chưa đồng bộ trên CSDL'),
      overrideSuggestions: [
        `${Subj} đang ở Phường Rạch Giá, An Giang`,
        `${Subj} đang ở TP. Hồ Chí Minh`,
        'Hỏi thủ tục khác',
      ],
      pendingQuestionSignal: null,
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // 4. Currently receiving pension / monthly BHXH allowance (Điều 2 NĐ 176/2025/NĐ-CP exception check!)
  if (hasPension === true) {
    const formattedPension = pensionAmountVnd
      ? ` (\`${pensionAmountVnd.toLocaleString('vi-VN')}đ/tháng\`)`
      : '';

    // 4a. User stated pension/BHXH without stating the monthly amount -> MUST ask the amount before concluding!
    if (pensionRelation === undefined) {
      return {
        displayTextOverride:
          `Việc ${subj} **đang hưởng lương hưu hoặc trợ cấp BHXH hằng tháng** **chưa tự động loại trừ quyền xét Trợ cấp hưu trí xã hội (\`1.014027\`)**. Theo **Điều 2 Nghị định \`176/2025/NĐ-CP\`** *(sửa đổi mức chuẩn tại **Nghị định \`335/2026/NĐ-CP\`**)*, người từ đủ \`75 tuổi\` (hoặc \`70–dưới 75 tuổi\` thuộc hộ nghèo/cận nghèo) **vẫn thuộc diện xét hưởng nếu khoản lương hưu/trợ cấp BHXH đang hưởng THẤP HƠN mức trợ cấp hưu trí xã hội quy định**.\n\n` +
          `• **Lưu ý:** Nếu chưa đối chiếu được mức lương hưu thực tế đang nhận và quy định địa bàn, hệ thống chưa kết luận loại trừ hay chốt số tiền được nhận.\n\n` +
          `**Cho mình hỏi một thông tin để kết luận đúng:** Mức **lương hưu / trợ cấp BHXH hằng tháng** ${subj} đang hưởng hiện là **bao nhiêu đồng/tháng** *(thấp hơn, bằng hay cao hơn \`540.000đ/tháng\`)* ạ?`,
        overrideSuggestions: [
          'Lương hưu 400.000đ/tháng',
          'Lương hưu 540.000đ/tháng',
          'Lương hưu 3 triệu/tháng',
          `${Subj} có giấy xác nhận khuyết tật nặng`,
        ],
        pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    // 4b. Pension strictly BELOW 540.000đ/tháng
    if (pensionRelation === 'BELOW_THRESHOLD') {
      if (age === undefined) {
        return {
          displayTextOverride:
            `Vì mức lương hưu/trợ cấp BHXH${formattedPension} của ${subj} đang **thấp hơn mức chuẩn trợ cấp hưu trí xã hội trung ương (\`540.000đ/tháng\` theo NĐ \`335/2026/NĐ-CP\`)**, theo **Điều 2 Nghị định \`176/2025/NĐ-CP\`**, ${subj} **đạt điều kiện về mức lương hưu** để xét **Trợ cấp hưu trí xã hội (\`1.014027\`)** — nhưng vẫn cần **đủ mốc tuổi (\`>= 75 tuổi\`, hoặc \`70–dưới 75 tuổi\` thuộc hộ nghèo/hộ cận nghèo)**.\n\n` +
            `**Cho mình hỏi thêm:** ${Subj} năm nay **bao nhiêu tuổi**, có thuộc **hộ nghèo/cận nghèo** không và đang cư trú ở **tỉnh/phường nào** ạ?`,
          overrideSuggestions: [
            `${Subj} 76 tuổi, ở An Giang`,
            `${Subj} 72 tuổi, hộ cận nghèo`,
            `${Subj} 72 tuổi, hộ bình thường`,
          ],
          pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      const ageMeetsRetirementThreshold =
        age >= 75 || (age >= 70 && age < 75 && (household === 'POOR' || household === 'NEAR_POOR'));

      if (ageMeetsRetirementThreshold) {
        return {
          displayTextOverride:
            `Dù ${subj} đang hưởng lương hưu/trợ cấp BHXH${formattedPension}, nhưng vì khoản đang hưởng **thấp hơn mức chuẩn trợ cấp hưu trí xã hội quy định (\`540.000đ/tháng\`)** và ${subj} **\`${age}\` tuổi**, theo **Điều 2 Nghị định \`176/2025/NĐ-CP\`** *(sửa bởi **Nghị định \`335/2026/NĐ-CP\`**)*, ${subj} **VẪN THUỘC DIỆN xét hưởng Trợ cấp hưu trí xã hội hằng tháng** *(mã cấp xã **\`1.014027\`**)*.\n\n` +
            '• **Mức chuẩn trợ cấp hưu trí xã hội trung ương:** **`540.000đ/tháng`** *(cơ quan UBND cấp xã sẽ đối chiếu hồ sơ hưởng BHXH hiện tại khi giải quyết theo quy định)*.\n' +
            `• ${localityNote}\n` +
            buildSubmissionFooter('mã `1.014027`', 'giấy tờ thể hiện **mức lương hưu / trợ cấp BHXH hằng tháng đang hưởng**'),
          overrideSuggestions: [
            `${Subj} đang ở An Giang`,
            `${Subj} đang ở TP. Hồ Chí Minh`,
            'Hỏi thủ tục khác',
          ],
          pendingQuestionSignal: null,
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      // Below threshold pension, but age/household not enough (or unknown household at 70-74)
      if (age >= 70 && age < 75 && household === undefined) {
        return {
          displayTextOverride:
            `Mức lương hưu/BHXH${formattedPension} đang **thấp hơn mức chuẩn \`540.000đ/tháng\`**, nên ${subj} không bị vướng trần lương hưu theo **Điều 2 NĐ \`176/2025/NĐ-CP\`**. Tuy nhiên, ở tuổi **\`${age}\` tuổi**, ${subj} **chỉ đủ điều kiện Trợ cấp hưu trí xã hội (\`1.014027\`) nếu thuộc hộ nghèo hoặc hộ cận nghèo** *(hộ bình thường cần đủ \`75 tuổi\`)*.\n\n` +
            `**Cho mình hỏi thêm:** Gia đình ${subj} có thuộc **hộ nghèo/cận nghèo** không ạ?`,
          overrideSuggestions: [
            `${Subj} thuộc hộ cận nghèo`,
            `${Subj} thuộc hộ bình thường`,
          ],
          pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
          preferredSectionId: null,
          scenarioMatched: true,
        };
      }

      return {
        displayTextOverride:
          `Mức lương hưu/BHXH${formattedPension} của ${subj} tuy **thấp hơn mức chuẩn \`540.000đ/tháng\`** theo ngoại lệ **Điều 2 Nghị định \`176/2025/NĐ-CP\`**, nhưng ở độ tuổi **\`${age}\` tuổi**${household === 'NORMAL' ? ' (hộ bình thường)' : ''}, ${subj} **CHƯA đủ điều kiện tuổi** xét Trợ cấp hưu trí xã hội (\`1.014027\`, yêu cầu **từ đủ \`75 tuổi\`** với hộ bình thường hoặc **\`70–dưới 75 tuổi\`** với **hộ nghèo/cận nghèo**).\n\n` +
          `• **Hướng xử lý tiếp theo:** ${Subj} sẽ được xét **\`1.014027\`** khi đủ tuổi theo diện hộ tương ứng, hoặc xét **Trợ cấp xã hội hằng tháng (\`1.116909\`)** nếu có **Giấy xác nhận khuyết tật nặng/đặc biệt nặng**.`,
        overrideSuggestions: [
          `${Subj} có giấy xác nhận khuyết tật nặng`,
          'Hỏi thủ tục khác',
        ],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    // 4c. Pension EQUAL to central baseline 540.000đ/tháng
    if (pensionRelation === 'EQUAL_THRESHOLD') {
      return {
        displayTextOverride:
          `Theo **Điều 2 Nghị định \`176/2025/NĐ-CP\`**, ngoại lệ chỉ áp dụng khi mức lương hưu/trợ cấp BHXH đang hưởng **THẤP HƠN** mức trợ cấp hưu trí xã hội quy định. Vì khoản đang hưởng của ${subj}${formattedPension} **bằng mức chuẩn trung ương (\`540.000đ/tháng\` theo NĐ \`335/2026/NĐ-CP\`)**, nếu địa bàn áp dụng đúng chuẩn trung ương thì ${subj} **không thuộc diện xét Trợ cấp hưu trí xã hội (\`1.014027\`)**.\n\n` +
          `• **Ngoại lệ địa bàn cần kiểm tra (\`chưa xác minh\`):** Chỉ trường hợp **HĐND cấp tỉnh** nơi ${subj} cư trú ban hành nghị quyết nâng mức trợ cấp hưu trí xã hội **cao hơn \`540.000đ/tháng\`** thì mức \`540.000đ\` mới trở thành thấp hơn mức địa phương — bạn đối chiếu thêm tại **UBND/TTPVHCC cấp xã**.\n` +
          `• **Diện bảo trợ khác (\`1.116909\`):** Nếu ${subj} có **Giấy xác nhận khuyết tật nặng/đặc biệt nặng** hoặc thuộc diện đặc thù tại Điều 5 **Nghị định \`335/2026/NĐ-CP\`**, vẫn cần mang hồ sơ tới **UBND cấp xã** để rà soát **Trợ cấp xã hội hằng tháng (\`1.116909\`)**.`,
        overrideSuggestions: [
          `${Subj} có giấy xác nhận khuyết tật nặng`,
          'Hỏi thủ tục khác',
        ],
        pendingQuestionSignal: null,
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    // 4d. Pension strictly ABOVE threshold (> 540.000đ/tháng)
    return {
      displayTextOverride:
        `Vì ${subj} đang hưởng lương hưu hoặc trợ cấp BHXH hằng tháng${formattedPension} **cao hơn mức chuẩn trợ cấp hưu trí xã hội (\`540.000đ/tháng\` theo NĐ \`335/2026/NĐ-CP\`)**, ${subj} **KHÔNG thuộc diện hưởng Trợ cấp hưu trí xã hội** *(mã **\`1.014027\`**, Điều 21 Luật BHXH \`41/2024/QH15\` & Điều 2 **Nghị định \`176/2025/NĐ-CP\`**)*. *(Trừ trường hợp đặc biệt nếu địa bàn có nghị quyết HĐND quy định mức trợ cấp hưu trí xã hội cao hơn hẳn khoản lương hưu này — cần đối chiếu tại địa phương).*\n\n` +
        `• **Trường hợp bảo trợ khác cần kiểm tra (\`1.116909\`):** Nếu ${subj} có **Giấy xác nhận khuyết tật nặng/đặc biệt nặng** hoặc thuộc nhóm bảo trợ xã hội đặc thù khác theo Điều 5 **Nghị định \`335/2026/NĐ-CP\`**, liên hệ **UBND/TTPVHCC cấp xã** để rà soát điều kiện hưởng Trợ cấp xã hội hằng tháng (\`TTHC-BT-01\`, mã \`1.116909\`). Không chốt mức tiền khi chưa xác minh thêm hồ sơ đặc thù.`,
      overrideSuggestions: [
        `${Subj} có giấy xác nhận khuyết tật nặng`,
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
        ? `từ đủ \`75 tuổi\` trở lên (\`${age}\` tuổi) và **không hưởng lương hưu/trợ cấp BHXH hằng tháng** *(đồng thời đạt Điều 2 NĐ \`176/2025/NĐ-CP\` áp dụng cho cả trường hợp hưởng thấp hơn mức quy định)*`
        : `từ đủ \`70\` đến dưới \`75 tuổi\` (\`${age}\` tuổi), thuộc **${household === 'POOR' ? 'hộ nghèo' : 'hộ cận nghèo'}** và **không hưởng lương hưu/trợ cấp BHXH hằng tháng**`;

    return {
      displayTextOverride:
        `Với thông tin ${subj} ${eligibilityConditionText}, ${subj} **đủ điều kiện xét hưởng Trợ cấp hưu trí xã hội hằng tháng** *(mã thủ tục cấp xã **\`1.014027\`**, Điều 21–24 **Luật Bảo hiểm xã hội \`41/2024/QH15\`** và Điều 2 **Nghị định \`176/2025/NĐ-CP\`** sửa đổi bởi **Nghị định \`335/2026/NĐ-CP\`** hiệu lực \`05/10/2026\`)*.\n\n` +
        '• **Mức trợ cấp hưu trí xã hội theo chuẩn trung ương:** **`540.000đ/tháng`** *(đã tăng từ `500.000đ` lên `540.000đ/tháng` theo NĐ `335/2026/NĐ-CP`)*.\n' +
        `• ${localityNote}\n` +
        `• **Lưu ý nếu thuộc diện cao hơn (\`1.116909\`):** Nếu ${subj} thuộc **hộ nghèo không có người phụng dưỡng hoặc người phụng dưỡng đang hưởng trợ cấp xã hội hằng tháng**, hay có **Giấy xác nhận khuyết tật nặng/đặc biệt nặng**, ${subj} sẽ được **hưởng Trợ cấp xã hội hằng tháng (\`1.116909\`)** với mức cao hơn thay vì \`540.000đ/tháng\`.\n` +
        buildSubmissionFooter('mã `1.014027`'),
      overrideSuggestions: [
        `${Subj} đang ở An Giang`,
        `${Subj} đang ở TP. Hồ Chí Minh`,
        `Nếu ${subj} có giấy xác nhận khuyết tật nặng thì sao?`,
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
    (household === 'NORMAL' || (household === 'POOR' && noCaregiver === false && !caregiverReceivingAllowance)) &&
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
        `Với thông tin ${subj} **\`${age}\` tuổi**, thuộc **hộ gia đình bình thường** (không phải hộ nghèo/cận nghèo) và **không có Giấy xác nhận khuyết tật nặng hoặc đặc biệt nặng**, ${subj} **CHƯA đủ điều kiện hưởng cả Trợ cấp hưu trí xã hội (\`1.014027\`) lẫn Trợ cấp xã hội hằng tháng (\`1.116909\`)** ở thời điểm hiện tại.${mildSuffix}\n\n` +
        '• **Lý do theo quy định:**\n' +
        '  1. **Trợ cấp hưu trí xã hội (`1.014027`, Luật BHXH `41/2024/QH15` & Điều 2 NĐ `176/2025/NĐ-CP`):** Hộ gia đình bình thường cần **từ đủ `75 tuổi` trở lên** *(mốc `70–dưới 75 tuổi` chỉ áp dụng cho công dân thuộc **hộ nghèo hoặc hộ cận nghèo**)*.\n' +
        '  2. **Trợ cấp xã hội hằng tháng (`1.116909`, NĐ `335/2026/NĐ-CP`):** Chỉ áp dụng cho đối tượng bảo trợ đặc thù (như người cao tuổi hộ nghèo **không có người phụng dưỡng hoặc người phụng dưỡng đang hưởng trợ cấp xã hội hằng tháng** từ đủ `60 tuổi`, hoặc người **khuyết tật nặng/đặc biệt nặng**).\n' +
        `• **Hướng xử lý tiếp theo:** ${Subj} sẽ được xét **Trợ cấp hưu trí xã hội (\`1.014027\`)** khi **đủ \`75 tuổi\`** (nếu không hưởng lương hưu/BHXH hằng tháng, hoặc đang hưởng thấp hơn mức trợ cấp hưu trí xã hội quy định); hoặc nếu có suy giảm khả năng tự phục vụ nặng, gia đình liên hệ **UBND cấp xã** để làm thủ tục xác định mức độ khuyết tật theo quy định.`,
      overrideSuggestions: [
        `${Subj} 76 tuổi, không có lương hưu`,
        `${Subj} có giấy xác nhận khuyết tật nặng`,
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
          `${Subj} **\`${age}\` tuổi** đã đạt mốc tuổi để xét **Trợ cấp hưu trí xã hội hằng tháng** *(từ đủ \`75 tuổi\`, mã **\`1.014027\`**, Luật BHXH \`41/2024/QH15\` & Điều 2 **NĐ \`176/2025/NĐ-CP\`** sửa bởi **NĐ \`335/2026/NĐ-CP\`**)* — nhưng **chưa thể kết luận ngay hay nêu mức hưởng cụ thể** khi chưa biết điều kiện về lương hưu và diện bảo trợ.\n\n` +
          `**Cho mình hỏi một thông tin quyết định để xác định đúng chế độ:** ${Subj} có đang hưởng **lương hưu / trợ cấp BHXH hằng tháng** không *(nếu có thì mức bao nhiêu, vì hưởng thấp hơn mức quy định vẫn thuộc diện xét)*, hay thuộc **hộ nghèo không có người phụng dưỡng / người phụng dưỡng đang hưởng trợ cấp xã hội hằng tháng** hoặc có **Giấy xác nhận khuyết tật nặng/đặc biệt nặng** (\`1.116909\`) không ạ?`,
        overrideSuggestions: [
          `${Subj} không có lương hưu, ở An Giang`,
          `${Subj} đang hưởng lương hưu`,
          `${Subj} thuộc hộ nghèo, con đang hưởng trợ cấp xã hội hằng tháng`,
          `${Subj} có giấy xác nhận khuyết tật nặng`,
        ],
        pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    if (age >= 70) {
      return {
        displayTextOverride:
          `Ở độ tuổi **\`${age}\` tuổi** (từ \`70\` đến dưới \`75 tuổi\`), ${subj} **chưa đủ mốc \`75 tuổi\` của hộ bình thường**, nên điều kiện hưởng phụ thuộc trực tiếp vào **diện hộ**, **tình trạng khuyết tật** và **lương hưu/BHXH** *(mình chưa nêu mức tiền khi chưa xác định đúng diện và địa bàn)*:\n\n` +
          '• **Trợ cấp hưu trí xã hội (`1.014027`, Điều 2 NĐ `176/2025/NĐ-CP`):** Từ `70–dưới 75 tuổi` chỉ áp dụng nếu thuộc **hộ nghèo hoặc hộ cận nghèo** và **không hưởng lương hưu/trợ cấp BHXH — hoặc đang hưởng thấp hơn mức trợ cấp hưu trí xã hội quy định**.\n' +
          '• **Trợ cấp xã hội hằng tháng (`1.116909`, NĐ `335/2026/NĐ-CP`):** Áp dụng nếu thuộc **hộ nghèo không có người phụng dưỡng hoặc người phụng dưỡng đang hưởng trợ cấp xã hội hằng tháng**, hoặc có **Giấy xác nhận khuyết tật nặng/đặc biệt nặng**.\n\n' +
          `**Cho mình hỏi thêm để kết luận đúng hướng:** ${Subj} có thuộc **hộ nghèo/cận nghèo** hay có **Giấy xác nhận khuyết tật nặng** không, và ${subj} có **lương hưu/BHXH** *(hoặc mức đang hưởng)* như thế nào ạ?`,
        overrideSuggestions: [
          `${Subj} 72 tuổi, hộ cận nghèo, không có lương hưu`,
          `${Subj} 72 tuổi, hộ bình thường, không có lương hưu`,
          `${Subj} có giấy xác nhận khuyết tật nặng`,
          `${Subj} thuộc hộ nghèo không có người phụng dưỡng`,
        ],
        pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
        preferredSectionId: null,
        scenarioMatched: true,
      };
    }

    return {
      displayTextOverride:
        `Ở độ tuổi **\`${age}\` tuổi** (dưới \`70 tuổi\`), ${subj} **chưa đến mốc tuổi xét Trợ cấp hưu trí xã hội (\`1.014027\`)** *(\`70 tuổi\` với hộ nghèo/cận nghèo; \`75 tuổi\` với hộ bình thường)* — nên hệ thống chưa nêu mức hưởng cụ thể.\n\n` +
        '• **Hướng rà soát nếu vẫn muốn kiểm tra Trợ cấp xã hội hằng tháng (`1.116909`, NĐ `335/2026/NĐ-CP`):** Chỉ thuộc diện xét hưởng trước tuổi `70` nếu:\n' +
        '  1. Có **Giấy xác nhận khuyết tật nặng hoặc đặc biệt nặng** (mọi độ tuổi, không phụ thuộc hộ nghèo); **hoặc**\n' +
        '  2. Từ đủ **`60 tuổi`** thuộc **hộ nghèo và không có người có nghĩa vụ, quyền phụng dưỡng — hoặc có người phụng dưỡng nhưng người đó đang hưởng trợ cấp xã hội hằng tháng** *(Điểm a Khoản 5 Điều 5)*.\n\n' +
        `**Cho mình hỏi thêm:** ${Subj} có thuộc trường hợp **hộ nghèo nêu trên** hoặc có **Giấy xác nhận khuyết tật nặng/đặc biệt nặng** không ạ?`,
      overrideSuggestions: [
        `${Subj} 68 tuổi, hộ nghèo không có người phụng dưỡng`,
        `${Subj} có giấy xác nhận khuyết tật nặng`,
        `${Subj} hộ bình thường, không khuyết tật`,
      ],
      pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
      preferredSectionId: null,
      scenarioMatched: true,
    };
  }

  // 8. Opening turn ("Bà mình có được hưởng trợ cấp hằng tháng không?") -> distinguish 2 schemes, NO payout numbers yet, ask 1 deciding question
  return {
    displayTextOverride:
      `Để trả lời chính xác ${subj} có được hưởng hay không, cần phân biệt **02 chế độ trợ cấp hằng tháng khác nhau** *(hệ thống **chưa nêu mức tiền cụ thể** cho tới khi xác minh đúng diện hưởng và địa bàn cư trú)*:\n\n` +
      '• **1. Trợ cấp hưu trí xã hội hằng tháng** *(Luật BHXH `41/2024/QH15` & Điều 2 Nghị định `176/2025/NĐ-CP` sửa đổi bởi Nghị định `335/2026/NĐ-CP`, mã thủ tục cấp xã **`1.014027`**)*: Dành cho công dân **từ đủ `75 tuổi` trở lên** *(hoặc từ đủ `70` đến dưới `75 tuổi` thuộc **hộ nghèo/hộ cận nghèo**)* **không hưởng lương hưu hoặc trợ cấp BHXH hằng tháng — hoặc đang hưởng thấp hơn mức trợ cấp hưu trí xã hội quy định**.\n' +
      '• **2. Trợ cấp xã hội hằng tháng** *(Nghị định `335/2026/NĐ-CP`, thủ tục `TTHC-BT-01`, mã **`1.116909`**)*: Dành cho đối tượng bảo trợ đặc thù **không cần chờ đủ `75 tuổi`**, phổ biến là **người cao tuổi từ đủ `60 tuổi` thuộc hộ nghèo không có người có nghĩa vụ, quyền phụng dưỡng hoặc có người phụng dưỡng nhưng người đó đang hưởng trợ cấp xã hội hằng tháng** *(Điểm a Khoản 5 Điều 5)*, hoặc **người khuyết tật nặng/đặc biệt nặng** có Giấy xác nhận của Hội đồng cấp xã. *(Nếu đồng thời đủ điều kiện cả hai chế độ thì **hưởng mức cao hơn**, không cộng dồn; mức thực nhận theo địa bàn còn phụ thuộc **HĐND cấp tỉnh**).* \n\n' +
      `**Cho mình hỏi một thông tin để phân loại đúng chế độ:** ${Subj} năm nay **bao nhiêu tuổi**, có đang hưởng **lương hưu/trợ cấp BHXH** không *(nếu có thì mức bao nhiêu/tháng)*, và có thuộc **hộ nghèo/cận nghèo** hoặc có **Giấy xác nhận khuyết tật** không ạ?`,
    overrideSuggestions: [
      `${Subj} 76 tuổi, không có lương hưu`,
      `${Subj} 76 tuổi đang hưởng lương hưu`,
      `${Subj} 68 tuổi, hộ nghèo, con đang hưởng trợ cấp xã hội hằng tháng`,
      `${Subj} 70 tuổi, có giấy xác nhận khuyết tật nặng`,
    ],
    pendingQuestionSignal: 'SOCIAL_ASSISTANCE_PROFILE',
    preferredSectionId: null,
    scenarioMatched: true,
  };
}
