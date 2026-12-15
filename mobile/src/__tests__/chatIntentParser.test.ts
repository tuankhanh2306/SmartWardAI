import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
} from '../core/chatContextFrame';
import { parseChatIntent } from '../core/chatIntentParser';

describe('T04 chatIntentParser & multi-turn transitions', () => {
  it('parses accents, no-accents, inverted word order and multi-field queries cleanly', () => {
    for (const q of [
      'phí khai sinh như thế nào ?',
      'phi lam giay khai sinh',
      'Đăng ký khai sinh hết bao nhiêu tiền?',
      'khai sinh het bao nhieu tien',
    ]) {
      const parsed = parseChatIntent(q);
      expect(parsed.explicitProcedure.primary?.procedureCode).toBe('TTHC-HT-01');
      expect(parsed.requestedFacts).toEqual(['FEE']);
      expect(parsed.isLostDocumentQuery).toBe(false);
    }

    expect(parseChatIntent('Hết bao nhiêu tiền và chờ bao lâu?').requestedFacts).toEqual(['FEE', 'TIME']);
    expect(parseChatIntent('Chờ bao lâu và nộp ở đâu?').requestedFacts).toEqual(['TIME', 'LOCATION']);
  });

  it('handles T7-08 correction, negated procedure switch, and T7-09 -> T7-10 fee carry-over', () => {
    const t1 = advanceContextOnUserInput(createEmptyChatContextFrame('LONG_XUYEN'), 'Đăng ký khai sinh đúng hạn');
    const t2 = advanceContextOnUserInput(t1.nextFrame, 'chi phí làm giấy bao nhiêu');
    const t3 = advanceContextOnUserInput(t2.nextFrame, 'không, mình xin bản sao');
    expect(t3.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-04');
    expect(t3.nextFrame.confirmedFacts.timely60d).toBeUndefined();
    expect(t3.nextFrame.requestedFact).toBeNull();

    const neg = advanceContextOnUserInput(t1.nextFrame, 'không phải khai sinh, mình hỏi kết hôn');
    expect(neg.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-02');

    const askFee = advanceContextOnUserInput(createEmptyChatContextFrame(), 'chi phí làm giấy bao nhiêu');
    expect(askFee.nextFrame.pendingQuestion).toBe('WHICH_PROCEDURE');
    const pickDoc = advanceContextOnUserInput(askFee.nextFrame, 'khai sinh');
    expect(pickDoc.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-01');
    expect(pickDoc.nextFrame.requestedFact).toBe('FEE');
    expect(pickDoc.outboundQuery).toBe('khai sinh');
  });

  it('handles person switch, ward change, lost-vs-duration contrast, and multi-procedure ambiguity', () => {
    const t1 = advanceContextOnUserInput(createEmptyChatContextFrame('LONG_XUYEN'), 'Đăng ký khai sinh đúng hạn');
    const switched = advanceContextOnUserInput(t1.nextFrame, 'cho em bé khác', 'LONG_XUYEN');
    expect(switched.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-01');
    expect(switched.nextFrame.confirmedFacts.timely60d).toBeUndefined();

    const wardChanged = advanceContextOnUserInput(t1.nextFrame, 'còn phí?', 'RACH_GIA');
    expect(wardChanged.nextFrame.wardScope).toBe('RACH_GIA');
    expect(wardChanged.nextFrame.documentInFocus).toBeNull();

    expect(parseChatIntent('mình mất giấy khai sinh').isLostDocumentQuery).toBe(true);
    expect(parseChatIntent('làm giấy khai sinh mất mấy ngày').isLostDocumentQuery).toBe(false);
    expect(parseChatIntent('làm khai sinh và kết hôn').explicitProcedure.matchKind).toBe('AMBIGUOUS');
  });
});
