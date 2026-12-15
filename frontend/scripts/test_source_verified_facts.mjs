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
assert.equal(lookupOfficialFact('TTHC-CR-03', 'FEE', 'le phi nop truc tiep', activeWardScope, beforeExpiry).status, 'PENDING');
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
console.log('Phase 3 source verification gates pass (Web + Mobile, online + offline, all default and compact paths).');
