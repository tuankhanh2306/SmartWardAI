import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildCompactChatAnswer as buildWeb } from '../src/utils/compactChatAnswer.ts';
import { resolveDirectAnswer as resolveWeb } from '../src/utils/directAnswerResolver.ts';
import { buildCompactChatAnswer as buildMobile } from '../../mobile/src/core/compactChatAnswer.ts';
import { resolveDirectAnswer as resolveMobile } from '../../mobile/src/core/directAnswerResolver.ts';
import { evaluateOfflineLegalRag } from '../../mobile/src/core/legalKnowledgeBase.ts';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  updateContextAfterBotReply,
} from '../src/utils/chatContextFrame.ts';
import { isOfficialSourceEffective, lookupOfficialFact, officialFactInventoryRows } from '../../shared/sourceVerifiedFacts.ts';

const activeWardScope = 'AG_P_RACHGIA';
const base = { activeWardScope, activeWardName: 'Phường Rạch Giá' };
const bogus = '999.999 đồng';
const label = /chưa có cán bộ xác nhận, bạn nên hỏi lại bộ phận Một cửa/;

function reply(code, decision = 'ANSWER') {
  return {
    answer: 'Lệ phí: ' + bogus,
    resolvedProcedureCode: code,
    display: { rawDecision: decision, verifiedProcedureCode: code },
  };
}

function testSurfaces(resolve, build) {
  for (const isOffline of [false, true]) {
    for (const enabled of [false, true]) {
      const options = { ...base, isOffline, flags: { compactDirectAnswerEnabled: enabled, publicCatalogCardEnabled: enabled } };
      const blocked = build(resolve('phí khai sinh bao nhiêu?', reply('TTHC-HT-01'), options));
      assert.equal(blocked.mode, 'DIRECT_UNVERIFIED_HONEST');
      for (const value of [blocked.summary, blocked.details, blocked.copyText, blocked.ttsShortText, blocked.ttsFullText]) {
        assert.doesNotMatch((value || '').split('Nguồn đối chiếu')[0], /\d/);
      }
      const blockedABSTAIN = build(resolve('phí khai tử bao nhiêu?', reply('TTHC-HT-13','CLARIFY'), options));
      assert.doesNotMatch(blockedABSTAIN.summary, /\d/);
      const noIntent = build(resolve('đăng ký khai tử', reply('TTHC-HT-13'), options));
      assert.doesNotMatch(noIntent.summary + noIntent.copyText, /999/);
      const photo = build(resolve('mình chỉ có bản photocopy, đi chứng thực được không?', {
        answer: '', abstained: true, needsClarification: true, display: { rawDecision: 'CLARIFY' },
      }, options));
      for (const value of [photo.summary, photo.details, photo.ttsShortText, photo.ttsFullText, photo.copyText]) {
        assert.doesNotMatch(value || '', /2\.000815|2\.000843|2\.000đ|200\.000đ/);
      }
      const question = 'đăng ký tạm trú qua VNeID có được miễn không?';
      const mismatch = build(resolve('làm khai tử rồi nộp ở đâu?', reply('TTHC-CR-01'), options));
      assert.doesNotMatch(mismatch.summary, /thường trú|999/);
      const denial = build(resolve(question, {
        ...reply('TTHC-CR-03'), answer: 'Bạn không có quyền.',
        display: { rawDecision: 'ABSTAIN', permissionDenied: true }
      }, options));
      assert.equal(denial.mode, 'SAFETY_BLOCKED');

      for (const [day, expected] of [['2026-12-30', true], ['2027-01-01', false]]) {
        const RealDate = globalThis.Date;
        try {
          globalThis.Date = class extends RealDate {
            constructor(...args) { super(...(args.length ? args : [day + 'T04:00:00Z'])); }
            static now() { return RealDate.parse(day + 'T04:00:00Z'); }
          };
          const raw = isOffline
            ? evaluateOfflineLegalRag(question, base.activeWardName, 'Phường Rạch Giá')
            : reply('TTHC-CR-03');
          const vneid = build(resolve(question, raw, options));
          for (const value of [vneid.summary, vneid.copyText, vneid.ttsShortText, vneid.ttsFullText]) {
            assert.doesNotMatch(value, /cán bộ đã duyệt|999/);
            if (expected) {
              assert.match(value, /miễn lệ phí/);
              assert.match(value, label);
            } else {
              assert.doesNotMatch(value, /miễn/);
              assert.match(value, /kiểm tra chính sách hiện hành/i);
            }
          }
        } finally {
          globalThis.Date = RealDate;
        }
      }
    }
  }
}

