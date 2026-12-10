#!/usr/bin/env node
// 하네스 골든 벤치마크 — 회귀 방지용 고정 문항.
//
//   cd mcp && node tests/harness-golden/run.mjs            # 전 문항
//   cd mcp && node tests/harness-golden/run.mjs --id batch # id 에 'batch' 가 든 문항만
//   cd mcp && node tests/harness-golden/run.mjs --verbose
//
// cases.json 의 각 문항: harness(runHarness) 또는 script(runScript)를 실행해
//   expect.ok(메타 판정) · contains · notContains · maxBytes · deterministic(두 번 실행 바이트 일치)
// 를 확인한다. 추가로 **모든 출력에 64자리 16진·역할 표기 0** 을 항상 검사한다.
// 실패가 하나라도 있으면 종료 코드 1 — CI 가 이 코드로 회귀를 잡는다.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runHarness, runScript } from '../../harness/register.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CASES = JSON.parse(readFileSync(join(HERE, 'cases.json'), 'utf8'));
const args = process.argv.slice(2);
const only = args.includes('--id') ? args[args.indexOf('--id') + 1] : '';
const verbose = args.includes('--verbose');
const LIMIT = 23800;

const hex64 = /(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])/i;
const longHex = /(?<![0-9a-f])[0-9a-f]{32,}(?![0-9a-f])/i;
const roleMark = /(^|\n)\s*(assistant|system|developer)\s*:/i;

const exec = async (c) => {
  if (c.kind === 'script') {
    const r = runScript(c.args.name, {
      id: c.args.id || '', text: c.args.text || '', docType: c.args.doc_type || '', quotes: c.args.quotes || [],
      ids: c.args.ids ? String(c.args.ids).split(/[,;\s]+/).filter(Boolean) : [], value: c.args.value || '',
      near: c.args.near || '', format: c.args.format || '',
    });
    return { text: String(r), meta: { ok: !/필요합니다|찾지 못했|없습니다/.test(String(r)) } };
  }
  return runHarness(c.args);
};

let pass = 0;
const fails = [];
for (const c of CASES) {
  if (only && !c.id.includes(only)) continue;
  const checks = [];
  const fail = (m) => checks.push(m);
  try {
    const r = await exec(c);
    const t = r.text;
    const bytes = new TextEncoder().encode(t).length;
    if (c.expect.ok !== undefined && !!r.meta.ok !== c.expect.ok) fail(`판정 ${r.meta.ok} ≠ 기대 ${c.expect.ok}`);
    for (const s of c.expect.contains || []) if (!t.includes(s)) fail(`없음: "${s}"`);
    for (const s of c.expect.notContains || []) if (t.includes(s)) fail(`있으면 안 됨: "${s}"`);
    if (bytes > (c.expect.maxBytes || LIMIT)) fail(`크기 ${bytes}B > ${c.expect.maxBytes || LIMIT}B`);
    if (c.expect.deterministic) {
      const r2 = await exec(c);
      if (r2.text !== t) fail('두 번 실행이 다름(결정성 깨짐)');
    }
    if (hex64.test(t)) fail('64자리 16진 노출');
    else if (longHex.test(t) && c.kind !== 'script') fail('32자리 이상 16진 노출');
    if (roleMark.test(t)) fail('역할 표기(assistant:/system:) 노출');
    if (c.expect.regex) for (const re of c.expect.regex) if (!new RegExp(re, 'm').test(t)) fail(`정규식 불일치: ${re}`);
    if (verbose) console.log(`\n── ${c.id} (${bytes}B)\n${t.slice(0, 400)}`);
  } catch (e) {
    fail(`예외: ${e && e.message ? e.message : e}`);
  }
  if (checks.length) {
    fails.push({ id: c.id, checks });
    console.log(`  ✗ ${c.id} — ${checks.join(' · ')}`);
  } else {
    pass += 1;
    console.log(`  ✓ ${c.id}${c.why ? ` — ${c.why}` : ''}`);
  }
}

const total = pass + fails.length;
if (fails.length) {
  console.log(`\n골든 벤치마크 실패 — ${pass}/${total} 통과 · ${fails.length}건 실패`);
  process.exit(1);
}
console.log(`\n골든 벤치마크 — 전부 통과 ${pass}/${total}`);
