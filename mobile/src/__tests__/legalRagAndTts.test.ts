import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  RAG_AGENT_FIRST_TIMEOUT_MS,
  RAG_COLD_START_TIMEOUT_MS,
  apiClient,
  askCivicAgent,
  configureRuntimeApiBaseUrl,
  createRagIdempotencyKey,
  extractLanHostFromExpoUri,
  getApiBaseUrl,
  isNetworkOrTimeoutError,
  isTimeoutError,
  isUnreachableIosDefaultUrl,
  markRagBackendNetworkFailure,
  markRagBackendSuccess,
  resetRagBackendCircuit,
  resetRuntimeApiConfigForTests,
  resolveDefaultApiBaseUrl,
  resolveRagRequestTimeoutMs,
  setApiBaseUrl,
  shouldSkipRagOnlineCall,
  syncStaleLanHostInApiUrl,
} from '../api/client';
import {
  clearOfficerSession,
  getOfficerToken,
  resetOfficerTokenMemoryCache,
  saveOfficerSession,
} from '../storage/secureAuthStorage';
import {
  AN_GIANG_40_PROCEDURES,
  buildNoSuitableProcedureGuidance,
  evaluateOfflineLegalRag,
  evaluateRagGuardrailState,
  isGreetingOrSmallTalk,
  isShortOrVagueQuery,
  matchesProcedureFilter,
  resolveCoreFormTypeForProcedure,
  sanitizeCitizenAnswerText,
  sanitizeTextForSpeech,
} from '../core/legalKnowledgeBase';
import {
  buildOfficialTemplateHtml,
  getTemplateFileDescriptor,
} from '../core/templateExporter';
import {
  getCachedProcedures,
  upsertCachedProcedures,
} from '../storage/sqliteDb';