testSurfaces(resolveWeb, buildWeb);
testSurfaces(resolveMobile, buildMobile);
const offlineWeb = buildWeb(resolveWeb('đăng ký tạm trú mất bao lâu?', null, { ...base, isOffline: true }));
assert.match(offlineWeb.summary, /03 ngày làm việc/);
assert.match(offlineWeb.summary, label);

const mobOffDocsReply = evaluateOfflineLegalRag('hồ sơ đăng ký kết hôn gồm những gì?', 'Phường Rạch Giá', 'Phường Rạch Giá');
const mobOffDocs = buildMobile(resolveMobile('hồ sơ đăng ký kết hôn gồm những gì?', mobOffDocsReply, { ...base, isOffline: true }));
assert.match(mobOffDocs.summary, /Tờ khai đăng ký kết hôn/);
assert.match(mobOffDocs.summary, /Thông tin tham khảo trong hệ thống, chưa đối chiếu nguồn chính thức/);
assert.doesNotMatch(mobOffDocs.summary, /05 ngày|Miễn phí/i);

// Part B: vneidOnly without mentioning "VNeID" must show both branches before expiry and NEVER "miễn" after 31/12/2026
for (const [procQuery, expectedCode] of [
  ['lệ phí đăng ký tạm trú bao nhiêu?', 'TTHC-CR-03'],
  ['lệ phí đăng ký thường trú bao nhiêu?', 'TTHC-CR-01'],
]) {
  for (const [day, beforeExpiry] of [['2026-12-30', true], ['2027-01-01', false]]) {
    const RealDate = globalThis.Date;
    try {
      globalThis.Date = class extends RealDate {
        constructor(...args) { super(...(args.length ? args : [day + 'T04:00:00Z'])); }
        static now() { return RealDate.parse(day + 'T04:00:00Z'); }
      };
      for (const [resolveFn, buildFn] of [[resolveWeb, buildWeb], [resolveMobile, buildMobile]]) {
        const out = buildFn(resolveFn(procQuery, reply(expectedCode), { ...base, isOffline: false }));
        if (beforeExpiry) {
          assert.match(out.summary, /VNeID/);
          assert.match(out.summary, /miễn/);
          assert.match(out.summary, /31\/12\/2026/);
          assert.match(out.summary, /mình chưa xác minh mức thu/);
          assert.match(out.summary, /chưa có cán bộ xác nhận/);
        } else {
          assert.doesNotMatch(out.summary, /miễn/);
          assert.match(out.summary, /kiểm tra chính sách hiện hành/i);
        }
      }
    } finally {
      globalThis.Date = RealDate;
    }
  }
}

// Part A & D: PENDING CONFLICT vs PENDING UNVERIFIED_REFERENCE across Web & Mobile
const refReply = {
  answer: '2. THÀNH PHẦN HỒ SƠ:\n• Tờ khai đăng ký kết hôn.\n• CCCD của hai bên nam, nữ.\n\n4. NƠI TIẾP NHẬN:\nUBND Phường Rạch Giá.',
  resolvedProcedureCode: 'TTHC-HT-02',
  citations: [{ chunkCode: 'C_HT02', procedureCode: 'TTHC-HT-02', wardCode: 'AG_P_RACHGIA', content: 'Hồ sơ kết hôn gồm tờ khai.' }],
  display: { rawDecision: 'ANSWER', verifiedProcedureCode: 'TTHC-HT-02', showCitations: true },
};
for (const [resolveFn, buildFn] of [[resolveWeb, buildWeb], [resolveMobile, buildMobile]]) {
  const unverifiedRef = buildFn(resolveFn('Hồ sơ đăng ký kết hôn gồm những gì?', refReply, base));
  assert.match(unverifiedRef.summary, /Tờ khai đăng ký kết hôn/);
  assert.match(unverifiedRef.summary, /Thông tin tham khảo trong hệ thống, chưa đối chiếu nguồn chính thức/);
  assert.equal(unverifiedRef.blockedFields.includes('DOCUMENTS'), true);

  const conflictCert = buildFn(resolveFn('Phí chứng thực bản sao từ bản chính bao nhiêu?', {
    answer: 'Lệ phí: 0 đồng theo Bộ Ngoại giao.',
    resolvedProcedureCode: 'TTHC-CT-01',
    display: { rawDecision: 'ANSWER', verifiedProcedureCode: 'TTHC-CT-01' },
  }, base));
  assert.match(conflictCert.summary, /chưa xác minh được/i);
  assert.doesNotMatch(conflictCert.summary, /0 đồng|1\.001606|2\.000/);

  const conflictBt03 = buildFn(resolveFn('Tiếp nhận vào cơ sở trợ giúp xã hội mất bao lâu?', {
    answer: 'Thời hạn giải quyết: 10 ngày làm việc.',
    resolvedProcedureCode: 'TTHC-BT-03',
    display: { rawDecision: 'ANSWER', verifiedProcedureCode: 'TTHC-BT-03' },
  }, base));
  assert.match(conflictBt03.summary, /chưa xác minh được/i);
  assert.doesNotMatch(conflictBt03.summary, /10 ngày|05 ngày/);
}

