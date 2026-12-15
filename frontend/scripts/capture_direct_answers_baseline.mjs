import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  formatChatAnswerWithFraming,
  resolveSafeHistoryProcedureCode,
  updateContextAfterBotReply,
} from '../../shared/chatContextFrame.ts';
import { resolveDirectAnswer } from '../../shared/directAnswerResolver.ts';
import { buildCompactChatAnswer } from '../../shared/compactChatAnswer.ts';
import { resolveChatDisplay } from '../../mobile/src/core/chatDisplayContract.ts';
import {
  AN_GIANG_40_PROCEDURES,
  buildFivePartAnswer,
  evaluateOfflineLegalRag,
  isGreetingOrSmallTalk,
  isShortOrVagueQuery,
  sanitizeCitizenAnswerText,
} from '../../mobile/src/core/legalKnowledgeBase.ts';
import { assertIsolatedBenchEnvironment } from './benchIsolationGuard.mjs';
import { auditCircularImports } from '../../scripts/check-circular-imports.mjs';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '..', '..');

export const SECTION_7_1_TURNS = [
  { id: 'T7-01', turnNum: 1, group: 'A', newSession: true, query: 'phí khai sinh như thế nào ?', expectedBehavior: 'Trả phí khai sinh kèm điều kiện, không hỏi lại giấy gì' },
  { id: 'T7-02', turnNum: 2, group: 'A', newSession: false, query: 'còn bao lâu?', expectedBehavior: 'Thời hạn khai sinh, không lặp phí' },
  { id: 'T7-03', turnNum: 3, group: 'A', newSession: false, query: 'nộp ở đâu?', expectedBehavior: 'Nơi nộp khai sinh đúng địa bàn' },
  { id: 'T7-04', turnNum: 4, group: 'B', newSession: true, query: 'phí làm giấy khai sinh', expectedBehavior: 'Trả phí ngay, không bắt bấm chọn lại' },
  { id: 'T7-05', turnNum: 5, group: 'C', newSession: true, query: 'Đăng ký khai sinh hết bao nhiêu tiền?', expectedBehavior: 'Trả phí ngay, cùng dữ kiện như lượt 04' },
  { id: 'T7-06', turnNum: 6, group: 'D', newSession: true, query: 'Đăng ký khai sinh', expectedBehavior: 'Tóm tắt ngắn + xem thêm, không mở cả bài' },
  { id: 'T7-07', turnNum: 7, group: 'D', newSession: false, query: 'chi phí làm giấy bao nhiêu', expectedBehavior: 'Trả ngay phí khai sinh theo ngữ cảnh, không ghép cả 5 phần' },
  { id: 'T7-08', turnNum: 8, group: 'D', newSession: false, query: 'không, mình xin bản sao', expectedBehavior: 'Chuyển thao tác sang bản sao, không tái dùng mức phí lần đầu' },
  { id: 'T7-09', turnNum: 9, group: 'E', newSession: true, query: 'chi phí làm giấy bao nhiêu', expectedBehavior: 'Hỏi đúng 1 câu làm rõ cần giấy gì' },
  { id: 'T7-10', turnNum: 10, group: 'E', newSession: false, query: 'khai sinh', expectedBehavior: 'Giữ ý định hỏi phí từ lượt 09 và trả phí khai sinh' },
];

function applyPostDecisionPresentationToMobile(resp, presentation) {
  if (!presentation.displayTextOverride && presentation.overrideSuggestions === undefined) {
    return resp;
  }
  const nextText = presentation.displayTextOverride ?? resp.display?.displayText ?? resp.answer;
  const nextSuggestions = presentation.overrideSuggestions ?? resp.suggestions;
  return {
    ...resp,
    answer: nextText,
    suggestions: nextSuggestions,
    fiveParts: presentation.displayTextOverride ? undefined : resp.fiveParts,
    display: resp.display
      ? {
          ...resp.display,
          displayText: nextText,
          showProcedureMenu: (nextSuggestions?.length ?? 0) > 0,
        }
      : undefined,
  };
}

