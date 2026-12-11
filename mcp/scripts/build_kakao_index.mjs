#!/usr/bin/env node
// 카카오 스킬 색인 굽기 — mcp/data/kakao_index.json
//
//   node scripts/build_kakao_index.mjs          (덮어쓴다)
//   node scripts/build_kakao_index.mjs --check  (다르면 종료 코드 1, 파일은 그대로)
//
// 왜 굽나 — 「오늘의 빈칸 퀴즈」의 후보 보관소를 매 요청/콜드 스타트에 다시 스캔하면
// 첫 호출이 200ms 안팎 걸린다. 여기서 한 번 구워 두면 서버는 JSON 한 번 읽고(수 ms) 끝난다.
// 데이터셋이 바뀌면 지문(sha256)이 달라져 서버가 이 파일을 무시하고 그 자리에서 다시 계산한다
// (느려질 뿐 답이 틀리지는 않는다). 그래서 데이터를 다시 구운 날에는 이 스크립트도 돌린다.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATASET_SHA256, DOCS, EPISODES, docRef } from '../lib/core.js';
import { buildCorpus, buildCitationCorpus, buildTermPools } from '../lib/lacuna.js';
import { computeBoxes, computeQuiz } from '../lib/kakao-prepare.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'data', 'kakao_index.json');
const CHECK = process.argv.includes('--check');

const t0 = Date.now();
const boxes = computeBoxes();
const engine = { corpus: buildCorpus(DOCS, docRef), cites: buildCitationCorpus(), pools: buildTermPools(DOCS, docRef, EPISODES) };
const quiz = computeQuiz(boxes, engine);
const body = {
  version: '1.2.0',
  datasetSha256: DATASET_SHA256,
  generated: new Date().toISOString().slice(0, 10),
  docs: DOCS.length,
  boxes,
  quiz,
};
const text = `${JSON.stringify(body)}\n`;

if (CHECK) {
  let old = '';
  try {
    old = readFileSync(OUT, 'utf8');
  } catch {
    old = '';
  }
  const same = old.trim() === text.trim();
  console.log(`kakao_index.json ${same ? '일치' : '다름'} · 빈칸 문서 ${boxes.docs}건/${boxes.slots}자리 · 퀴즈 후보 ${quiz.length}개 (${Date.now() - t0}ms)`);
  if (!same) process.exitCode = 1;
} else {
  writeFileSync(OUT, text);
  console.log(`kakao_index.json 씀 · 빈칸 문서 ${boxes.docs}건/${boxes.slots}자리 · 퀴즈 후보 ${quiz.length}개 · ${(Buffer.byteLength(text) / 1024).toFixed(1)}KB (${Date.now() - t0}ms)`);
}