// Multi-turn topic preservation across 5 required procedures (tạm trú, khai tử, kết hôn, chứng thực, bảo trợ)
for (const [q1, q2, expectedCode, expectedRegex] of [
  ['phí đăng ký tạm trú bao nhiêu?', 'mất bao lâu?', 'TTHC-CR-03', /03 ngày làm việc.*chưa có cán bộ xác nhận/],
  ['đăng ký khai tử', 'nộp ở đâu?', 'TTHC-HT-13', /Điều 32.*chưa có cán bộ xác nhận/],
  ['đăng ký kết hôn', 'phí bao nhiêu?', 'TTHC-HT-02', /Miễn lệ phí.*chưa có cán bộ xác nhận/],
  ['chứng thực bản sao từ bản chính', 'phí bao nhiêu?', 'TTHC-CT-01', /chưa xác minh được/],
  ['trợ cấp xã hội hằng tháng', 'mất bao lâu?', 'TTHC-BT-01', /07 ngày làm việc.*chưa có cán bộ xác nhận/],
]) {
  const f0 = createEmptyChatContextFrame(activeWardScope);
  const t1 = advanceContextOnUserInput(f0, q1, activeWardScope);
  const r1 = buildWeb(resolveWeb(t1, reply(expectedCode), base));
  const f1 = updateContextAfterBotReply(t1.nextFrame, {
    resolvedProcedureCode: r1.procedureCode ?? expectedCode,
    pendingQuestion: r1.pendingQuestion ?? null,
  });
  const t2 = advanceContextOnUserInput(f1, q2, activeWardScope);
  const r2 = buildWeb(resolveWeb(t2, { ...reply(expectedCode), resolvedProcedureCode: expectedCode === 'TTHC-HT-13' ? 'TTHC-CR-01' : expectedCode }, base));
  assert.equal(r2.procedureCode, expectedCode, `Topic mismatch for "${q1}" -> "${q2}"`);
  assert.match(r2.summary, expectedRegex, `Unexpected reply for "${q1}" -> "${q2}": ${r2.summary}`);
}

