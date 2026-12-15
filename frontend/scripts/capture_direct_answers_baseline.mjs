import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resetChatContextFrame,
  resolvePostDecisionPresentation,
  updateContextAfterBotReply,
} from '../../shared/chatContextFrame.ts';
import { resolveChatDisplay } from '../../mobile/src/core/chatDisplayContract.ts';
import { sanitizeCitizenAnswerText } from '../../mobile/src/core/legalKnowledgeBase.ts';
import { assertIsolatedBenchEnvironment } from './benchIsolationGuard.mjs';
import { auditCircularImports } from '../../scripts/check-circular-imports.mjs';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '..', '..');

export const SECTION_7_1_TURNS = [
  { id: 'T7-01', group: 'A', newSession: true, query: 'phí khai sinh như thế nào ?', expectedBehavior: 'Trả phí khai sinh kèm điều kiện, không hỏi lại giấy gì' },
  { id: 'T7-02', group: 'A', newSession: false, query: 'còn bao lâu?', expectedBehavior: 'Thời hạn khai sinh, không lặp phí' },
  { id: 'T7-03', group: 'A', newSession: false, query: 'nộp ở đâu?', expectedBehavior: 'Nơi nộp khai sinh đúng địa bàn' },
  { id: 'T7-04', group: 'B', newSession: true, query: 'phí làm giấy khai sinh', expectedBehavior: 'Trả phí ngay, không bắt bấm chọn lại' },
  { id: 'T7-05', group: 'C', newSession: true, query: 'Đăng ký khai sinh hết bao nhiêu tiền?', expectedBehavior: 'Trả phí ngay, cùng dữ kiện như lượt 04' },
  { id: 'T7-06', group: 'D', newSession: true, query: 'Đăng ký khai sinh', expectedBehavior: 'Tóm tắt ngắn + xem thêm, không mở cả bài' },
  { id: 'T7-07', group: 'D', newSession: false, query: 'chi phí làm giấy bao nhiêu', expectedBehavior: 'Trả ngay phí khai sinh theo ngữ cảnh, không ghép cả 5 phần' },
  { id: 'T7-08', group: 'D', newSession: false, query: 'không, mình xin bản sao', expectedBehavior: 'Chuyển thao tác sang bản sao, không tái dùng mức phí lần đầu' },
  { id: 'T7-09', group: 'E', newSession: true, query: 'chi phí làm giấy bao nhiêu', expectedBehavior: 'Hỏi đúng 1 câu làm rõ cần giấy gì' },
  { id: 'T7-10', group: 'E', newSession: false, query: 'khai sinh', expectedBehavior: 'Giữ ý định hỏi phí từ lượt 09 và trả phí khai sinh' },
];

