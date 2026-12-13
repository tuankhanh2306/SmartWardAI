import fs from 'node:fs';
import path from 'node:path';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resetChatContextFrame,
  updateContextAfterBotReply,
  type ChatContextFrame,
} from '../chatContextFrame';

function assert(condition: unknown, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(
      `Assertion failed: ${message}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`
    );
  }
}

const tests: Array<{ name: string; fn: () => void | Promise<void> }> = [];
function test(name: string, fn: () => void | Promise<void>): void {
  tests.push({ name, fn });
}

test('shared, frontend, and mobile chatContextFrame files are byte-for-byte identical', () => {
  const rootDir = path.resolve(process.cwd(), '..');
  const shared = fs.readFileSync(path.join(rootDir, 'shared/chatContextFrame.ts'), 'utf8');
  const web = fs.readFileSync(path.join(rootDir, 'frontend/src/utils/chatContextFrame.ts'), 'utf8');
  const mobile = fs.readFileSync(path.join(rootDir, 'mobile/src/core/chatContextFrame.ts'), 'utf8');
  assertEqual(web, shared, 'frontend copy matches shared');
  assertEqual(mobile, shared, 'mobile copy matches shared');
});

test('"2010" sets registrationYear ONLY when pendingQuestion is REGISTRATION_YEAR', () => {
  let frame: ChatContextFrame = createEmptyChatContextFrame();

  // Case A: bare "2010" with no pending REGISTRATION_YEAR must clarify, not assume registrationYear
  const bareNoPrompt = advanceContextOnUserInput(frame, '2010');
  assertEqual(bareNoPrompt.nextFrame.confirmedFacts.registrationYear, undefined, 'bare 2010 without prompt must NOT set registrationYear');
  assert(Boolean(bareNoPrompt.localClarification), 'bare 2010 without prompt requests clarification');
  assertEqual(bareNoPrompt.nextFrame.pendingQuestion, 'WHICH_PROCEDURE', 'sets pending WHICH_PROCEDURE');

  // Case B: after user mentions lost birth paper and bot asks registration year
  const lostTurn = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mình mất giấy khai sinh có cần làm lại không?');
  assertEqual(lostTurn.nextFrame.goal, 'LOST_DOCUMENT', 'sets LOST_DOCUMENT goal');
  assertEqual(lostTurn.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01', 'tracks khai sinh');

  frame = updateContextAfterBotReply(lostTurn.nextFrame, {
    answer: 'Cho mình hỏi giấy khai sinh này được đăng ký vào năm nào ạ?',
    abstained: true,
    needsClarification: true,
  });
  assertEqual(frame.pendingQuestion, 'REGISTRATION_YEAR', 'infers pending REGISTRATION_YEAR from bot question');

  const yearReply = advanceContextOnUserInput(frame, '2010');
  assertEqual(yearReply.nextFrame.confirmedFacts.registrationYear, 2010, '"2010" after REGISTRATION_YEAR prompt sets registrationYear');
  assertEqual(yearReply.nextFrame.pendingQuestion, null, 'clears pending REGISTRATION_YEAR');
  assertEqual(yearReply.localClarification, undefined, 'proceeds with effective query instead of local clarify');
  assert(yearReply.effectiveQuery.includes('đăng ký năm 2010'), 'enriches effectiveQuery with registration year');
});

test('"tôi sinh năm 2010" updates birthYear without overwriting registrationYear and keeps REGISTRATION_YEAR pending', () => {
  let frame = createEmptyChatContextFrame();
  frame = advanceContextOnUserInput(frame, 'Mình mất giấy khai sinh có cần làm lại không?').nextFrame;
  frame = updateContextAfterBotReply(frame, {
    answer: 'Giấy khai sinh này đăng ký năm nào vậy bạn?',
    abstained: true,
    needsClarification: true,
  });
  assertEqual(frame.pendingQuestion, 'REGISTRATION_YEAR', 'pending REGISTRATION_YEAR');

  const birthTurn = advanceContextOnUserInput(frame, 'Tôi sinh năm 2010');
  assertEqual(birthTurn.nextFrame.confirmedFacts.birthYear, 2010, 'captures birthYear=2010');
  assertEqual(birthTurn.nextFrame.confirmedFacts.registrationYear, undefined, 'must NOT treat birthYear as registrationYear');
  assertEqual(birthTurn.nextFrame.pendingQuestion, 'REGISTRATION_YEAR', 'keeps waiting for registrationYear');
  assert(Boolean(birthTurn.localClarification), 'asks for registration year explicitly');
  assert(birthTurn.localClarification!.answer.includes('năm sinh 2010'), 'acknowledges birth year cleanly');
});

test('"còn phí?" with active procedure vs without active procedure', () => {
  // Without active procedure
  const coldFee = advanceContextOnUserInput(createEmptyChatContextFrame(), 'còn phí?');
  assertEqual(coldFee.nextFrame.requestedFact, 'FEE', 'tracks FEE');
  assertEqual(coldFee.nextFrame.pendingQuestion, 'WHICH_PROCEDURE', 'asks which procedure');
  assert(Boolean(coldFee.localClarification), 'returns localClarification');

  // Answering WHICH_PROCEDURE preserves FEE
  const selectProc = advanceContextOnUserInput(coldFee.nextFrame, 'Đăng ký khai sinh');
  assertEqual(selectProc.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01', 'selects khai sinh');
  assertEqual(selectProc.nextFrame.requestedFact, 'FEE', 'preserves FEE');
  assertEqual(selectProc.nextFrame.pendingQuestion, null, 'clears pendingQuestion');
  assert(selectProc.effectiveQuery.toLowerCase().includes('lệ phí'), 'enriches effectiveQuery with fee');
  assert(selectProc.effectiveQuery.toLowerCase().includes('khai sinh'), 'enriches effectiveQuery with khai sinh');

  // With active procedure directly
  let active = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký kết hôn cần giấy tờ gì?').nextFrame;
  active = updateContextAfterBotReply(active, {
    answer: 'Hướng dẫn đăng ký kết hôn...',
    abstained: false,
    resolvedProcedureCode: 'TTHC-HT-02',
  });
  const warmFee = advanceContextOnUserInput(active, 'còn phí?');
  assertEqual(warmFee.localClarification, undefined, 'warm fee follow-up does not need clarification');
  assertEqual(warmFee.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-02', 'keeps TTHC-HT-02');
  assertEqual(warmFee.nextFrame.requestedFact, 'FEE', 'updates requestedFact to FEE');
  assert(warmFee.effectiveQuery.includes('Thủ tục đăng ký kết hôn'), 'enriches follow-up with procedure');
});

test('context clears cleanly on new chat reset and topic switch (weather or other procedure)', () => {
  let frame = createEmptyChatContextFrame();
  frame = advanceContextOnUserInput(frame, 'Mình mất bản chính giấy khai sinh').nextFrame;
  frame = updateContextAfterBotReply(frame, {
    answer: 'Đăng ký năm nào vậy bạn?',
    abstained: true,
    needsClarification: true,
  });
  frame = advanceContextOnUserInput(frame, '2010').nextFrame;
  assertEqual(frame.confirmedFacts.registrationYear, 2010, 'has confirmed registrationYear before switch');

  // Topic switch to another procedure clears old confirmedFacts
  const switchedProc = advanceContextOnUserInput(frame, 'Thủ tục đăng ký kết hôn cần gì?');
  assertEqual(switchedProc.topicSwitched, true, 'marks topicSwitched');
  assertEqual(switchedProc.contextResetReason, 'NEW_TOPIC', 'marks NEW_TOPIC');
  assertEqual(switchedProc.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-02', 'switches doc');
  assertEqual(switchedProc.nextFrame.confirmedFacts.registrationYear, undefined, 'clears old registrationYear');
  assertEqual(switchedProc.nextFrame.confirmedFacts.lostPaperKind, undefined, 'clears old lostPaperKind');

  // Topic switch to weather clears everything
  const switchedWeather = advanceContextOnUserInput(frame, 'Hôm nay thời tiết thế nào?');
  assertEqual(switchedWeather.topicSwitched, true, 'weather switches topic');
  assertEqual(switchedWeather.contextResetReason, 'OUT_OF_SCOPE', 'weather reset reason');
  assertEqual(switchedWeather.nextFrame.documentInFocus, null, 'weather clears documentInFocus');
  assertEqual(switchedWeather.nextFrame.turnCount, 0, 'weather resets turnCount');

  // Explicit reset clears everything
  const reset = resetChatContextFrame();
  assertEqual(reset.documentInFocus, null, 'reset clears documentInFocus');
  assertEqual(reset.goal, null, 'reset clears goal');
  assertEqual(reset.pendingQuestion, null, 'reset clears pendingQuestion');
});

async function main(): Promise<void> {
  let passed = 0;
  let failed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      passed++;
      console.log(`  ✓ PASS: ${t.name}`);
    } catch (err) {
      failed++;
      console.error(`  ✗ FAIL: ${t.name}`);
      console.error(err);
    }
  }
  console.log(`\nchatContextFrame.test.ts: ${passed} passed, ${failed} failed (total ${tests.length})`);
  if (failed > 0) {
    throw new Error(`${failed} test(s) failed`);
  }
}

void main();
