import fs from 'node:fs';

function parseCsv(filePath) {
  return fs
    .readFileSync(filePath, 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const cols = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          cols.push(cur);
          cur = '';
        } else {
          cur += ch;
        }
      }
      cols.push(cur);
      return cols;
    });
}

const [, , leftPath, rightPath, outJsonPath] = process.argv;
if (!leftPath || !rightPath) {
  console.error('Usage: node compare_112_parity.mjs <m1_csv> <m3_csv> [out_json]');
  process.exit(2);
}

const m1 = parseCsv(leftPath);
const m3 = parseCsv(rightPath);
if (m1.length !== m3.length || m1.length !== 112) {
  throw new Error(`Row count mismatch: left=${m1.length}, right=${m3.length}`);
}

const checkCols = [
  ['httpStatus', 5],
  ['rawDecision', 6],
  ['resolvedProcedureCode', 7],
  ['citationCodes', 8],
  ['answerOrigin', 10],
  ['abstentionReason', 13],
  ['citationChunkCodes', 17],
  ['citationLegalRefs', 18],
];

const diffs = [];
for (let i = 0; i < m1.length; i++) {
  const a = m1[i];
  const b = m3[i];
  if (a[0] !== b[0]) {
    diffs.push({ index: i, col: 'id', m1: a[0], m3: b[0] });
    continue;
  }
  for (const [name, idx] of checkCols) {
    if ((a[idx] || '') !== (b[idx] || '')) {
      diffs.push({ id: a[0], col: name, m1: a[idx] || '', m3: b[idx] || '' });
    }
  }
}

const watched = ['RAG-DIR-006', 'RAG-DIR-039', 'HTRAP-30'].map((id) => {
  const a = m1.find((r) => r[0] === id) || [];
  const b = m3.find((r) => r[0] === id) || [];
  return {
    id,
    m1Decision: a[6],
    m3Decision: b[6],
    m1Proc: a[7],
    m3Proc: b[7],
    m1Chunks: a[17],
    m3Chunks: b[17],
    m1Reason: a[13],
    m3Reason: b[13],
  };
});

const summary = { total: m1.length, diffCount: diffs.length, watched, diffs };
if (outJsonPath) {
  fs.writeFileSync(outJsonPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
}
console.log(`112_CHUNK_LEVEL_PARITY_DIFFS=${diffs.length} (total=${m1.length})`);
console.log('WATCHED:', JSON.stringify(watched));
if (diffs.length > 0) {
  console.log('DIFFS:', JSON.stringify(diffs.slice(0, 20), null, 2));
  process.exit(1);
}
