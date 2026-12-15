/**
 * Shared Answer-First Display & Matrix (a–j) Helpers (Prompt 2) for Web & Mobile.
 * Operates strictly on the display layer AFTER RAG decisions without changing
 * ANSWER/CLARIFY/HITL/ABSTAIN, thresholds, router, aliases, or backend behavior.
 * Imports ONLY leaf modules (`./chatContextTypes`, `./publicCatalogFacts`) — zero cycles.
 */

import type { VerifiedFactFieldKey } from './chatContextTypes';
import type { PublicCatalogProcedureFacts } from './publicCatalogFacts';

export const CONFUSABLE_PROCEDURE_PAIRS: ReadonlyArray<readonly [string, string, string]> = [
  [
    'TTHC-BT-01',
    'TTHC-BT-02',
    'Nếu bạn cần làm hồ sơ hưởng trợ cấp xã hội hằng tháng thì chọn Thực hiện trợ cấp xã hội hằng tháng; nếu cần hỗ trợ chi phí mai táng cho người đang hưởng trợ cấp đã qua đời thì chọn Hỗ trợ chi phí mai táng.',
  ],
  [
    'TTHC-BT-02',
    'TTHC-BT-04',
    'Nếu cần hỗ trợ chi phí mai táng thuộc nhóm bảo trợ xã hội thì chọn Hỗ trợ chi phí mai táng; nếu làm thủ tục nhận nuôi dưỡng, chăm sóc người cao tuổi hoặc đối tượng khó khăn thì chọn Hỗ trợ nhận chăm sóc, nuôi dưỡng tại cộng đồng.',
  ],
  [
    'TTHC-BT-01',
    'TTHC-BT-04',
    'Nếu người dân tự đề nghị hưởng trợ cấp xã hội hằng tháng thì chọn Thực hiện trợ cấp xã hội hằng tháng; nếu hộ gia đình/cá nhân nhận chăm sóc, nuôi dưỡng đối tượng bảo trợ tại nhà thì chọn Hỗ trợ nhận chăm sóc, nuôi dưỡng.',
  ],
  [
    'TTHC-CT-01',
    'TTHC-CT-02',
    'Nếu bạn đã có bản chính giấy tờ và muốn sao y bản chính để nộp hồ sơ thì chọn Chứng thực bản sao từ bản chính; nếu bạn tự viết giấy tờ/văn bản cá nhân cần xác nhận chữ ký của người lập thì chọn Chứng thực chữ ký.',
  ],
  [
    'TTHC-CT-01',
    'TTHC-HT-04',
    'Nếu bạn đang giữ bản chính giấy tờ muốn sao y công chứng thì chọn Chứng thực bản sao từ bản chính; nếu bạn mất bản gốc hộ tịch (khai sinh, kết hôn, khai tử) và muốn xin bản sao từ Sổ hộ tịch/CSDL hộ tịch thì chọn Cấp bản sao Trích lục hộ tịch.',
  ],
  [
    'TTHC-HT-03',
    'TTHC-HT-13',
    'Nếu việc đăng ký khai tử có yếu tố nước ngoài tại khu vực biên giới thì chọn Đăng ký khai tử có yếu tố nước ngoài; nếu khai tử thông thường trong nước tại UBND cấp xã thì chọn Đăng ký khai tử (trong nước).',
  ],
  [
    'TTHC-HT-05',
    'TTHC-HT-07',
    'Nếu cần thay đổi hoặc cải chính thông tin cho người đủ tuổi/lớn hơn hoặc đăng ký lại thì kiểm tra đúng nhóm tuổi; cụ thể người chưa đủ 14 tuổi hoặc bổ sung thông tin hộ tịch thuộc TTHC-HT-07, còn thay đổi/cải chính từ đủ 14 tuổi thuộc TTHC-HT-05.',
  ],
  [
    'TTHC-CR-03',
    'TTHC-CR-06',
    'Nếu công dân đến sinh sống ngoài xã/phường thường trú từ 30 ngày trở lên thì chọn Đăng ký tạm trú; nếu cần xác nhận thông tin cư trú hiện có (CT07) hoặc điều chỉnh thông tin cư trú thì chọn Xác nhận thông tin về cư trú.',
  ],
  [
    'TTHC-CR-01',
    'TTHC-CR-06',
    'Nếu bạn chuyển chỗ ở hợp pháp để nhập hộ khẩu thường trú mới thì chọn Đăng ký thường trú; nếu chỉ cần giấy xác nhận thông tin nơi cư trú hiện tại (mẫu CT07) thì chọn Xác nhận thông tin về cư trú.',
  ],
  [
    'TTHC-HT-11',
    'TTHC-HT-13',
    'Nếu cần xác nhận tình trạng độc thân/hôn nhân để kết hôn hoặc giao dịch thì chọn Cấp Giấy xác nhận tình trạng hôn nhân; nếu làm thủ tục ghi nhận người mất trong nước thì chọn Đăng ký khai tử.',
  ],
  [
    'TTHC-HT-11',
    'TTHC-HT-03',
    'Nếu cần xác nhận tình trạng hôn nhân thì chọn Cấp Giấy xác nhận tình trạng hôn nhân; nếu làm thủ tục khai tử có yếu tố nước ngoài tại khu vực biên giới thì chọn Đăng ký khai tử có yếu tố nước ngoài.',
  ],
];

