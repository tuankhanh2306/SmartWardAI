import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resetChatContextFrame,
  updateContextAfterBotReply,
} from '../core/chatContextFrame';

describe('M2-01 shared chatContextFrame (Mobile)', () => {
  it('stays byte-for-byte identical with shared and frontend copies', () => {
    const rootDir = path.resolve(__dirname, '..', '..', '..');
    const shared = fs.readFileSync(path.join(rootDir, 'shared', 'chatContextFrame.ts'), 'utf8');
    const mobile = fs.readFileSync(path.join(rootDir, 'mobile', 'src', 'core', 'chatContextFrame.ts'), 'utf8');
    const web = fs.readFileSync(path.join(rootDir, 'frontend', 'src', 'utils', 'chatContextFrame.ts'), 'utf8');
    expect(mobile).toBe(shared);
    expect(web).toBe(shared);
  });

  it('interprets "2010" as registrationYear ONLY when pendingQuestion is REGISTRATION_YEAR', () => {
    const bareWithoutAsk = advanceContextOnUserInput(createEmptyChatContextFrame(), '2010');
    expect(bareWithoutAsk.nextFrame.confirmedFacts.registrationYear).toBeUndefined();
    expect(bareWithoutAsk.nextFrame.pendingQuestion).toBe('WHICH_PROCEDURE');
    expect(bareWithoutAsk.localClarification).toBeDefined();

    const lost = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mình mất giấy khai sinh có cần làm lại không?');
    const asked = updateContextAfterBotReply(lost.nextFrame, {
      answer: 'Cho mình hỏi giấy khai sinh này đăng ký năm nào ạ?',
      abstained: true,
      needsClarification: true,
    });
    expect(asked.pendingQuestion).toBe('REGISTRATION_YEAR');

    const answered = advanceContextOnUserInput(asked, '2010');
    expect(answered.localClarification).toBeUndefined();
    expect(answered.nextFrame.confirmedFacts.registrationYear).toBe(2010);
    expect(answered.nextFrame.pendingQuestion).toBeNull();
    expect(answered.effectiveQuery).toContain('đăng ký năm 2010');
  });

  it('keeps "tôi sinh năm 2010" separate from registrationYear and still asks registration year', () => {
    const lost = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mất bản chính giấy khai sinh');
    const asked = updateContextAfterBotReply(lost.nextFrame, {
      answer: 'Giấy khai sinh đăng ký năm nào vậy bạn?',
      abstained: true,
      needsClarification: true,
    });

    const birthTurn = advanceContextOnUserInput(asked, 'tôi sinh năm 2010');
    expect(birthTurn.nextFrame.confirmedFacts.birthYear).toBe(2010);
    expect(birthTurn.nextFrame.confirmedFacts.registrationYear).toBeUndefined();
    expect(birthTurn.nextFrame.pendingQuestion).toBe('REGISTRATION_YEAR');
    expect(birthTurn.localClarification?.answer).toContain('năm sinh 2010');
  });

  it('handles "còn phí?" both with and without an active procedure', () => {
    const cold = advanceContextOnUserInput(createEmptyChatContextFrame(), 'còn phí?');
    expect(cold.nextFrame.requestedFact).toBe('FEE');
    expect(cold.nextFrame.pendingQuestion).toBe('WHICH_PROCEDURE');
    expect(cold.localClarification).toBeDefined();

    const followProc = advanceContextOnUserInput(cold.nextFrame, 'Đăng ký khai sinh');
    expect(followProc.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-01');
    expect(followProc.nextFrame.requestedFact).toBe('FEE');
    expect(followProc.effectiveQuery.toLowerCase()).toContain('lệ phí');
    expect(followProc.effectiveQuery.toLowerCase()).toContain('khai sinh');

    const base = updateContextAfterBotReply(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký kết hôn').nextFrame,
      { answer: 'Hướng dẫn đăng ký kết hôn...', abstained: false, resolvedProcedureCode: 'TTHC-HT-02' }
    );
    const warm = advanceContextOnUserInput(base, 'còn phí?');
    expect(warm.localClarification).toBeUndefined();
    expect(warm.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-02');
    expect(warm.effectiveQuery).toContain('Thủ tục đăng ký kết hôn');
  });

  it('clears context on new chat reset and topic switches', () => {
    const base = updateContextAfterBotReply(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mất bản chính giấy khai sinh').nextFrame,
      { answer: 'Đăng ký năm nào vậy?', abstained: true, needsClarification: true }
    );
    const withYear = advanceContextOnUserInput(base, '2010').nextFrame;
    expect(withYear.confirmedFacts.registrationYear).toBe(2010);

    const switched = advanceContextOnUserInput(withYear, 'Thủ tục đăng ký kết hôn cần gì?');
    expect(switched.topicSwitched).toBe(true);
    expect(switched.nextFrame.confirmedFacts.registrationYear).toBeUndefined();
    expect(switched.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-02');

    const weather = advanceContextOnUserInput(withYear, 'Hôm nay thời tiết thế nào?');
    expect(weather.topicSwitched).toBe(true);
    expect(weather.nextFrame.documentInFocus).toBeNull();

    const reset = resetChatContextFrame();
    expect(reset.documentInFocus).toBeNull();
    expect(reset.turnCount).toBe(0);
  });
});