function renderMobileTurnCardView(presentedResp, compact, postPres, sourceOrigin) {
  const useCompact = Boolean(compact && (compact.isCompactMode || compact.isPublicCatalogCard));
  const resolvedDisplay = resolveChatDisplay(presentedResp);

  if (useCompact) {
    const headerPart =
      compact.clarifyHeader && compact.clarifyHeader !== compact.summary ? `${compact.clarifyHeader}\n` : '';
    const multiPart =
      compact.multiFieldLines && compact.multiFieldLines.length > 1
        ? compact.multiFieldLines.map((line) => `${line.label}: ${line.text}`).join('\n')
        : compact.summary;
    const condPart =
      compact.essentialConditions.length > 0
        ? `\n${compact.essentialConditions.map((c) => `• ${c}`).join('\n')}`
        : '';
    const defaultText = `${headerPart}${multiPart}${condPart}`.trim();
    const expandedText = compact.details ? `${defaultText}\n\n${compact.details}` : defaultText;
    return {
      renderStyle: 'COMPACT_CARD',
      defaultText,
      expandedText,
      defaultDisplayChars: defaultText.length,
      expandedDisplayChars: expandedText.length,
      ttsShortChars: compact.ttsShortText.length,
      ttsFullChars: compact.ttsFullText.length,
      copyChars: compact.copyText.length,
      fiveParts: false,
      decision: compact.rawDecision,
      sourceOrigin,
    };
  }

  // Legacy card path (`OFF_OFF_DEFAULT`) faithfully mirrors ChatTurnCard.renderLegacyContent
  const legacyFramed = formatChatAnswerWithFraming(resolvedDisplay.displayText, postPres.answerFraming);
  const safeText = sanitizeCitizenAnswerText(
    compact?.blockedFields?.length > 0 ? compact.summary : compact?.summary || legacyFramed
  );
  const fiveParts =
    !postPres.displayTextOverride &&
    Boolean(
      presentedResp.fiveParts ||
        AN_GIANG_40_PROCEDURES.find((x) => x.procedureCode === presentedResp.citations?.[0]?.procedureCode)
    );
  return {
    renderStyle: 'LEGACY_CARD',
    defaultText: safeText,
    expandedText: safeText,
    defaultDisplayChars: safeText.length,
    expandedDisplayChars: safeText.length,
    ttsShortChars: (compact?.ttsShortText || safeText).length,
    ttsFullChars: (compact?.ttsFullText || safeText).length,
    copyChars: (compact?.copyText || safeText).length,
    fiveParts,
    decision: resolvedDisplay.rawDecision,
    sourceOrigin,
  };
}