async function main() {
  const apiBase = (process.env.M2_API_BASE_URL || 'http://127.0.0.1:18094').replace(/\/+$/, '');
  const verifyContainer = process.env.VERIFY_CONTAINER || '';
  const wardCode = process.env.M2_WARD_CODE || 'AG_P_RACHGIA';
  const jarPath = process.env.M2_JAR_PATH || path.join(repoRoot, 'backend', 'target', 'smartward-backend-1.0.0-SNAPSHOT.jar');
  const outDir = path.join(repoRoot, 'docs', 'testing', 'evidence', 'direct-answers', '20261215-direct-answers', 'baseline');
  fs.mkdirSync(outDir, { recursive: true });

  const isolationProof = await assertIsolatedBenchEnvironment({ verifyContainer, apiBase });
  const jarSha256 = crypto.createHash('sha256').update(fs.readFileSync(jarPath)).digest('hex').toUpperCase();
  const gitCommit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: repoRoot, encoding: 'utf8' }).trim();
  const importReport = auditCircularImports();

  let frame = createEmptyChatContextFrame();
  let history = [];
  const rows = [];

  for (const turn of SECTION_7_1_TURNS) {
    if (turn.newSession) {
      frame = resetChatContextFrame();
      history = [];
    }
    const resolution = advanceContextOnUserInput(frame, turn.query);
    const t0 = Date.now();
    const resp = await fetch(`${apiBase}/api/v1/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: resolution.outboundQuery,
        wardCode,
        history: resolution.topicSwitched ? [] : history.slice(-6),
      }),
      signal: AbortSignal.timeout(20000),
    });
    const httpLatencyMs = Date.now() - t0;
    const json = await resp.json().catch(() => null);
    const d = json?.data ?? json ?? {};
    const resolvedDisplay = resolveChatDisplay(d);
    const postPres = resolvePostDecisionPresentation(resolution, { ...d, activeWardCode: wardCode });
    const rawVisibleText = postPres.displayTextOverride || resolvedDisplay.displayText || d.answer || '';
    const mobileSanitizedText = sanitizeCitizenAnswerText(rawVisibleText);

    frame = updateContextAfterBotReply(resolution.nextFrame, turn.query, {
      ...d,
      pendingQuestionSignal: postPres.pendingQuestionSignal,
    });
    history.push({ role: 'citizen', content: turn.query });
    if (d.answer) {
      history.push({ role: 'assistant', content: String(d.answer), procedureCode: d.resolvedProcedureCode || undefined });
    }

    const rawDecision = d.display?.rawDecision || (d.hitlQueued ? 'HITL' : d.needsClarification ? 'CLARIFY' : d.abstained ? 'ABSTAIN' : 'ANSWER');
    rows.push({
      id: turn.id,
      group: turn.group,
      newSession: turn.newSession,
      query: turn.query,
      expectedBehavior: turn.expectedBehavior,
      httpStatus: resp.status,
      httpLatencyMs,
      ragLatencyMs: d.ragLatencyMs ?? null,
      totalLatencyMs: d.totalLatencyMs ?? null,
      rawDecision,
      maxSimilarity: d.maxSimilarity ?? null,
      appliedThreshold: d.appliedThreshold ?? null,
      resolvedProcedureCode: d.resolvedProcedureCode || '',
      abstentionReason: d.abstentionReason || '',
      suggestions: d.suggestions || [],
      citationCount: Array.isArray(d.citations) ? d.citations.length : 0,
      factLeadApplied: Boolean(postPres.factLeadApplied),
      verifiedFactField: postPres.verifiedFactField || null,
      scenarioMatched: Boolean(postPres.scenarioMatched),
      mobileRenderedLength: mobileSanitizedText.length,
      newlineParagraphCountBeforeSanitize: (rawVisibleText.match(/\n\n/g) || []).length,
      newlineParagraphCountAfterSanitize: (mobileSanitizedText.match(/\n\n/g) || []).length,
      mobileRenderedPreview: mobileSanitizedText.slice(0, 320),
    });
  }

  const manifest = {
    capturedAt: new Date().toISOString(),
    gitCommit,
    jarPath,
    jarSha256,
    wardCode,
    isolationProof,
    configuredThresholds: {
      agentsMdAndDefaultFallback: { theta: 0.78, thetaLower: 0.42 },
      bkaiPhoBertFtV1Runtime: { theta: 0.60, thetaLower: 0.48 },
    },
    circularImportsBaseline: importReport,
    summary: {
      totalTurns: rows.length,
      clarifyTurns: rows.filter((r) => r.rawDecision === 'CLARIFY').length,
      answerTurns: rows.filter((r) => r.rawDecision === 'ANSWER').length,
      maxRenderedLength: Math.max(...rows.map((r) => r.mobileRenderedLength)),
      paragraphBreaksLostCount: rows.filter(
        (r) => r.newlineParagraphCountBeforeSanitize > 0 && r.newlineParagraphCountAfterSanitize === 0
      ).length,
    },
  };

  fs.writeFileSync(path.join(outDir, 'baseline-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(outDir, 'baseline-10-turns.json'), `${JSON.stringify(rows, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ outDir, summary: manifest.summary, circularImportsShared: importReport.byDirectory.shared.cycleCount, rows: rows.map((r) => ({ id: r.id, rawDecision: r.rawDecision, sim: r.maxSimilarity, proc: r.resolvedProcedureCode, len: r.mobileRenderedLength, breaksBefore: r.newlineParagraphCountBeforeSanitize, breaksAfter: r.newlineParagraphCountAfterSanitize })) }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
