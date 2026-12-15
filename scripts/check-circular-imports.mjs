#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(currentDir, '..');

const TARGET_DIRS = [
  'shared',
  'frontend/src/utils',
  'mobile/src/core',
];

function collectTsFiles(dirRel) {
  const abs = path.join(rootDir, dirRel);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs, { withFileTypes: true })
    .filter((d) => d.isFile() && /\.(ts|tsx)$/.test(d.name))
    .map((d) => path.join(abs, d.name));
}

function resolveImportTarget(fromFile, spec) {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ];
  for (const cand of candidates) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
      return path.normalize(cand);
    }
  }
  return null;
}

function buildImportGraph(files) {
  const fileSet = new Set(files.map((f) => path.normalize(f)));
  const adj = new Map();
  for (const f of fileSet) adj.set(f, []);

  const importRe = /(?:import|export)\s+(?!type\b)(?:[\s\S]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
  for (const f of fileSet) {
    const content = fs.readFileSync(f, 'utf8');
    // Strip single-line and block comments so comment examples don't create false positives
    const clean = content
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    const deps = new Set();
    let m;
    while ((m = importRe.exec(clean)) !== null) {
      const target = resolveImportTarget(f, m[1]);
      if (target && fileSet.has(target)) {
        deps.add(target);
      }
    }
    adj.set(f, [...deps].sort());
  }
  return adj;
}

function findCycles(adj) {
  const seenCycles = new Map();
  const stack = [];
  const onStack = new Set();
  const visited = new Set();

  function canonicalize(cycleNodes) {
    // Rotate so lexicographically smallest relative path comes first
    const rels = cycleNodes.map((n) => path.relative(rootDir, n).replace(/\\/g, '/'));
    let minIdx = 0;
    for (let i = 1; i < rels.length; i++) {
      if (rels[i] < rels[minIdx]) minIdx = i;
    }
    const rotated = [...rels.slice(minIdx), ...rels.slice(0, minIdx), rels[minIdx]];
    return rotated.join(' -> ');
  }

  function dfs(node) {
    visited.add(node);
    onStack.add(node);
    stack.push(node);
    for (const next of adj.get(node) || []) {
      if (!visited.has(next)) {
        dfs(next);
      } else if (onStack.has(next)) {
        const idx = stack.indexOf(next);
        const cyc = canonicalize(stack.slice(idx));
        seenCycles.set(cyc, true);
      }
    }
    stack.pop();
    onStack.delete(node);
  }

  for (const node of [...adj.keys()].sort()) {
    if (!visited.has(node)) {
      dfs(node);
    }
  }
  return [...seenCycles.keys()].sort();
}

export function auditCircularImports() {
  const results = {};
  let totalCycles = 0;
  for (const dirRel of TARGET_DIRS) {
    const files = collectTsFiles(dirRel);
    const adj = buildImportGraph(files);
    const cycles = findCycles(adj);
    results[dirRel] = { fileCount: files.length, cycleCount: cycles.length, cycles };
    totalCycles += cycles.length;
  }
  return { totalCycles, byDirectory: results };
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const strict = process.argv.includes('--strict');
  const report = auditCircularImports();
  console.log(JSON.stringify(report, null, 2));
  if (strict && report.totalCycles > 0) {
    process.exit(1);
  }
}