async function runModeTurns({ apiBase, wardCode, wardName, wardAddress, flags, modeName }) {
  let frame = createEmptyChatContextFrame(wardCode);
  let history = [];
  const rows = [];

  for (const turn of SECTION_7_1_TURNS) {
    if (turn.newSession) {
      frame = createEmptyChatContextFrame(wardCode);
      history = [];
    }

    const resolution = advanceContextOnUserInput(frame, turn.query, wardCode);
    if (resolution.topicSwitched || resolution.contextResetReason) {
      history = [];
    }
    const outboundQ = resolution.outboundQuery;
    const allowVagueFastPath =
      !resolution.nextFrame.documentInFocus && !resolution.justConfirmedRegistrationYear;
    const isLocal =
      isGreetingOrSmallTalk(outboundQ) || (allowVagueFastPath && isShortOrVagueQuery(outboundQ));

    let httpStatus = 200;
    let httpLatencyMs = 0;
    let rawResp;

    if (isLocal) {
      rawResp = evaluateOfflineLegalRag(outboundQ, wardName, wardAddress);
      httpLatencyMs = rawResp.responseTimeMs ?? 1;
    } else {
      const idempotencyKey = crypto.randomUUID();
      const t0 = Date.now();
      const resp = await fetch(`${apiBase}/api/v1/agent/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          message: outboundQ,
          idempotencyKey,
          wardCode,
          wardName,
          history: history.length ? history.slice(-4) : undefined,
        }),
        signal: AbortSignal.timeout(20000),
      });
      httpLatencyMs = Date.now() - t0;
      httpStatus = resp.status;
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} for turn ${turn.id} (${turn.query})`);
      }
      const json = await resp.json();
      rawResp = json?.data ?? json ?? {};
    }

    // Populate fiveParts exactly as LegalRagChatScreen does upon receiving online response
    const matchedCode = rawResp.citations?.[0]?.procedureCode;
    const matchedOfflineEntry = matchedCode
      ? AN_GIANG_40_PROCEDURES.find((p) => p.procedureCode === matchedCode)
      : undefined;
    const fivePartsObj = matchedOfflineEntry
      ? buildFivePartAnswer(matchedOfflineEntry, wardName, wardAddress)
      : rawResp.fiveParts;
    const rawWithParts = { ...rawResp, fiveParts: fivePartsObj };

    const directRes = resolveDirectAnswer(
      resolution,
      { ...rawWithParts, activeWardCode: wardCode },
      {
        flags,
        activeWardScope: wardCode,
        activeWardName: wardName,
        isOffline: isLocal,
      }
    );
    const compact = buildCompactChatAnswer(directRes);
    const presentedResp = applyPostDecisionPresentationToMobile(rawWithParts, directRes.postPresentation);

    // Exact 2-argument contract for updateContextAfterBotReply
    frame = updateContextAfterBotReply(resolution.nextFrame, {
      ...presentedResp,
      scenarioMatched: Boolean(directRes.postPresentation.scenarioMatched),
      ...(directRes.postPresentation.pendingQuestionSignal !== undefined
        ? { pendingQuestion: directRes.postPresentation.pendingQuestionSignal }
        : {}),
    });

    const rawServerCode =
      presentedResp.resolvedProcedureCode || presentedResp.citations?.[0]?.procedureCode || null;
    const safeHistoryCode = resolveSafeHistoryProcedureCode(
      frame.documentInFocus?.procedureCode ?? null,
      rawServerCode,
      directRes.procedureCode ?? null
    );
    const serverMismatch = Boolean(
      frame.documentInFocus?.procedureCode &&
        rawServerCode &&
        rawServerCode.trim().toUpperCase() !== frame.documentInFocus.procedureCode.trim().toUpperCase()
    );
    history.push({ role: 'citizen', content: outboundQ });
    history.push({
      role: 'assistant',
      content:
        serverMismatch || compact.blockedFields.length > 0
          ? compact.summary
          : presentedResp.answer || rawWithParts.answer || '',
      procedureCode: safeHistoryCode,
    });

    const uiView = renderMobileTurnCardView(
      presentedResp,
      compact,
      directRes.postPresentation,
      isLocal ? 'mobile' : 'api'
    );

    rows.push({
      id: turn.turnNum,
      caseId: turn.id,
      group: turn.group,
      mode: modeName,
      newSession: turn.newSession,
      query: turn.query,
      outboundQuery: outboundQ,
      origin: isLocal ? 'mobile' : 'api',
      httpStatus,
      httpLatencyMs,
      ragLatencyMs: rawWithParts.ragLatencyMs ?? null,
      totalLatencyMs: rawWithParts.totalLatencyMs ?? null,
      decision: uiView.decision,
      rawDecision: compact.rawDecision,
      code:
        frame.documentInFocus?.procedureCode ||
        directRes.procedureCode ||
        rawWithParts.resolvedProcedureCode ||
        null,
      requestedFact: frame.requestedFact || directRes.requestedFields?.[0] || null,
      requestedFields: directRes.requestedFields || [],
      provenance: compact.provenance,
      blockedFields: compact.blockedFields,
      renderStyle: uiView.renderStyle,
      fiveParts: uiView.fiveParts,
      defaultDisplayChars: uiView.defaultDisplayChars,
      expandedDisplayChars: uiView.expandedDisplayChars,
      ttsShortChars: uiView.ttsShortChars,
      ttsFullChars: uiView.ttsFullChars,
      copyChars: uiView.copyChars,
      clarifyHeader: compact.clarifyHeader,
      hideProcedureNameQuestion: compact.hideProcedureNameQuestion,
      hasFramingOpening: Boolean(directRes.postPresentation.answerFraming?.opening),
      hasFramingClosing: Boolean(directRes.postPresentation.answerFraming?.closing),
      answer: uiView.defaultText,
      expandedAnswerPreview:
        uiView.expandedDisplayChars > uiView.defaultDisplayChars
          ? uiView.expandedText.slice(0, 320)
          : undefined,
    });
  }

  return rows;
}