export const POPULAR_CITIZEN_SUGGESTIONS: string[] = [
  'Đăng ký khai sinh',
  'Cấp bản sao trích lục hộ tịch',
  'Đăng ký tạm trú',
  'Chứng thực bản sao từ bản chính',
  'Đăng ký kết hôn',
  'Trợ cấp xã hội hằng tháng',
];

const FRUSTRATION_WORD_BOUNDARY_PHRASES = [
  'cho hoai',
  'doi hoai',
  'cho mai',
  'doi mai',
  'cho lau qua',
  'doi lau qua',
  'cho qua lau',
  'doi qua lau',
  'chang ai tra loi',
  'khong ai tra loi',
  'khong thay tra loi',
  'chua ai tra loi',
  'khong thay phan hoi',
  'chua thay phan hoi',
  'nop lau roi ma chua',
  'gui ho so lau',
  'nop ho so lau',
  'ho so bi ngam',
  'ngam ho so',
  'qua han chua thay',
  'qua han roi ma chua',
  'sao lau qua khong',
  'lam an kieu gi',
  'buc xuc qua',
];

function normalizeForWordBoundary(qNoAccent: string): string {
  return ` ${qNoAccent
    .replace(/[!?.,;:~@#$%^&*()_+={}\[\]|\\<>\/"'“”‘’\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

/**
 * Matrix (e): Word-boundary detector for citizen frustration / long waiting queries.
 * Strict padded phrase boundaries prevent substring bugs (e.g., "hoi ti" inside "thoi tiet").
 */
export function detectFrustrationOrWaitingQuery(qNoAccent: string): boolean {
  if (!qNoAccent || !qNoAccent.trim()) return false;
  const padded = normalizeForWordBoundary(qNoAccent);
  return FRUSTRATION_WORD_BOUNDARY_PHRASES.some((phrase) => padded.includes(` ${phrase} `));
}

export function buildFrustrationWaitGuide(wardName: string): {
  summary: string;
  suggestions: string[];
} {
  const ward = wardName || 'phường bạn';
  return {
    summary:
      `Mình hiểu bạn đang phải chờ lâu. Bạn mở mục "Hồ sơ của tôi" và nhập mã hồ sơ để xem hồ sơ đang được xử lý tới bước nào.\n` +
      `Nếu đã quá ngày hẹn trên phiếu tiếp nhận, bạn liên hệ trực tiếp Bộ phận Một cửa ${ward} hoặc gọi đường dây nóng của phường kèm mã hồ sơ để cán bộ kiểm tra và phản hồi ngay.`,
    suggestions: ['Tra cứu hồ sơ của tôi', 'Nơi tiếp nhận Một cửa', 'Đăng ký khai sinh', 'Đăng ký tạm trú'],
  };
}

/**
 * Matrix (d) & (f): Detects no-context / deictic queries or missing-context follow-ups
 * where showing a friendly 1-line intro + popular actions is better than asking back.
 */
export function isNoContextOrDeicticQuery(
  qNoAccent: string,
  procedureKnown: boolean,
  requestedFacts: VerifiedFactFieldKey[]
): boolean {
  if (procedureKnown) return false;
  const padded = normalizeForWordBoundary(qNoAccent);

  // Follow-ups / deictic pronouns with no active procedure in context (e.g. "cái giấy đó làm sao lấy vậy", "vậy mất mấy ngày")
  if (
    /(?:\bcai giay do\b|\bgiay do\b|\bcai do\b|\bthu tuc do\b|\bvay mat\b|\bvay phi\b|\bvay het\b|\bvay nop\b|\bthe mat\b|\bthe bao lau\b|\bvay bao lau\b|\bvay thi sao\b|\blam sao lay vay\b)/.test(
      padded
    )
  ) {
    return true;
  }

  // Beneficiary without procedure name (e.g. "xin giấy cho bà nội")
  if (/(?:\bxin giay cho\b|\blam giay cho\b|\bgiay cho ba\b|\bgiay cho ong\b)/.test(padded)) {
    return true;
  }

  // Generic unclear query with no explicit requested fact field
  if (requestedFacts.length === 0) {
    return true;
  }

  return false;
}

export function buildNoContextGuide(wardName: string): {
  summary: string;
  suggestions: string[];
} {
  const ward = wardName || 'địa bàn';
  return {
    summary: `Mình hỗ trợ tra cứu 40 thủ tục cấp xã/phường tại ${ward}. Bạn chọn nhanh một thủ tục phổ biến bên dưới hoặc gõ tên giấy tờ cần làm.`,
    suggestions: [...POPULAR_CITIZEN_SUGGESTIONS],
  };
}

export interface ClarifyCandidateInput {
  procedureCode: string;
  procedureName: string;
  content?: string | null;
}

/**
 * Matrix (h): Builds short comparison card for the 11 confusable pairs, or 2-3 short
 * candidate cards using ONLY safe catalog scope / humanApproved fields — never invented numbers.
 */
export function buildClarifyAnswerFirst(
  candidates: ClarifyCandidateInput[],
  catalog: Record<string, PublicCatalogProcedureFacts>,
  wardName: string,
  fallbackSuggestions: string[] = []
): {
  clarifyHeader: string | null;
  summary: string;
  suggestions: string[];
} {
  const unique: ClarifyCandidateInput[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    const code = c.procedureCode?.trim().toUpperCase();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    unique.push({ ...c, procedureCode: code });
    if (unique.length >= 3) break;
  }

  if (unique.length >= 2) {
    const aCode = unique[0].procedureCode;
    const bCode = unique[1].procedureCode;
    const pairMatch = CONFUSABLE_PROCEDURE_PAIRS.find(
      ([x, y]) => (x === aCode && y === bCode) || (x === bCode && y === aCode)
    );
    if (pairMatch) {
      const extraApprovedLines: string[] = [];
      for (const code of [aCode, bCode]) {
        const proc = catalog[code];
        if (!proc) continue;
        const approvedParts: string[] = [];
        for (const f of ['TIME', 'FEE', 'LOCATION'] as VerifiedFactFieldKey[]) {
          const cell = proc.fields?.[f];
          if (cell?.humanApproved && cell.status === 'VERIFIED' && cell.value) {
            approvedParts.push(cell.value);
          }
        }
        if (approvedParts.length > 0) {
          extraApprovedLines.push(`- ${proc.procedureName}: ${approvedParts.slice(0, 2).join('; ')}.`);
        }
      }
      const lines = [pairMatch[2], ...extraApprovedLines, 'Bạn chọn đúng thủ tục bên dưới để xem hồ sơ và bước nộp chi tiết.'];
      return {
        clarifyHeader: null,
        summary: lines.slice(0, 5).join('\n'),
        suggestions: unique.slice(0, 3).map((u) => catalog[u.procedureCode]?.procedureName || u.procedureName),
      };
    }
  }

  if (unique.length >= 2) {
    const cards = unique.slice(0, 3).map((c) => {
      const proc = catalog[c.procedureCode];
      const name = proc?.procedureName || c.procedureName || c.procedureCode;
      const approvedSummary: string[] = [];
      if (proc) {
        for (const f of ['TIME', 'FEE'] as VerifiedFactFieldKey[]) {
          const cell = proc.fields?.[f];
          if (cell?.humanApproved && cell.status === 'VERIFIED' && cell.value) {
            approvedSummary.push(cell.value);
          }
        }
      }
      const safeDetail =
        approvedSummary.length > 0
          ? approvedSummary.join(' · ')
          : proc?.category
            ? `Nhóm ${proc.category}${proc.officialPortalCode ? ` (mã ${proc.officialPortalCode})` : ''} tại ${wardName || 'địa bàn'}`
            : `Thủ tục tại ${wardName || 'địa bàn'}`;
      return `- ${name}: ${safeDetail}.`;
    });
    return {
      clarifyHeader: null,
      summary: [
        'Mình tìm thấy các thủ tục gần nhất với nhu cầu của bạn:',
        ...cards.slice(0, 3),
        'Bạn chọn một thủ tục bên dưới để xem hướng dẫn chi tiết.',
      ].join('\n'),
      suggestions: unique.slice(0, 3).map((u) => catalog[u.procedureCode]?.procedureName || u.procedureName),
    };
  }

  return {
    ...buildNoContextGuide(wardName),
    clarifyHeader: null,
    suggestions: fallbackSuggestions.length > 0 ? fallbackSuggestions.slice(0, 4) : [...POPULAR_CITIZEN_SUGGESTIONS],
  };
}

/**
 * Matrix (c): Extracts a safe official URL + reviewedDate from catalog entry if present.
 */
export function extractOfficialVerifiedPointer(
  proc: PublicCatalogProcedureFacts | null | undefined,
  field?: VerifiedFactFieldKey
): { url: string; reviewedDate: string } | null {
  if (!proc || !proc.reviewedDate) return null;
  const sourceText = (field ? proc.fields?.[field]?.sourceRef : '') ||
    Object.values(proc.fields || {}).map((f) => f?.sourceRef || '').find((s) => /https?:\/\//i.test(s)) ||
    '';
  const urlMatch = sourceText.match(/https?:\/\/[^\s)>,;]+/i);
  if (urlMatch && urlMatch[0]) {
    return { url: urlMatch[0], reviewedDate: proc.reviewedDate };
  }
  if (proc.officialPortalCode) {
    return {
      url: `https://dichvucong.gov.vn (mã thủ tục ${proc.officialPortalCode})`,
      reviewedDate: proc.reviewedDate,
    };
  }
  return null;
}

