import assert from 'node:assert/strict';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
} from '../chatContextFrame';
import { parseChatIntent } from '../chatIntentParser';

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('parses accents, unaccented, and inverted word orders to TTHC-HT-01 FEE cleanly', () => {
  for (const q of [
    'phí khai sinh như thế nào ?',
    'phi lam giay khai sinh',
    'Đăng ký khai sinh hết bao nhiêu tiền?',
    'khai sinh het bao nhieu tien',
  ]) {
    const parsed = parseChatIntent(q);
    assert.equal(parsed.explicitProcedure.primary?.procedureCode, 'TTHC-HT-01');
    assert.deepEqual(parsed.requestedFacts, ['FEE']);
    assert.equal(parsed.isLostDocumentQuery, false);
  }
});

test('preserves multi-field order: "Hết bao nhiêu tiền và chờ bao lâu?"', () => {
  const parsed = parseChatIntent('Hết bao nhiêu tiền và chờ bao lâu?');
  assert.deepEqual(parsed.requestedFacts, ['FEE', 'TIME']);
  const p2 = parseChatIntent('Chờ bao lâu và nộp ở đâu?');
  assert.deepEqual(p2.requestedFacts, ['TIME', 'LOCATION']);
});

test('handles T7-08 explicit copy correction and clears first-time assumptions', () => {
  const t1 = advanceContextOnUserInput(createEmptyChatContextFrame('AN_GIANG_WARD'), 'Đăng ký khai sinh đúng hạn');
  assert.equal(t1.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01');
  assert.equal(t1.nextFrame.confirmedFacts.timely60d, true);

  const t2 = advanceContextOnUserInput(t1.nextFrame, 'chi phí làm giấy bao nhiêu');
  assert.equal(t2.outboundQuery, 'chi phí làm giấy bao nhiêu');
  assert.equal(t2.nextFrame.requestedFact, 'FEE');

  const t3 = advanceContextOnUserInput(t2.nextFrame, 'không, mình xin bản sao');
  assert.equal(t3.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-04');
  assert.equal(t3.nextFrame.activeAction, 'COPY_EXTRACT');
  assert.equal(t3.nextFrame.lastCorrectionDetected, true);
  assert.equal(t3.nextFrame.confirmedFacts.timely60d, undefined);
  assert.equal(t3.nextFrame.requestedFact, null);
});

test('handles negated old procedure: "không phải khai sinh, mình hỏi kết hôn"', () => {
  const t1 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh');
  const t2 = advanceContextOnUserInput(t1.nextFrame, 'không phải khai sinh, mình hỏi kết hôn');
  assert.equal(t2.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-02');
  assert.equal(t2.topicSwitched, true);
});

test('preserves requestedFacts across T7-09 -> T7-10 ("chi phí làm giấy bao nhiêu" -> "khai sinh")', () => {
  const t1 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'chi phí làm giấy bao nhiêu');
  assert.equal(t1.nextFrame.pendingQuestion, 'WHICH_PROCEDURE');
  assert.deepEqual(t1.nextFrame.requestedFacts, ['FEE']);

  const t2 = advanceContextOnUserInput(t1.nextFrame, 'khai sinh');
  assert.equal(t2.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01');
  assert.equal(t2.nextFrame.requestedFact, 'FEE');
  assert.deepEqual(t2.nextFrame.requestedFacts, ['FEE']);
  assert.equal(t2.outboundQuery, 'khai sinh');
});

test('distinguishes lost document vs duration query and flags multi-procedure as AMBIGUOUS', () => {
  const lost = parseChatIntent('mình mất giấy khai sinh');
  assert.equal(lost.isLostDocumentQuery, true);

  const time = parseChatIntent('làm giấy khai sinh mất mấy ngày');
  assert.equal(time.isLostDocumentQuery, false);
  assert.deepEqual(time.requestedFacts, ['TIME']);

  const multi = parseChatIntent('làm khai sinh và kết hôn thì cần giấy gì');
  assert.equal(multi.explicitProcedure.matchKind, 'AMBIGUOUS');
  assert.ok(multi.explicitProcedure.matchedCodes.includes('TTHC-HT-01'));
  assert.ok(multi.explicitProcedure.matchedCodes.includes('TTHC-HT-02'));
});

test('resets person-specific facts on person switch and resets ward facts on ward change', () => {
  const t1 = advanceContextOnUserInput(createEmptyChatContextFrame('LONG_XUYEN'), 'Đăng ký khai sinh đúng hạn');
  assert.equal(t1.nextFrame.confirmedFacts.timely60d, true);

  const t2 = advanceContextOnUserInput(t1.nextFrame, 'cho em bé khác', 'LONG_XUYEN');
  assert.equal(t2.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01');
  assert.equal(t2.nextFrame.confirmedFacts.timely60d, undefined);

  const t3 = advanceContextOnUserInput(t1.nextFrame, 'còn phí?', 'RACH_GIA');
  assert.equal(t3.nextFrame.wardScope, 'RACH_GIA');
  assert.equal(t3.nextFrame.documentInFocus, null);
  assert.equal(t3.nextFrame.pendingQuestion, 'WHICH_PROCEDURE');
});

console.log('\nchatIntentParser.test.ts complete.');
