// 카카오 스킬 v1.2 — 무거운 색인을 한 곳에서 만든다.
//
// 이 파일이 만드는 것
//   · 빈칸(□) 문서 목록과 자리 수  (computeBoxes)
//   · 「오늘의 빈칸 퀴즈」 후보 보관소 (computeQuiz)
//
// 같은 계산을 두 곳에서 하지 않기 위해 kakao.js 와 scripts/build_kakao_index.mjs 가 함께 쓴다.
// scripts/build_kakao_index.mjs 가 결과를 data/kakao_index.json 으로 굽고, 서버는 그 파일을
// 데이터셋 지문(sha256)과 대조해 그대로 읽는다 — 첫 호출에 200ms 를 쓰지 않기 위해서다.
// 지문이 다르거나 파일이 없으면 kakao.js 가 여기 함수로 그 자리에서 다시 만든다(느리지만 정확).
import { DOCS, EPISODES, docRef, episodeOf } from './core.js';
import { analyzeDocument, lacunaPositions, isLegend, BOXES } from './lacuna.js';

// 편 → IIIF 주소(원문 이미지 베이스)
const IIAF = new Map(EPISODES.map((e) => [e.ep, e.iiif || '']));
export const iiifOf = (d) => (d && d.ep ? IIAF.get(d.ep) || '' : '');

// 문서 참조 → DOCS 색인(참조만 저장해 두고 읽을 때 O(1)로 되살린다)
export const REF_INDEX = new Map(DOCS.map((d, i) => [docRef(d), i]));
export function docByRef(ref) {
  const i = REF_INDEX.get(String(ref == null ? '' : ref));
  return i == null ? null : DOCS[i];
}

// □가 있는 문서(해설·범례 문구 속 기호는 빼고 센다) — 예시·퀴즈·통계가 모두 이 목록을 쓴다.
export function computeBoxes() {
  const rows = [];
  let slots = 0;
  for (const d of DOCS) {
    let n = 0;
    for (const f of ['original', 'read']) {
      const t = d[f] || '';
      if (!t || !/[□▢]/.test(t)) continue;
      for (const p of lacunaPositions(t, BOXES)) {
        if (isLegend(t, p)) continue;
        n += 1;
      }
    }
    if (n) {
      rows.push({ ref: docRef(d), slots: n });
      slots += n;
    }
  }
  return { docs: rows.length, slots, rows };
}

// 퀴즈 선지 — 같은 문서 안의 다른 글자와 흔한 성씨로 만든다(정답과 겹치지 않게).
export const QUIZ_DISTRACTORS = ['金', '李', '朴', '鄭', '尹', '安', '柳', '韓'];
export function distractorsFor(d, correct, item) {
  const out = [];
  const push = (c) => {
    const s = String(c == null ? '' : c).replace(/\s+/g, ' ').trim();
    if (!s || s === correct || out.includes(s) || s.includes(correct)) return;
    out.push(s);
  };
  for (const cand of (item.candidates || []).slice(1)) push(cand.text);
  for (const ch of [...String(d.read || '')]) if (/[\u3400-\u9FFF]/.test(ch)) push(ch);
  for (const ch of QUIZ_DISTRACTORS) push(ch);
  return out.flatMap((s) => (s.length > 2 ? [...s.slice(0, 1)] : [s])).filter((s, i, a) => a.indexOf(s) === i && s !== correct).slice(0, 2);
}

const readSnippet = (v, max = 56) => {
  const s = String(v == null ? '' : v).replace(/⟦/g, '【').replace(/⟧/g, '】').replace(/\s+/g, ' ').trim();
  return s.length <= max ? s : `${s.slice(0, Math.max(0, max - 1))}…`;
};

// 퀴즈 후보 — 한 번만 스캔해 '빈칸 자리 수 = 후보 길이'이고 신뢰도가 중간 이상인 자리만 모은다.
// engine: { corpus, cites, pools } (kakao.js 가 만든 것을 그대로 받는다 — 두 번 만들지 않는다)
export function computeQuiz(boxes, engine) {
  const rank = { '높음': 3, '중간': 2, '낮음': 1 };
  const out = [];
  for (const row of boxes.rows) {
    // 구운 색인은 참조(ref)만, 런타임 색인은 이미 편 문서(doc)를 갖는다 — 둘 다 받는다.
    const d = row.doc || docByRef(row.ref);
    if (!d || !d.ep || !iiifOf(d)) continue;
    const items = analyzeDocument({ doc: d, key: docRef(d), field: 'original', corpus: engine.corpus, cites: engine.cites, iiif: iiifOf(d), pools: engine.pools, maxScan: 3 });
    for (const it of items) {
      if (it.legend) continue;
      const c = (it.candidates || [])[0];
      const text = String((c && c.text) || '').replace(/\s+/g, ' ').trim();
      if (!text || (rank[c.confidence] || 0) < 2) continue;
      if ([...text].length !== Number(it.run || [...text].length)) continue;
      const distract = distractorsFor(d, text, it);
      if (distract.length < 2) continue;
      const basis = c.rules && c.rules[0] ? String(c.rules[0].basis || c.rules[0].id || '').replace(/\s+/g, ' ').trim().slice(0, 240) : '';
      // 근거를 말할 수 없는 자리는 내지 않는다 — v1.2 힌트가 '엔진 근거 한 줄'을 약속하기 때문.
      if (!basis) continue;
      out.push({
        ref: docRef(d),
        line: it.line,
        col: it.col,
        run: it.run,
        snippet: readSnippet(it.snippet, 46),
        correct: text,
        distract,
        basis,
        confidence: c.confidence,
        score: Number(c.score) || 0,
      });
    }
  }
  out.sort((a, b) => String(a.ref).localeCompare(String(b.ref)) || String(a.line).localeCompare(String(b.line)) || a.correct.localeCompare(b.correct));
  return out;
}

// 보관소를 참조→문서로 되살린다(디스크에서 읽은 JSON → 런타임 형태)
export function hydrateQuiz(entries) {
  const rows = [];
  for (const e of entries || []) {
    const doc = docByRef(e.ref);
    if (!doc) continue;
    rows.push({
      doc,
      ref: e.ref,
      correct: e.correct,
      distract: Array.isArray(e.distract) ? e.distract : [],
      line: e.line,
      col: e.col,
      run: e.run,
      snippet: e.snippet,
      basis: e.basis || '',
      confidence: e.confidence,
      score: Number(e.score) || 0,
      at: `${e.line}번째 줄 ${e.col}번째 글자`,
    });
  }
  return rows;
}

export function hydrateBoxes(b) {
  const rows = [];
  let slots = 0;
  for (const r of (b && b.rows) || []) {
    const doc = docByRef(r.ref);
    if (!doc) continue;
    rows.push({ doc, slots: r.slots });
    slots += r.slots;
  }
  return { rows, slots, docs: rows.length };
}