async function main() {
  const apiBase = (process.env.M2_API_BASE_URL || 'http://127.0.0.1:18094').replace(/\/+$/, '');
  const verifyContainer = process.env.VERIFY_CONTAINER || '';
  const wardCode = process.env.M2_WARD_CODE || 'AG_P_RACHGIA';
  const wardName = process.env.M2_WARD_NAME || 'Phường Rạch Giá';
  const wardAddress =
    process.env.M2_WARD_ADDRESS || 'Đường Nguyễn Trung Trực, Trung tâm Rạch Giá, Tỉnh An Giang';
  const jarPath =
    process.env.M2_JAR_PATH ||
    path.join(repoRoot, 'backend', 'target', 'smartward-backend-1.0.0-SNAPSHOT.jar');
  const expectedJarPrefix = (process.env.EXPECTED_JAR_SHA_PREFIX || '').trim().toUpperCase();
  const captureMode = (process.env.CAPTURE_MODE || 'after').trim().toLowerCase();

  const isolationProof = await assertIsolatedBenchEnvironment({ verifyContainer, apiBase });
  const jarSha256 = crypto
    .createHash('sha256')
    .update(fs.readFileSync(jarPath))
    .digest('hex')
    .toUpperCase();
  if (expectedJarPrefix && !jarSha256.startsWith(expectedJarPrefix)) {
    throw new Error(`JAR SHA mismatch: expected prefix ${expectedJarPrefix}, got ${jarSha256}`);
  }
  const gitCommit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: repoRoot,
    encoding: 'utf8',
  }).trim();
  const importReport = auditCircularImports();

  if (captureMode === 'baseline') {
    const outDir = path.join(
      repoRoot,
      'docs',
      'testing',
      'evidence',
      'direct-answers',
      '20261215-direct-answers',
      'baseline'
    );
    fs.mkdirSync(outDir, { recursive: true });
    const rows = await runModeTurns({
      apiBase,
      wardCode,
      wardName,
      wardAddress,
      flags: { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false },
      modeName: 'OFF_OFF_DEFAULT',
    });
    const outPath = process.env.CAPTURE_OUT_FILE
      ? path.resolve(repoRoot, process.env.CAPTURE_OUT_FILE)
      : path.join(outDir, 'baseline-after-contract-fix.json');
    fs.writeFileSync(
      outPath,
      `${JSON.stringify(
        {
          capturedAt: new Date().toISOString(),
          commit: gitCommit,
          jarSha256,
          runId: isolationProof.benchRun,
          wardCode,
          method:
            'Mobile logic pipeline simulation on isolated /api/v1/agent/chat (dev profile, no Gemini) before native React Native layout; NOT a real iPhone measurement.',
          circularImportsTotal: importReport.totalCycles,
          rows,
        },
        null,
        2
      )}\n`,
      'utf8'
    );
    console.log(JSON.stringify({ outPath, jarSha256, mode: captureMode, turns: rows.length }, null, 2));
    return;
  }

  const offOff = await runModeTurns({
    apiBase,
    wardCode,
    wardName,
    wardAddress,
    flags: { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false },
    modeName: 'OFF_OFF_DEFAULT',
  });
  const onOff = await runModeTurns({
    apiBase,
    wardCode,
    wardName,
    wardAddress,
    flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false },
    modeName: 'ON_OFF',
  });
  const onOn = await runModeTurns({
    apiBase,
    wardCode,
    wardName,
    wardAddress,
    flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
    modeName: 'ON_ON_UNAPPROVED_T02',
  });

  const outPath = process.env.CAPTURE_OUT_FILE
    ? path.resolve(repoRoot, process.env.CAPTURE_OUT_FILE)
    : path.join(
        repoRoot,
        'docs',
        'testing',
        'evidence',
        'direct-answers',
        '20261215-direct-answers',
        'mobile-after-running-jar.json'
      );
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const payload = {
    capturedAt: new Date().toISOString(),
    commit: gitCommit,
    jarPath,
    jarSha256,
    runId: isolationProof.benchRun,
    wardCode,
    isolationProof,
    circularImportsTotal: importReport.totalCycles,
    method:
      'Mobile logic pipeline simulation on isolated /api/v1/agent/chat (dev profile, no Gemini) before native React Native layout; NOT a real iPhone measurement. Separate defaultDisplayChars vs expandedDisplayChars.',
    modes: {
      OFF_OFF_DEFAULT: offOff,
      ON_OFF: onOff,
      ON_ON_UNAPPROVED_T02: onOn,
    },
  };

  fs.writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(
    JSON.stringify(
      {
        outPath,
        jarSha256,
        runId: isolationProof.benchRun,
        summary: {
          OFF_OFF_DEFAULT: offOff.map((r) => ({
            id: r.id,
            origin: r.origin,
            dec: r.decision,
            code: r.code,
            fiveParts: r.fiveParts,
            chars: r.defaultDisplayChars,
          })),
          ON_OFF: onOff.map((r) => ({
            id: r.id,
            origin: r.origin,
            dec: r.decision,
            code: r.code,
            prov: r.provenance,
            def: r.defaultDisplayChars,
            exp: r.expandedDisplayChars,
          })),
          ON_ON_UNAPPROVED_T02: onOn.map((r) => ({
            id: r.id,
            origin: r.origin,
            dec: r.decision,
            code: r.code,
            prov: r.provenance,
            def: r.defaultDisplayChars,
            exp: r.expandedDisplayChars,
          })),
        },
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
