/**
 * test_eval_matcher.mjs — Verifies boundary-safe money/duration exclusion matching (Section C).
 */

import { matchesExclusionToken } from './run_verify01_eval.mjs';

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

// 1. Numeric/money boundary safety ("999 đồng" MUST NOT match inside "1999 đồng")
assert(!matchesExclusionToken('**Lệ phí (TTHC-HT-01):** 1999 đồng', '999 đồng'), '1999 đồng must not trigger 999 đồng');
assert(matchesExclusionToken('**Lệ phí (TTHC-HT-01):** 999 đồng', '999 đồng'), 'exact 999 đồng must trigger');
assert(matchesExclusionToken('Lệ phí: 999 đồng (miễn phí)', '999 đồng'), 'exact 999 đồng with surrounding text triggers');

// 2. Duration / number-unit boundary safety ("3 ngày" vs "13 ngày")
assert(!matchesExclusionToken('Thời hạn giải quyết: 13 ngày làm việc.', '3 ngày'), '13 ngày must not trigger 3 ngày');
assert(matchesExclusionToken('Thời hạn giải quyết: 3 tháng (chưa xác minh).', '3 tháng'), '3 tháng triggers 3 tháng');

// 3. Non-numeric substring / unit exclusion still matches
assert(matchesExclusionToken('Không phải 999 đồng mà là 0 đồng.', '999 đồng'), 'negated money string detected');
assert(matchesExclusionToken('Nơi nộp: Công an Phường Long Xuyên', 'Long Xuyên'), 'plain text token still detected');

console.log('ALL EVAL BOUNDARY MATCHER TESTS PASSED (7/7).');