/**
 * Matrix (i): Removes trailing "Thủ tục liên quan..." list block unless CLARIFY candidate list.
 */
export function stripTrailingRelatedProceduresBlock(text: string, isClarifyCandidates = false): string {
  if (!text || isClarifyCandidates) return text;
  return text
    .replace(/\n{1,3}(?:Các\s+)?[Tt]hủ\s*tục\s*liên\s*quan\s*:[\s\S]*$/m, '')
    .trim();
}

/**
 * Matrix (i): Strips a stray leading bullet ("- ", "• ", "* ") on collapsed direct-answer paragraphs
 * without touching multi-item structured lists that start on line 2+.
 */
export function stripStrayLeadingBullet(text: string): string {
  if (!text) return '';
  return text.replace(/^(?:[•\-*]|\u2022)\s+/, '').trim();
}

/**
 * Matrix (a): Keeps compact core answer to at most 5 non-empty lines, returning overflow for details.
 */
export function capCoreSummaryToFiveLines(text: string): { core: string; overflow: string | null } {
  if (!text) return { core: '', overflow: null };
  const lines = text
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
  if (lines.length <= 5) {
    return { core: lines.join('\n'), overflow: null };
  }
  return {
    core: lines.slice(0, 5).join('\n'),
    overflow: lines.slice(5).join('\n'),
  };
}