describe('legalRagAndTts — Chặng M2 (40 TTHC, Guardrail θ=0.78, Template Export & No-Print)', () => {
  it('có đủ đúng 40 Thủ tục hành chính cấp xã Tỉnh An Giang 2026 (không trùng mã)', () => {
    expect(AN_GIANG_40_PROCEDURES).toHaveLength(40);
    const uniqueCodes = new Set(AN_GIANG_40_PROCEDURES.map((p) => p.procedureCode));
    expect(uniqueCodes.size).toBe(40);
  });

  it('đồng bộ và đọc lại 40 TTHC từ lớp lưu đệm sqliteDb', async () => {
    await upsertCachedProcedures(AN_GIANG_40_PROCEDURES);
    const cached = await getCachedProcedures();
    expect(cached).toHaveLength(40);
    expect(cached.some((p) => p.procedure_code === 'TTHC-CR-01')).toBe(true);
  });

  it('lọc chính xác 6 nhóm thủ tục trên thanh Chips', () => {
    expect(AN_GIANG_40_PROCEDURES.filter((p) => matchesProcedureFilter(p, 'ALL'))).toHaveLength(40);
    expect(
      AN_GIANG_40_PROCEDURES.filter((p) => matchesProcedureFilter(p, 'CU_TRU')).length
    ).toBeGreaterThanOrEqual(8);
    expect(
      AN_GIANG_40_PROCEDURES.filter((p) => matchesProcedureFilter(p, 'HO_TICH')).length
    ).toBeGreaterThanOrEqual(13);
    expect(
      AN_GIANG_40_PROCEDURES.filter((p) => matchesProcedureFilter(p, 'CHUNG_THUC')).length
    ).toBeGreaterThanOrEqual(5);
    expect(
      AN_GIANG_40_PROCEDURES.filter((p) => matchesProcedureFilter(p, 'BAO_TRO')).length
    ).toBeGreaterThanOrEqual(6);
    expect(
      AN_GIANG_40_PROCEDURES.filter((p) => matchesProcedureFilter(p, 'DAT_DAI_XD')).length
    ).toBeGreaterThanOrEqual(5);
  });

  it('trả lời đầy đủ 5 phần chuẩn hóa với S_max >= 0.78 và gắn đúng tên UBND xã/phường', () => {
    const res = evaluateOfflineLegalRag(
      'Thủ tục đăng ký thường trú mẫu CT01 cần những giấy tờ gì?',
      'Đặc khu Phú Quốc',
      'Số 04 Đường 30/4, Phường Dương Đông, Đặc khu Phú Quốc'
    );

    expect(res.abstained).toBe(false);
    expect(res.maxSimilarity).toBeGreaterThanOrEqual(0.78);
    expect(res.citations[0]?.procedureCode).toBe('TTHC-CR-01');
    expect(res.fiveParts?.receivingOffice).toContain('Đặc khu Phú Quốc');
    expect(res.answer).toContain('1. THÀNH PHẦN HỒ SƠ');
    expect(res.answer).toContain('5. CĂN CỨ PHÁP LÝ TRÍCH DẪN (2026)');
  });

  it('chốt chặn từ chối an toàn (Abstention) đối với câu hỏi ngoài phạm vi 40 TTHC cấp xã', () => {
    const trap = evaluateOfflineLegalRag(
      'Hôm nay thời tiết ở Phú Quốc thế nào và cách xin visa Mỹ?',
      'Đặc khu Phú Quốc'
    );

    expect(trap.abstained).toBe(true);
    expect(trap.maxSimilarity).toBeLessThan(0.42);
    expect(trap.hitlQueued).toBe(false);

    const state = evaluateRagGuardrailState(trap);
    expect(state.isAbstained).toBe(true);
    expect(state.isHitlGrayZone).toBe(false);
  });

  it('nhận diện chính xác vùng xám HITL (0.42 <= S_max < 0.78) và gắn cờ thẩm định cán bộ', () => {
    const grayZone = evaluateRagGuardrailState({
      answer: 'Cần xác minh thêm quy định địa phương',
      abstained: true,
      maxSimilarity: 0.61,
      appliedThreshold: 0.78,
      citations: [],
      cached: false,
      responseTimeMs: 42,
      disclaimer: '',
    });

    expect(grayZone.isAbstained).toBe(true);
    expect(grayZone.isHitlGrayZone).toBe(true);
    expect(grayZone.badgeText).toContain('0.61');
  });

  it('ánh xạ chính xác mã thủ tục sang 4 nhóm biểu mẫu sơ duyệt (CT01, TK-KS, TK-KH, TK-BTXH)', () => {
    expect(resolveCoreFormTypeForProcedure('TTHC-CR-01')).toBe('CT01');
    expect(resolveCoreFormTypeForProcedure('TTHC-HT-01')).toBe('TK-KS');
    expect(resolveCoreFormTypeForProcedure('TTHC-HT-02')).toBe('TK-KH');
    expect(resolveCoreFormTypeForProcedure('TTHC-HT-11')).toBe('TK-KH');
    expect(resolveCoreFormTypeForProcedure('TTHC-BT-01')).toBe('TK-BTXH');
    expect(resolveCoreFormTypeForProcedure('TTHC-XD-01')).toBeNull();
  });

  it('sinh đúng tên file .DOCX/.PDF chuẩn NĐ 30/2020/NĐ-CP và nội dung HTML gắn tên xã/phường', () => {
    const desc = getTemplateFileDescriptor('TTHC-CR-01', 'Đăng ký thường trú', 'CT01');
    expect(desc.docxFileName).toBe('Mau_CT01_CuTru_Chuan_ND30.docx');
    expect(desc.pdfFileName).toBe('Mau_CT01_CuTru_Chuan_ND30.pdf');

    const html = buildOfficialTemplateHtml(desc, 'Phường Long Xuyên');
    expect(html).toContain('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM');
    expect(html).toContain('Phường Long Xuyên');
    expect(html).toContain('TTHC-CR-01');
  });

  it('khớp 100% chuẩn thể thức 1 trang A4 cho 4 nhóm biểu mẫu (CT01, TK-KS, TK-KH, TK-BTXH)', () => {
    // 1. CT01 (Bộ Công an)
    const ct01Desc = getTemplateFileDescriptor('TTHC-CR-01', 'Đăng ký thường trú', 'CT01');
    const ct01Html = buildOfficialTemplateHtml(ct01Desc, 'Xã An Phú');
    expect(ct01Html).toContain('Mẫu CT01 ban hành kèm theo Thông tư số 66/2023/TT-BCA');
    expect(ct01Html).toContain('TỜ KHAI THAY ĐỔI THÔNG TIN CƯ TRÚ');
    expect(ct01Html).toContain('Kính gửi:</b> Công an Xã An Phú');
    expect(ct01Html).toContain('Ý KIẾN CỦA CHỦ HỘ');
    expect(ct01Html).toContain('Ý KIẾN CỦA CHỦ SỞ HỮU CHỖ Ở HỢP PHÁP');
    expect(ct01Html).toContain('Ý KIẾN CỦA CHA/MẸ/NGƯỜI GIÁM HỘ');
    expect(ct01Html).toContain('NGƯỜI KÊ KHAI');
    expect(ct01Html).not.toContain('CÔNG AN TỈNH AN GIANG');

    // 2. TK-KS (Bộ Tư pháp)
    const ksDesc = getTemplateFileDescriptor('TTHC-HT-01', 'Đăng ký khai sinh', 'TK-KS');
    const ksHtml = buildOfficialTemplateHtml(ksDesc, 'Phường Mỹ Bình');
    expect(ksHtml).toContain('TỜ KHAI ĐĂNG KÝ KHAI SINH');
    expect(ksHtml).toContain('Phụ lục 5 Thông tư số 04/2024/TT-BTP');
    expect(ksHtml).toContain('Đề nghị cấp bản sao: Có □ , Không □');
    expect(ksHtml).toContain('Số lượng: ....... bản');
    expect(ksHtml).toContain('ghi bằng chữ:');
    expect(ksHtml).toContain('Thông tin về Giấy chứng nhận kết hôn');

    // 3. TK-KH (Luật HN&GĐ)
    const khDesc = getTemplateFileDescriptor('TTHC-HT-02', 'Đăng ký kết hôn', 'TK-KH');
    const khHtml = buildOfficialTemplateHtml(khDesc, 'Xã Bình Thạnh Đông');
    expect(khHtml).toContain('TỜ KHAI ĐĂNG KÝ KẾT HÔN');
    expect(khHtml).toContain('Ảnh 3x4<br/>Bên nữ');
    expect(khHtml).toContain('Ảnh 3x4<br/>Bên nam');
    expect(khHtml).toContain('BÊN NỮ');
    expect(khHtml).toContain('BÊN NAM');
    expect(khHtml).toContain('Lần kết hôn thứ mấy');

    // 4. TK-BTXH (Luật BHXH 2024)
    const btxhDesc = getTemplateFileDescriptor('TTHC-BT-01', 'Trợ cấp BTXH', 'TK-BTXH');
    const btxhHtml = buildOfficialTemplateHtml(btxhDesc, 'Phường Châu Phú B');
    expect(btxhHtml).toContain('TỜ KHAI THÔNG TIN ĐỀ NGHỊ TRỢ CẤP XÃ HỘI HÀNG THÁNG');
    expect(btxhHtml).toContain('Mẫu số 01');
    expect(btxhHtml).toContain('Luật BHXH 2024');
    expect(btxhHtml).toContain('Đề án 06 chi trả an sinh không dùng tiền mặt');
  });

  it('MOB-2.8: Kỷ luật cấm tuyệt đối nút In (window.print / Print.printAsync) trên Tab 1 & Exporter', () => {
    const filesToAudit = [
      resolve(__dirname, '../screens/LegalRagChatScreen.tsx'),
      resolve(__dirname, '../components/TemplateDownloadBar.tsx'),
      resolve(__dirname, '../core/templateExporter.ts'),
    ];

    for (const filePath of filesToAudit) {
      const code = readFileSync(filePath, 'utf8');
      expect(code).not.toMatch(/window\.print\s*\(/);
      expect(code).not.toMatch(/Print\.printAsync\s*\(/);
    }
  });

  it('nhận diện chính xác câu chào hỏi/giao tiếp (hi, hello, xin chào, tư vấn giúp tôi) và không kích hoạt chốt chặn ngoài phạm vi', () => {
    const greetings = ['hi', 'hi!', 'hello', 'alo', 'xin chào', 'chào bạn', 'chào cán bộ', 'tư vấn giúp tôi', 'bạn là ai'];
    for (const g of greetings) {
      expect(isGreetingOrSmallTalk(g)).toBe(true);
    }

    // Câu hỏi có chứa thủ tục cụ thể thì KHÔNG coi là greeting thuần túy
    expect(isGreetingOrSmallTalk('chào bạn, tôi muốn làm thủ tục khai sinh')).toBe(false);
    expect(isGreetingOrSmallTalk('xin chào, đăng ký kết hôn cần gì')).toBe(false);
    expect(isGreetingOrSmallTalk('thủ tục thường trú mẫu CT01')).toBe(false);

    // evaluateOfflineLegalRag trả lời lịch thiệp, không bị abstained, S_max = 1.0
    const resp = evaluateOfflineLegalRag('hi', 'Phường Châu Đốc');
    expect(resp.abstained).toBe(false);
    expect(resp.maxSimilarity).toBe(1.0);
    expect(resp.citations).toHaveLength(0);
    expect(resp.answer).toContain('Phường Châu Đốc');
    expect(resp.suggestions).toBeDefined();
    expect(resp.suggestions!.length).toBeGreaterThanOrEqual(4);

    // Small talk cảm ơn
    const thanksResp = evaluateOfflineLegalRag('cảm ơn bạn nhé', 'Xã An Phú');
    expect(thanksResp.abstained).toBe(false);
    expect(thanksResp.maxSimilarity).toBe(1.0);
    expect(thanksResp.answer).toContain('Rất vui được hỗ trợ bạn');

    // Small talk tạm biệt
    const byeResp = evaluateOfflineLegalRag('tạm biệt', 'Thị trấn Tri Tôn');
    expect(byeResp.abstained).toBe(false);
    expect(byeResp.maxSimilarity).toBe(1.0);
    expect(byeResp.answer).toContain('Tạm biệt');
  });

  it('tự động nhận diện Base URL API từ LAN IP khi truy cập từ Safari iPhone hoặc trình duyệt Web', () => {
    // Trên điện thoại truy cập qua LAN IP (e.g. 192.168.3.51)
    const lanUrl = resolveDefaultApiBaseUrl({
      location: { hostname: '192.168.3.51' },
    });
    expect(lanUrl).toBe('http://192.168.3.51:8080/api/v1');

    // Trên máy tính cục bộ
    const localUrl = resolveDefaultApiBaseUrl({
      location: { hostname: 'localhost' },
    });
    expect(localUrl).toBe('http://localhost:8080/api/v1');

    // Mặc định Android emulator (không có window)
    const emuUrl = resolveDefaultApiBaseUrl(undefined);
    expect(emuUrl).toBe('http://10.0.2.2:8080/api/v1');
  });

  it('tách được LAN IP từ Metro hostUri/scriptURL và loại bỏ localhost / tunnel domains', () => {
    expect(extractLanHostFromExpoUri('exp://192.168.1.25:8081')).toBe('192.168.1.25');
    expect(
      extractLanHostFromExpoUri('http://192.168.10.44:8081/index.bundle?platform=ios&dev=true')
    ).toBe('192.168.10.44');
    expect(extractLanHostFromExpoUri('172.20.10.3:8081')).toBe('172.20.10.3');

    expect(extractLanHostFromExpoUri('http://localhost:8081')).toBeNull();
    expect(extractLanHostFromExpoUri('http://127.0.0.1:8081')).toBeNull();
    expect(extractLanHostFromExpoUri('http://10.0.2.2:8080')).toBeNull();
    expect(extractLanHostFromExpoUri('https://abc-xyz.exp.direct:80/index.bundle')).toBeNull();
    expect(extractLanHostFromExpoUri('https://demo.ngrok-free.app/bundle')).toBeNull();

    expect(resolveDefaultApiBaseUrl(undefined, { hostUri: 'exp://192.168.1.25:8081' })).toBe(
      'http://192.168.1.25:8080/api/v1'
    );
  });

  it('ngăn treo 30s trên iOS qua tunnel/10.0.2.2 và tự chuyển sang LAN IP khi chạy qua Wi-Fi Metro', () => {
    try {
      resetRuntimeApiConfigForTests();

      // iOS chạy qua tunnel (không có LAN host) -> giữ 10.0.2.2 nhưng fail-fast tức thì 0ms
      configureRuntimeApiBaseUrl({
        platformOs: 'ios',
        scriptUrl: 'https://smartward.exp.direct:80/index.bundle?platform=ios',
      });
      expect(isUnreachableIosDefaultUrl()).toBe(true);
      expect(shouldSkipRagOnlineCall()).toBe(true);

      // iOS chạy qua LAN IP -> tự trỏ sang IP LAN :8080 và cho phép gọi online
      resetRuntimeApiConfigForTests();
      const resolved = configureRuntimeApiBaseUrl({
        platformOs: 'ios',
        scriptUrl: 'http://192.168.1.25:8081/index.bundle?platform=ios',
      });
      expect(resolved).toBe('http://192.168.1.25:8080/api/v1');
      expect(getApiBaseUrl()).toBe('http://192.168.1.25:8080/api/v1');
      expect(isUnreachableIosDefaultUrl()).toBe(false);
      expect(shouldSkipRagOnlineCall()).toBe(false);

      // Khi mobile/.env chứa IP LAN cũ sau khi đổi Wi-Fi DHCP -> tự đồng bộ sang IP Metro hiện tại và giữ nguyên cổng :3000
      expect(
        syncStaleLanHostInApiUrl('http://192.168.3.57:3000/api/v1', '192.168.3.67')
      ).toBe('http://192.168.3.67:3000/api/v1');
      // Không ghi đè domain production công khai
      expect(
        syncStaleLanHostInApiUrl('https://api.smartward.vn/api/v1', '192.168.3.67')
      ).toBe('https://api.smartward.vn/api/v1');

      // Bridgeless / Expo Go SDK 58: scriptUrl là undefined nhưng candidateUris chứa hostUri của Expo Constants
      const prevEnvUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
      try {
        process.env.EXPO_PUBLIC_API_BASE_URL = 'http://192.168.3.53:3000/api/v1';
        resetRuntimeApiConfigForTests();
        const healedUrl = configureRuntimeApiBaseUrl({
          platformOs: 'android',
          scriptUrl: undefined,
          candidateUris: ['https://abc.exp.direct', '192.168.88.133:8081'],
        });
        expect(healedUrl).toBe('http://192.168.88.133:3000/api/v1');
        expect(getApiBaseUrl()).toBe('http://192.168.88.133:3000/api/v1');
      } finally {
        if (prevEnvUrl === undefined) {
          delete process.env.EXPO_PUBLIC_API_BASE_URL;
        } else {
          process.env.EXPO_PUBLIC_API_BASE_URL = prevEnvUrl;
        }
      }
    } finally {
      resetRuntimeApiConfigForTests();
    }
  });

  it('quản lý chính xác trạng thái circuit breaker và phân loại lỗi mạng/timeout', () => {
    try {
      resetRuntimeApiConfigForTests();
      expect(shouldSkipRagOnlineCall(1000)).toBe(false);

      markRagBackendNetworkFailure(1000);
      expect(shouldSkipRagOnlineCall(2000)).toBe(true);
      expect(shouldSkipRagOnlineCall(50000)).toBe(false);

      markRagBackendNetworkFailure(1000);
      expect(shouldSkipRagOnlineCall(5000)).toBe(true);
      markRagBackendSuccess();
      expect(shouldSkipRagOnlineCall(5000)).toBe(false);

      markRagBackendNetworkFailure(1000);
      resetRagBackendCircuit();
      expect(shouldSkipRagOnlineCall(5000)).toBe(false);

      expect(isNetworkOrTimeoutError({ code: 'ECONNABORTED' })).toBe(true);
      expect(isNetworkOrTimeoutError({ message: 'Network Error' })).toBe(true);
      expect(isNetworkOrTimeoutError({ response: { status: 429 } })).toBe(false);
    } finally {
      resetRuntimeApiConfigForTests();
    }
  });

  it('bộ nhớ đệm JWT trong RAM hoạt động đồng bộ khi lưu/đọc/xóa phiên cán bộ', async () => {
    try {
      resetOfficerTokenMemoryCache();
      expect(await getOfficerToken()).toBeNull();

      await saveOfficerSession('header.eyJzdWIiOiJDQy0wMSJ9.sig', {
        badgeId: 'CC-AG-8942',
        fullName: 'Nguyễn Văn A',
        wardCode: 'AG_P_LONGXUYEN',
        wardName: 'Phường Long Xuyên',
        role: 'OFFICER',
        mustChangePin: false,
      });
      expect(await getOfficerToken()).toBe('header.eyJzdWIiOiJDQy0wMSJ9.sig');

      await clearOfficerSession();
      expect(await getOfficerToken()).toBeNull();
    } finally {
      await clearOfficerSession();
      resetOfficerTokenMemoryCache();
    }
  });

  it('câu hỏi quá ngắn hoặc mơ hồ ("làm giấy", "giấy", "hỏi cái này") trả lời làm rõ + 4-6 gợi ý, không ghi HITL & không thuật ngữ kỹ thuật', () => {
    for (const q of ['làm giấy', 'giấy', 'hỏi cái này']) {
      expect(isShortOrVagueQuery(q)).toBe(true);
      const res = evaluateOfflineLegalRag(q, 'Phường Rạch Giá');
      expect(res.needsClarification).toBe(true);
      expect(res.hitlQueued).toBe(false);
      expect(res.suggestions).toBeDefined();
      expect(res.suggestions!.length).toBeGreaterThanOrEqual(4);
      expect(res.suggestions!.length).toBeLessThanOrEqual(6);
      expect(res.answer).not.toMatch(/S_max|HITL Queue|ngưỡng|θ|vùng xám|_V\d+_/i);
      expect(res.responseTimeMs).toBeLessThan(100);
    }
  });

  it('offline đa ứng viên sát điểm trả câu hỏi làm rõ 4-6 gợi ý và không ghi HITL (hitlQueued=false)', () => {
    const res = evaluateOfflineLegalRag('thay đổi thông tin sổ bộ cũ năm 1978', 'Phường Rạch Giá');
    expect(res.abstained).toBe(true);
    expect(res.needsClarification).toBe(true);
    expect(res.hitlQueued).toBe(false);
    expect(res.suggestions).toBeDefined();
    expect(res.suggestions!.length).toBeGreaterThanOrEqual(4);
    expect(res.suggestions!.length).toBeLessThanOrEqual(6);
    expect(res.answer).not.toMatch(/S_max|HITL Queue|ngưỡng|θ|đã chuyển câu hỏi/i);
  });

  it('offline câu có nghĩa nhưng điểm thấp không khẳng định đã chuyển cán bộ (hitlQueued=false) và không lộ S_max/HITL', () => {
    const res = evaluateOfflineLegalRag('sóc nuôi hồ sơ đặc thù 1985', 'Phường Rạch Giá');
    expect(res.abstained).toBe(true);
    expect(res.needsClarification).toBe(false);
    expect(res.maxSimilarity).toBeGreaterThanOrEqual(0.42);
    expect(res.maxSimilarity).toBeLessThan(0.78);
    expect(res.hitlQueued).toBe(false);
    expect(res.answer).not.toContain('S_max');
    expect(res.answer).not.toContain('HITL Queue');
    expect(res.answer).not.toContain('đã chuyển câu hỏi vào Hàng đợi');
    expect(res.answer).not.toContain('Cán bộ Tư pháp - Hộ tịch');
    expect(res.answer).toContain('ngoại tuyến');
  });

  it('câu ngoài phạm vi từ chối thân thiện, không lộ θ=0.78 hay S_max và hitlQueued=false', () => {
    const res = evaluateOfflineLegalRag('Thủ tục xin visa du học Mỹ', 'Phường Rạch Giá');
    expect(res.abstained).toBe(true);
    expect(res.hitlQueued).toBe(false);
    expect(res.answer).not.toMatch(/θ\s*=|S_max|HITL/i);
  });

  it('loại bỏ mã chunk thô [TTHC-HT-12_V27_LEGAL_BASIS] và thuật ngữ kỹ thuật trên UI công dân + TTS', () => {
    const raw =
      'Vùng xám độ tin cậy pháp lý (0.42 ≤ S_max < 0.78) theo [TTHC-HT-12_V27_LEGAL_BASIS] và Hàng đợi HITL Queue.';
    const cleanUi = sanitizeCitizenAnswerText(raw);
    const cleanTts = sanitizeTextForSpeech(raw);

    expect(cleanUi).not.toContain('TTHC-HT-12_V27_LEGAL_BASIS');
    expect(cleanUi).not.toContain('_V27_');
    expect(cleanUi).not.toContain('S_max');
    expect(cleanUi).not.toContain('HITL Queue');

    expect(cleanTts).not.toContain('TTHC-HT-12_V27_LEGAL_BASIS');
    expect(cleanTts).not.toContain('S_max');
    expect(cleanTts).not.toContain('HITL');
  });

  it('timeout vòng đầu askCivicAgent dùng cold-start 12s, sau khi ấm dùng <= 7s và hủy request bằng AbortController', async () => {
    resetRuntimeApiConfigForTests();
    setApiBaseUrl('https://smartward-backend-production.up.railway.app/api/v1');
    expect(RAG_COLD_START_TIMEOUT_MS).toBeGreaterThanOrEqual(10000);
    expect(RAG_AGENT_FIRST_TIMEOUT_MS).toBeGreaterThanOrEqual(4000);
    expect(RAG_AGENT_FIRST_TIMEOUT_MS).toBeLessThanOrEqual(7000);
    expect(resolveRagRequestTimeoutMs()).toBe(RAG_COLD_START_TIMEOUT_MS);
    markRagBackendSuccess();
    expect(resolveRagRequestTimeoutMs()).toBe(RAG_AGENT_FIRST_TIMEOUT_MS);

    let capturedSignal: AbortSignal | undefined;
    let capturedIdempotencyHeader: string | undefined;
    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation((_url, _data, config) => {
      capturedSignal = config?.signal as AbortSignal | undefined;
      capturedIdempotencyHeader = (config?.headers as Record<string, string> | undefined)?.['X-Idempotency-Key'];
      return new Promise((_resolve, reject) => {
        capturedSignal?.addEventListener('abort', () => {
          const err = new Error('canceled') as Error & { code?: string; name?: string };
          err.code = 'ERR_CANCELED';
          err.name = 'CanceledError';
          reject(err);
        });
      });
    });

    try {
      const idemKey = createRagIdempotencyKey('Cải chính hộ tịch năm 1978');
      await expect(
        askCivicAgent(
          { question: 'Cải chính hộ tịch năm 1978', idempotencyKey: idemKey },
          { bypassCircuit: true, timeoutMs: 25 }
        )
      ).rejects.toThrow();

      expect(capturedSignal?.aborted).toBe(true);
      expect(capturedIdempotencyHeader).toBe(idemKey);
      expect(isTimeoutError({ code: 'ERR_CANCELED', name: 'CanceledError' })).toBe(true);
      expect(isTimeoutError({ code: 'ERR_NETWORK', message: 'Network Error' })).toBe(false);
    } finally {
      postSpy.mockRestore();
      resetRuntimeApiConfigForTests();
    }
  });

  it('các câu 1-2 từ hợp lệ ("khai sinh", "kết hôn", "khai tử", "độc thân", "lệ phí khai sinh") ra ANSWER và "đổi CCCD" redirect Công an (không CLARIFY)', () => {
    for (const q of ['khai sinh', 'kết hôn', 'khai tử', 'độc thân', 'lệ phí khai sinh']) {
      expect(isShortOrVagueQuery(q)).toBe(false);
      const res = evaluateOfflineLegalRag(q, 'Phường Rạch Giá');
      expect(res.needsClarification).toBe(false);
      expect(res.abstained).toBe(false);
      expect(res.hitlQueued).toBe(false);
      expect(res.citations.length).toBeGreaterThan(0);
    }

    expect(isShortOrVagueQuery('đổi CCCD')).toBe(false);
    const cccdRes = evaluateOfflineLegalRag('đổi CCCD', 'Phường Rạch Giá');
    expect(cccdRes.needsClarification).toBe(false);
    expect(cccdRes.abstained).toBe(true);
    expect(cccdRes.hitlQueued).toBe(false);
    expect(cccdRes.answer).toContain('Công an');
  });

  it('hướng dẫn liên hệ Bộ phận Một cửa khi công dân chọn "Không có thủ tục nào phù hợp"', () => {
    const msg = buildNoSuitableProcedureGuidance('Phường Rạch Giá', 'Số 10 Nguyễn Trung Trực');
    expect(msg).toContain('Bộ phận Một cửa');
    expect(msg).toContain('Phường Rạch Giá');
    expect(msg).toContain('18001096');
  });
});