const offFrame0 = createEmptyChatContextFrame(activeWardScope);
const offTurn1 = advanceContextOnUserInput(offFrame0, 'đăng ký tạm trú mất bao lâu?', activeWardScope);
const offRes1 = buildWeb(resolveWeb(offTurn1, null, { ...base, isOffline: true }));
const offFrame1 = updateContextAfterBotReply(offTurn1.nextFrame, {
  resolvedProcedureCode: offRes1.procedureCode ?? undefined,
  scenarioMatched: offRes1.mode === 'SCENARIO_GUIDANCE',
  suppressGuessedProcedure: Boolean(offRes1.suppressGuessedProcedure),
  askedQuestionInReply: /[?？]["'”’)\]]*\s*$/.test(offRes1.summary),
  ...(offRes1.pendingQuestion !== undefined ? { pendingQuestion: offRes1.pendingQuestion } : {}),
});
const offTurn2 = advanceContextOnUserInput(offFrame1, 'nộp ở đâu?', activeWardScope);
const offRes2 = buildWeb(resolveWeb(offTurn2, null, { ...base, isOffline: true }));
assert.equal(offRes2.procedureCode, 'TTHC-CR-03');
assert.match(offRes2.summary, /Công an cấp xã/);
assert.match(offRes2.summary, label);

const beforeExpiry = new Date('2026-12-30T04:00:00Z');
const fee = lookupOfficialFact('TTHC-CR-03', 'FEE', 'le phi qua vneid', activeWardScope, beforeExpiry);
assert.equal(fee.status, 'SOURCE_VERIFIED');
assert.equal(isOfficialSourceEffective({ ...fee.fact.source, effective_to: null }, '2026-12-30'), false);
assert.equal(isOfficialSourceEffective({ ...fee.fact.source, url: 'https://angiang.gov.vn.example.org/p' }, '2026-12-30'), false);
const directChannelRes = lookupOfficialFact('TTHC-CR-03', 'FEE', 'le phi nop truc tiep', activeWardScope, beforeExpiry);
assert.equal(directChannelRes.status, 'SOURCE_VERIFIED');
assert.equal(directChannelRes.partialScope, true);
assert.match(directChannelRes.fact.value, /mình chưa xác minh mức thu/);
assert.equal(lookupOfficialFact('TTHC-CR-03', 'LOCATION', 'nop o dau', 'HANOI', beforeExpiry).status, 'PENDING');
assert.equal(lookupOfficialFact('TTHC-CR-03', 'FEE', 'le phi qua vneid', activeWardScope, new Date('2026-12-31T17:00:00Z')).status, 'PENDING');
const rows = officialFactInventoryRows(beforeExpiry);
assert.equal(rows.length, 44);
const csv = fs.readFileSync(new URL('../../docs/testing/answer-first/officer-fact-approval-handover.csv', import.meta.url), 'utf8');
const fieldNames = { fee: 'FEE', deadline: 'TIME', documents: 'DOCUMENTS', submit_place: 'LOCATION' };
const sourceKeys = [...csv.matchAll(/^(TTHC-[^,]+),.*?,(fee|deadline|documents|submit_place),/gm)]
  .map(([, procedure, field]) => procedure + ':' + fieldNames[field]).sort();
assert.deepEqual(rows.map(({ procedure, field }) => procedure + ':' + field).sort(), sourceKeys);
assert.equal(rows.filter((row) => row.status === 'OFFICER_APPROVED').length, 0);

// Part C Option 1: 29 unreviewed procedures show unified reference disclaimer across Web/Mobile & OFF/ON
for (const [procQuery, procCode, fieldKey, chunkCode, valText, ansText] of [
  ['chứng thực chữ ký mất phí bao nhiêu?', 'TTHC-CT-02', 'FEE', 'TTHC-CT-02:v52', 'Miễn phí / Không thu lệ phí', 'Lệ phí (TTHC-CT-02): Miễn phí / Không thu lệ phí.'],
  ['cấp giấy xác nhận tình trạng hôn nhân mất bao lâu?', 'TTHC-HT-11', 'TIME', 'TTHC-HT-11_T1', '03 ngày làm việc', 'Thời hạn giải quyết: 03 ngày làm việc.'],
  ['xác nhận thông tin về cư trú lệ phí bao nhiêu?', 'TTHC-CR-08', 'FEE', 'TTHC-CR-08_F1', 'Miễn phí / Không thu lệ phí', 'Lệ phí: Miễn phí / Không thu lệ phí.'],
]) {
  for (const enabled of [false, true]) {
    const opts = { ...base, flags: { compactDirectAnswerEnabled: enabled, publicCatalogCardEnabled: enabled } };
    const unrevReply = {
      answer: ansText,
      resolvedProcedureCode: procCode,
      citations: [{ chunkCode, procedureCode: procCode, wardCode: 'AG_P_RACHGIA', content: ansText }],
      display: {
        rawDecision: 'ANSWER',
        verifiedProcedureCode: procCode,
        showCitations: true,
        verifiedFacts: {
          [fieldKey]: {
            value: valText,
            sourceCode: chunkCode,
            verified: true,
            procedureCode: procCode,
            wardScope: 'AG_P_RACHGIA',
          },
        },
      },
    };
    for (const [resolveFn, buildFn] of [[resolveWeb, buildWeb], [resolveMobile, buildMobile]]) {
      const out = buildFn(resolveFn(procQuery, unrevReply, opts));
      assert.equal(out.unreviewedProcedureReference, true, `Expected unreviewedProcedureReference for ${procCode}`);
      for (const surface of [out.summary, out.ttsShortText, out.ttsFullText, out.copyText]) {
        assert.match(surface, /Thông tin tham khảo trong hệ thống, chưa đối chiếu nguồn chính thức/);
      }
    }
  }
}

console.log('Phase 3 source verification gates pass (Web + Mobile, online + offline, all default and compact paths).');