/**
 * Matrix (g): Enforces <= 1 question mark per turn and forbids asking questions on two consecutive turns
 * (except mandatory safety/emergency). Preserves temporary guidance and converts blocked follow-up '?' into declarative text.
 */
export function enforceSingleQuestionGuard(
  text: string,
  previousBotAskedQuestion?: boolean,
  isSafetyOrEmergency = false,
  hasConfirmedContextSlot = false
): string {
  if (!text || isSafetyOrEmergency) return text;

  const trimmed = text.trim();
  const qMarks = trimmed.match(/[?？]/g) || [];
  const mustSuppressQuestion = Boolean(previousBotAskedQuestion) || hasConfirmedContextSlot;

  if (mustSuppressQuestion && qMarks.length > 0) {
    // Convert trailing interrogative sentence to calm declarative guidance so no two turns ask '?' in a row
    const withoutQuestions = trimmed
      .replace(/[?？]+/g, '.')
      .replace(/\.\s*\./g, '.')
      .trim();
    return withoutQuestions;
  }

  if (qMarks.length <= 1) {
    return trimmed;
  }

  // Keep only the final question mark; turn earlier '?' into periods
  const lastQIdx = Math.max(trimmed.lastIndexOf('?'), trimmed.lastIndexOf('？'));
  const head = trimmed.slice(0, lastQIdx).replace(/[?？]/g, '.');
  const tail = trimmed.slice(lastQIdx);
  return `${head}${tail}`.replace(/\.\s*\./g, '.').trim();
}
