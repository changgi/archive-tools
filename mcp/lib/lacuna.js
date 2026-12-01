// 고문서 빈칸(□) 추정 — `plugins/lacuna-inference` 의 lacuna_infer.py·patterns.md 를
// JavaScript 로 옮긴 읽기 전용 엔진. 원문(□)은 절대 고치지 않고, 별도의 '추정 후보' 층만 낸다.
//
// 근거 5종
//   ① 관용구·서간 투식        : lacuna_rules.js 의 evidence_type: idiom 규칙
//   ② 날짜·간지·관직·수량·대칭 : structural 규칙 + 같은 문서의 병렬 줄
//   ③ 경전·고전 인용 대조      : lacuna_rules.js 의 citations
//   ④ 코퍼스 내부 교차 검색    : 같은 데이터셋 다른 문서에서 앞뒤 문맥이 일치하는 구절
//   ⑤ 원문 이미지 잔존 필획    : 이미지·캔버스·뷰어 주소를 함께 내고, 판독은 사람이 한다
//
// 이 파일은 데이터를 읽지 않는다(순수 함수). 코퍼스·문서는 호출부(route.js)가 DOCS 로 만든다.
import { LACUNA_PATTERNS } from './lacuna_rules.js';
import { oneLine } from './text.js';

export const LACUNA_WARNING = '※ 미확정 참고용 가설이며 원문 판독이 아닙니다 — 원문 이미지 대조와 사람 검토 없이 인용·전시·간행에 쓰지 않는다.';
export const LACUNA_FOOTNOTE = '※ 원문의 □는 지우거나 덮어쓰지 않았습니다. 후보는 근거와 신뢰도를 붙인 가설일 뿐이며, ⑤ 원문 이미지에서 필획을 확인하기 전에는 확정으로 쓰지 마세요.';
export const BOXES = '□▢';
export const LACUNA_FIELDS = ['original', 'read', 'all'];

const STRENGTH = { high: 0.62, medium: 0.44, low: 0.26 };
const CONF_HIGH = 0.62;
const CONF_MID = 0.38;
const SEARCH_FIELDS = ['original', 'read'];
const RULES = LACUNA_PATTERNS.rules || [];
const CITATIONS = LACUNA_PATTERNS.citations || [];

// ── 작은 도구들 ────────────────────────────────────────────────────────
export const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, '');

export function validFill(s) {
  if (!s) return false;
  for (const ch of s) {
    const o = ch.codePointAt(0);
    if (!((o >= 0x4e00 && o <= 0x9fff) || (o >= 0x3400 && o <= 0x4dbf)
      || (o >= 0xf900 && o <= 0xfaff) || (o >= 0xac00 && o <= 0xd7a3))) return false;
  }
  return true;
}

const cjkLen = (s) => [...String(s || '')].filter(validFill).length;

export function confidenceOf(score) {
  if (score >= CONF_HIGH) return '높음';
  if (score >= CONF_MID) return '중간';
  if (score > 0) return '낮음';
  return '없음';
}

const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasBox = (s) => [...BOXES].some((b) => s.includes(b));

// 규칙 하나가 이 빈칸에 걸리는가 — 걸리면 후보 목록, 아니면 [].
function ruleCandidates(rule, left, right, run) {
  const [lo, hi] = rule.run || [1, 3];
  if (!(lo <= run && run <= hi)) return [];
  if (rule.left && !new RegExp('(?:' + rule.left + ')$').test(left)) return [];
  if (rule.right && !new RegExp('^(?:' + rule.right + ')').test(right)) return [];
  if (rule.right_contains && !rule.right_contains.some((s) => right.slice(0, 8).includes(s))) return [];
  let cands;
  if (rule.candidates_by_left) {
    cands = rule.candidates_by_left[left.slice(-1) || ''];
    if (!cands) return [];
  } else if (rule.candidates_by_right) {
    cands = rule.candidates_by_right[right.slice(0, 1)];
    if (!cands) return [];
  } else {
    cands = rule.candidates || [];
  }
  return cands.filter((c) => c && c.length <= run && validFill(c));
}

// ── 코퍼스 (앞뒤 문맥 교차 검색) ────────────────────────────────────────
// 정규화한 문서 텍스트를 '\0' 로 이어 붙이고 2-gram 전위 색인으로 문맥을 찾는다.
// 위치는 모두 UTF-16 코드 단위 기준이다(고문서 한자는 BMP라 파이썬 판과 같다).
export class Corpus {
  constructor(entries) {
    this.info = [];
    this.starts = [];
    const parts = [];
    let pos = 0;
    for (const e of entries) {
      const t = norm(e.text);
      if (!t) continue;
      parts.push(t);
      this.info.push({ key: e.key, field: e.field, start: pos, length: t.length });
      this.starts.push(pos);
      pos += t.length;
      parts.push('\0');
      pos += 1;
    }
    this.buf = parts.join('');
    this.post = new Map();
    const buf = this.buf;
    for (let i = 0; i < buf.length - 1; i++) {
      const two = buf.slice(i, i + 2);
      if (two.includes('\0')) continue;
      const arr = this.post.get(two);
      if (arr) arr.push(i);
      else this.post.set(two, [i]);
    }
  }

  get size() {
    return this.info.length;
  }

  at(pos) {
    if (!this.starts.length) return null;
    let lo = 0;
    let hi = this.starts.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.starts[mid] <= pos) lo = mid + 1;
      else hi = mid;
    }
    const e = this.info[lo - 1];
    if (!e) return null;
    return pos >= e.start && pos < e.start + e.length ? e : null;
  }

  snippet(pos, fillLen, rightLen, pad = 10) {
    const e = this.at(pos);
    if (!e) return '';
    const lo = Math.max(e.start, pos - pad);
    const hi = Math.min(e.start + e.length, pos + fillLen + rightLen + pad);
    return (lo > e.start ? '…' : '') + this.buf.slice(lo, hi) + (hi < e.start + e.length ? '…' : '');
  }

  // 앞뒤 문맥이 일치하는 다른 자리에서 빈칸 글자를 찾는다(긴 문맥부터 줄여 가며).
  complete(left, right, maxGap = 3) {
    const lf = norm(left).slice(-10);
    const rf = norm(right).slice(0, 10);
    if (!rf || (lf.length < 2 && rf.length < 2)) return {};
    if (lf.length >= 2) {
      for (let llen = lf.length; llen > 1; llen--) {
        for (let rlen = rf.length; rlen > 1; rlen--) {
          const hits = this.scan(lf.slice(-llen), rf.slice(0, rlen), maxGap);
          if (Object.keys(hits).length) return hits;
        }
      }
    }
    if (lf.length >= 1) {
      // 앞 문맥이 한 글자뿐이어도(예: `兼□使`) 뒤 문맥이 길면 쓴다.
      for (let rlen = rf.length; rlen > 2; rlen--) {
        const hits = this.scan(lf.slice(-1), rf.slice(0, rlen), maxGap);
        if (Object.keys(hits).length) return hits;
      }
    }
    return {};
  }

  scan(left, right, maxGap) {
    const out = {};
    const buf = this.buf;
    const add = (fill, pos, glen, rlen2) => {
      const e = this.at(pos);
      if (!e) return;
      const bucket = out[fill] || (out[fill] = {});
      if (!bucket[e.key]) {
        bucket[e.key] = { field: e.field, snippet: this.snippet(pos, glen, rlen2), ctx: cjkLen(left) + cjkLen(right) };
      }
    };
    if (left.length >= 2) {
      const anchor = left.slice(-2);
      for (const p of this.post.get(anchor) || []) {
        const lstart = p - (left.length - 2);
        if (lstart < 0) continue;
        if (buf.slice(lstart, p + 2) !== left) continue;
        const s = p + 2;
        for (let g = maxGap; g > 0; g--) {
          if (s + g + right.length > buf.length) break;
          const fill = buf.slice(s, s + g);
          if (fill.includes('\0') || hasBox(fill)) break;
          if (!validFill(fill)) continue;
          if (buf.slice(s + g, s + g + right.length) !== right) continue;
          add(fill, s, g, right.length);
          break;
        }
      }
    } else {
      // 빈칸이 문서 첫머리: 뒤 문맥만으로 찾는다.
      const anchor = right.slice(0, 2);
      for (const p of this.post.get(anchor) || []) {
        for (let g = maxGap; g > 0; g--) {
          const start = p - g;
          if (start < 0) continue;
          const fill = buf.slice(start, p);
          if (fill.includes('\0') || hasBox(fill) || !validFill(fill)) continue;
          if (left && buf.slice(start - left.length, start) !== left) continue;
          add(fill, start, g, right.length);
          break;
        }
      }
    }
    return out;
  }

  // 한쪽 문맥(3자 이상)만으로 앞/뒤 글자를 훑는다 — 낮은 확신의 보조 근거.
  wildcard(left, right, maxGap = 2, limit = 8) {
    const L = norm(left).slice(-6);
    const R = norm(right).slice(0, 6);
    const out = {};
    const buf = this.buf;
    const add = (fill, pos, glen, rlen2) => {
      if (!validFill(fill)) return;
      const e = this.at(pos);
      if (!e) return;
      const bucket = out[fill] || (out[fill] = {});
      if (!bucket[e.key] && Object.keys(bucket).length < limit) {
        bucket[e.key] = { field: e.field, snippet: this.snippet(pos, glen, rlen2) };
      }
    };
    if (R.length >= 3) {
      const anchor = R.slice(0, 3);
      for (const p of this.post.get(anchor.slice(0, 2)) || []) {
        if (buf.slice(p, p + 3) !== anchor) continue;
        for (let g = 1; g <= maxGap; g++) {
          const st = p - g;
          if (st < 0) continue;
          const fill = buf.slice(st, p);
          if (fill.includes('\0') || hasBox(fill)) continue;
          add(fill, st, g, 3);
          break;
        }
      }
    } else if (L.length >= 4) {
      const anchor = L.slice(-3);
      for (const p of this.post.get(anchor.slice(0, 2)) || []) {
        if (buf.slice(p, p + 3) !== anchor) continue;
        const st = p + 3;
        for (let g = 1; g <= maxGap; g++) {
          const fill = buf.slice(st, st + g);
          if (fill.length < g || fill.includes('\0') || hasBox(fill)) break;
          if (!validFill(fill)) break;
          add(fill, st, g, 0);
          break;
        }
      }
    }
    return out;
  }
}

export function buildCorpus(docs, keyOf) {
  const entries = [];
  for (const d of docs) {
    for (const f of SEARCH_FIELDS) {
      const t = d[f] || '';
      if (t) {
        entries.push({ key: keyOf(d), field: f, text: t });
        break;
      }
    }
  }
  return new Corpus(entries);
}

export function buildCitationCorpus() {
  const entries = [];
  const source = {};
  CITATIONS.forEach((c, i) => {
    source[`CITE${i}`] = c.source;
    for (const v of [c.text, ...(c.variants || [])]) {
      if (v) entries.push({ key: `CITE${i}:${c.source}`, field: 'citation', text: v });
    }
  });
  const corpus = new Corpus(entries);
  corpus.source = source; // 출처 이름(전거) — 후보에 붙여 보여 준다
  return corpus;
}

// ── 빈칸 위치·문맥 ──────────────────────────────────────────────────────
export function lacunaPositions(text, boxes = BOXES) {
  const pat = new RegExp('[' + escapeRe(boxes) + ']+', 'g');
  const items = [];
  let m;
  while ((m = pat.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    const line = text.slice(0, start).split('\n').length;
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    let lineEnd = text.indexOf('\n', start);
    if (lineEnd === -1) lineEnd = text.length;
    items.push({
      offset: start,
      end,
      run: end - start,
      line,
      line_start: lineStart,
      col: [...text.slice(lineStart, start)].length + 1, // 글자(코드 포인트) 기준
      line_text: text.slice(lineStart, lineEnd).trim(),
      left: norm(text.slice(Math.max(0, start - 40), start)).slice(-16),
      right: norm(text.slice(end, end + 40)).slice(0, 16),
    });
    if (m[0].length === 0) pat.lastIndex += 1;
  }
  return items;
}

// 같은 문서 안에서 길이·글자가 거의 같은 다른 줄 — 병렬(대칭) 근거.
export function parallelCandidates(text, offset, run, boxes = BOXES) {
  const lines = text.split('\n');
  if (lines.length < 2) return [];
  let acc = 0;
  let targetIdx = -1;
  let targetCol = 0;
  for (let i = 0; i < lines.length; i++) {
    if (acc <= offset && offset < acc + lines[i].length + 1) {
      targetIdx = i;
      targetCol = offset - acc;
      break;
    }
    acc += lines[i].length + 1;
  }
  if (targetIdx < 0) return [];
  const target = lines[targetIdx];
  const tNorm = norm(target);
  const boxNormPos = norm(target.slice(0, targetCol)).length;
  const out = [];
  lines.forEach((ln, j) => {
    if (j === targetIdx || !ln.trim()) return;
    const oNorm = norm(ln);
    if (oNorm.length !== tNorm.length || oNorm.length < 2) return;
    const diffs = [];
    for (let k = 0; k < tNorm.length; k++) if (tNorm[k] !== oNorm[k]) diffs.push(k);
    if (!diffs.length || diffs.length > Math.max(1, Math.floor(tNorm.length / 12))) return;
    if (diffs.some((k) => !boxes.includes(tNorm[k]))) return;
    const cand = oNorm.slice(boxNormPos, boxNormPos + run);
    if (cand.length === run && !hasBox(cand)) out.push({ text: cand, line: j + 1, source_line: ln.trim() });
  });
  return out;
}

// `(… □·(?)는 확인 필요)` 처럼 해설 문구 안에 든 기호는 문서 글자가 아니다.
export function isLegend(text, pos) {
  const lineStart = pos.line_start || 0;
  const line = text.slice(lineStart, lineStart + 200);
  const idx = pos.offset - lineStart;
  const seg = line.slice(0, idx);
  const count = (s, ch) => s.split(ch).length - 1;
  if (count(seg, '(') <= count(seg, ')') && count(seg, '[') <= count(seg, ']')) return false;
  const near = line.slice(Math.max(0, idx - 40), idx + 60);
  return /판독|확인\s*필요|흘림|글씨|범례|메모|해설/.test(near);
}

const NOTE_MARK = /가렸|먹\s*얼룩|먹으로|훼손|판독|결손|번짐|흘림|지워|마모|보입니다/;

// 해제에서 *이* 빈칸을 설명한 문장만 뽑는다(사람이 쓴 근거).
export function noteHint(note, left, right, limit = 220) {
  if (!note) return '';
  const toks = [left.slice(-4), left.slice(-3), left.slice(-2), right.slice(0, 2), right.slice(0, 3), right.slice(0, 4)]
    .filter((t) => t && t.length >= 2);
  const parts = note.split(/(?<=다\.)\s+|(?<=。)\s*/);
  const picked = [];
  for (const p of parts) {
    const s = p.trim();
    if (!s) continue;
    if (s.includes('□')) picked.push(s);
    else if (toks.some((t) => s.includes(t)) && NOTE_MARK.test(s)) picked.push(s);
  }
  return picked.slice(0, 2).join(' ').slice(0, limit);
}

export function imageRefs(doc, iiif) {
  const img = doc.img || '';
  const refs = { viewer: doc.viewer || '', canvas: '', image: '' };
  if (iiif) {
    refs.canvas = `${iiif}canvas/${doc.o}`;
    if (img) refs.image = iiif + img.replace(/^\.?\//, '').replace(/^\/?images?\//, '');
  }
  return refs;
}

function snippetOf(text, pos, run) {
  const ls = pos.line_start || 0;
  let le = text.indexOf('\n', pos.end);
  if (le === -1) le = text.length;
  const lo = Math.max(ls, pos.offset - 18);
  const hi = Math.min(le, pos.end + 18);
  const pre = text.slice(lo, pos.offset);
  const post = text.slice(pos.end, hi);
  return (lo > ls ? '…' : '') + pre + '⟦' + '□'.repeat(run) + '⟧' + post + (hi < le ? '…' : '');
}

// ── 한 빈칸의 후보 묶음 ─────────────────────────────────────────────────
function buildItem({ doc, key, field, text, pos, run, corpus, cites, iiif }) {
  const left = pos.left;
  const right = pos.right;
  const base = {
    id: `${key}:${field}:${pos.offset}`,
    doc: key,
    field,
    offset: pos.offset,
    line: pos.line,
    col: pos.col,
    run,
    left: left.slice(-12),
    right: right.slice(0, 12),
    snippet: snippetOf(text, pos, run),
    image: imageRefs(doc, iiif),
  };
  if (isLegend(text, pos)) {
    return {
      ...base,
      legend: true,
      candidates: [],
      warnings: ['이 □는 문서 본문이 아니라 해설·범례 문구 속 기호다 — 추정 대상이 아니다.'],
    };
  }
  const cands = new Map();
  const slot = (c) => {
    let e = cands.get(c);
    if (!e) {
      e = { rules: [], corpus: {}, cites: {}, parallel: [], wildcard: {} };
      cands.set(c, e);
    }
    return e;
  };

  // ① ② 패턴 규칙
  for (const rule of RULES) {
    const list = ruleCandidates(rule, left, right, run);
    list.forEach((c, rank) => slot(c).rules.push({ rule, rank }));
  }

  // ③ 전거 대조
  const gap = Math.min(3, Math.max(1, run));
  for (const [c, hits] of Object.entries(cites.complete(left, right, gap))) {
    const e = slot(c);
    for (const [k, info] of Object.entries(hits)) {
      e.cites[k] = { source: cites.source[k.split(':')[0]] || k, snippet: info.snippet };
    }
  }

  // ④ 코퍼스 교차 (같은 문서의 다른 필드도 버리지 않고 표시만 한다)
  for (const [c, hits] of Object.entries(corpus.complete(left, right, gap))) {
    const e = slot(c);
    for (const [k, info] of Object.entries(hits)) {
      e.corpus[k === key ? `${k} (같은 문서)` : k] = info;
    }
  }

  // ④-b 양쪽 문맥 일치가 없을 때만 — 한쪽 문맥만 맞는 보조 후보
  if (!cands.size) {
    const wild = corpus.wildcard(left, right, gap);
    let ranked = Object.entries(wild).sort((a, b) => (Object.keys(b[1]).length - Object.keys(a[1]).length)
      || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const strong = ranked.filter(([, h]) => Object.keys(h).length >= 2);
    ranked = (strong.length ? strong : ranked).slice(0, 6);
    for (const [c, hits] of ranked) {
      const e = slot(c);
      e.wildcard = hits;
    }
  }

  // ②-b 같은 문서 병렬 줄
  for (const pc of parallelCandidates(text, pos.offset, run)) slot(pc.text).parallel.push(pc);

  // 점수 — 정형 하나만으로는 '높음'을 넘기 어렵고, 코퍼스 1건은 '중간', 한쪽 문맥만이면 '낮음'.
  const corpusCands = [...cands.entries()].filter(([, e]) => Object.keys(e.corpus).length).map(([c]) => c);
  const scored = [];
  for (const [c, e] of cands) {
    let s = 0;
    if (e.rules.length) {
      const best = e.rules.reduce((a, b) => ((STRENGTH[a.rule.strength || 'low'] || 0.26) >= (STRENGTH[b.rule.strength || 'low'] || 0.26) ? a : b));
      s += (STRENGTH[best.rule.strength || 'low'] || 0.26) / (1 + 0.12 * best.rank);
    }
    const n = Object.keys(e.corpus).length;
    if (n) {
      const ctx = Math.max(0, ...Object.values(e.corpus).map((v) => v.ctx || 0));
      const per = ctx >= 6 ? 0.12 : ctx >= 4 ? 0.08 : 0.04;
      s += Math.min(0.3, per * n) + (n >= 2 ? 0.1 : 0);
      if (corpusCands.length === 1 && n >= 2) s += 0.08;
    }
    if (Object.keys(e.cites).length) s += 0.25;
    if (e.parallel.length) s += 0.12;
    if (Object.keys(e.wildcard).length) s += Math.min(0.2, 0.09 * Object.keys(e.wildcard).length);
    s = Math.round(Math.min(s, 0.95) * 1000) / 1000;
    scored.push({
      text: c,
      score: s,
      confidence: confidenceOf(s),
      rules: e.rules.map(({ rule }) => ({ id: rule.id, slot: rule.slot || '', strength: rule.strength || '', basis: rule.basis || '', evidence_type: rule.evidence_type || 'structural' })),
      corpus: Object.entries(e.corpus).map(([k, v]) => ({ doc: k, field: v.field, snippet: v.snippet })),
      wildcard: Object.entries(e.wildcard).map(([k, v]) => ({ doc: k, field: v.field, snippet: v.snippet })),
      citations: Object.values(e.cites).map((v) => ({ source: v.source, snippet: v.snippet })),
      parallel: e.parallel,
    });
  }
  scored.sort((a, b) => b.score - a.score || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0));

  const warnings = [LACUNA_WARNING];
  if (run > 1) {
    if (scored.length && scored[0].text.length < run) {
      warnings.push(`빈칸 ${run}자 중 ${scored[0].text.length}자만 채우는 후보다 — 나머지 자리는 공백·훼손일 수 있다.`);
    } else {
      warnings.push(`연속 빈칸 ${run}자 — 후보를 붙여 읽기 전에 이미지로 자리 수를 확인한다.`);
    }
  }
  if (!scored.length) warnings.push('자동 후보 없음 — 이 빈칸은 사람이 원문 이미지를 보고 판독해야 한다.');
  const near = text.slice(Math.max(0, pos.offset - 3), pos.offset + run + 3);
  if (pos.line_text.includes('(?)') || near.includes('(?)')) {
    warnings.push('원 판독에 (?) 표시가 붙은 자리다 — 판독자도 확신하지 못한 글자다.');
  }

  return {
    ...base,
    doc_note_hint: noteHint(doc.note || '', left, right),
    candidates: scored.slice(0, 5),
    warnings,
  };
}

// 문서 하나의 빈칸 전부(고른 필드만) — maxScan 으로 앞에서 몇 자리만 볼 수 있다.
export function analyzeDocument({ doc, key, field, corpus, cites, iiif, boxes = BOXES, maxScan = 0 }) {
  const fields = field === 'all' ? SEARCH_FIELDS : [field];
  const items = [];
  for (const f of fields) {
    const text = doc[f] || '';
    if (!hasBox(text)) continue;
    for (const pos of lacunaPositions(text, boxes)) {
      items.push(buildItem({ doc, key, field: f, text, pos, run: pos.run, corpus, cites, iiif }));
      if (maxScan && items.length >= maxScan) return items;
    }
  }
  return items;
}

// ── 사람이 읽는 보고 — 원문은 그대로, 후보는 근거와 함께 ──────────────────
const EV = {
  idiom: '① 관용구·서간 투식',
  structural: '② 날짜·간지·관직·수량',
};
const STRUCTURAL_SLOT = /연호|날짜|관직|수량|간지|서식/;

// 근거 번호 — 규칙의 evidence_type 보다 slot 이 더 정확한 경우가 있다(예: day-haeng 은 idiom 표시지만 날짜 정형).
const evLabel = (ev) => (STRUCTURAL_SLOT.test(ev.slot || '') ? EV.structural : (EV[ev.evidence_type] || EV.structural));

const shortDoc = (s, n = 60) => (String(s || '').length <= n ? String(s || '') : String(s || '').slice(0, n - 1) + '…');

function evidenceLines(c) {
  const rows = [];
  for (const ev of c.rules.slice(0, 2)) {
    rows.push(`    근거 ${evLabel(ev)} ${ev.id}${ev.slot ? `(${ev.slot})` : ''}: ${ev.basis}`);
  }
  if (c.corpus.length) {
    const docs = c.corpus.slice(0, 4).map((x) => x.doc).join(', ');
    rows.push(`    근거 ④ 코퍼스 교차 ${c.corpus.length}건: ${docs}${c.corpus.length > 4 ? ' …' : ''} — 예 「${shortDoc(c.corpus[0].snippet, 70)}」`);
  }
  if (c.wildcard.length) {
    const docs = c.wildcard.slice(0, 4).map((x) => x.doc).join(', ');
    rows.push(`    근거 ④-b 한쪽 문맥만 일치 ${c.wildcard.length}건(보조): ${docs} — 예 「${shortDoc(c.wildcard[0].snippet, 70)}」`);
  }
  if (c.citations.length) {
    rows.push(`    근거 ③ 전거 ${c.citations[0].source}: 「${shortDoc(c.citations[0].snippet, 70)}」`);
  }
  if (c.parallel.length) {
    rows.push(`    근거 ②-b 같은 문서 병렬 줄 ${c.parallel.length}건: 「${shortDoc(c.parallel[0].source_line, 70)}」`);
  }
  return rows;
}

export function renderDocumentReport({ doc, key, items, field, maxCandidates = 3, detailLimit = 15 }) {
  const first = items.find((it) => it.image && (it.image.image || it.image.canvas || it.image.viewer));
  const real = items.filter((it) => !it.legend).length;
  const legend = items.length - real;
  const head = [
    `[${key}] ${doc.title || '(제목 없음)'}`,
    `${doc.type || '유형 미상'} · ${doc.year || '연도 미상'}${doc.ep ? ` · ${doc.ep}` : ''} · 빈칸 ${real}자리(field=${field})`
      + (legend ? ` · 해설·범례 문구 속 기호 ${legend}자리 별도` : ''),
    '원문의 □는 그대로 두고, 아래는 근거를 붙인 추정 후보입니다.',
  ];
  if (first && first.image.image) head.push(`⑤ 원문 이미지: ${first.image.image}${first.image.canvas ? ` · 캔버스 ${first.image.canvas}` : ''}`);
  if (first && first.image.viewer) head.push(`⑤ 자료관 뷰어: ${first.image.viewer}`);
  head.push('');
  const body = [];
  items.forEach((it, i) => {
    const n = i + 1;
    const tag = field.includes('+') ? `[${it.field}] ` : '';
    if (it.legend) {
      body.push(`${n}) ${tag}${it.line}번째 줄 ${it.col}번째 글자 · 연속 ${it.run}자 — ${it.warnings[0]}`);
      return;
    }
    const detail = i < detailLimit;
    if (!detail) {
      const best = it.candidates[0];
      body.push(`${n}) ${tag}${it.line}번째 줄 ${it.col}번째 글자 · ${it.run}자: ${best ? `${best.text}(${best.confidence})` : '후보 없음'}`);
      return;
    }
    body.push(`${n}) ${tag}${it.line}번째 줄 ${it.col}번째 글자 · 연속 ${it.run}자`);
    body.push(`   문맥: ${it.snippet}`);
    if (it.doc_note_hint) body.push(`   해제 단서: ${shortDoc(it.doc_note_hint, 200)}`);
    const cands = it.candidates.slice(0, maxCandidates);
    if (!cands.length) {
      body.push('   후보: 없음 — 근거를 찾지 못했습니다. 원문 이미지를 보고 사람이 판독해야 합니다.');
    } else {
      cands.forEach((c, k) => {
        body.push(`   ${k === 0 ? '후보' : '대안'}: ${c.text} — 신뢰도 ${c.confidence} (${c.score})`);
        body.push(...evidenceLines(c));
      });
      if (it.candidates.length > cands.length) {
        body.push(`   (후보 ${it.candidates.length}개 중 ${cands.length}개 — max_candidates 1~5로 조절)`);
      }
    }
    if (!first || !first.image.image) {
      const img = it.image.image || it.image.canvas || it.image.viewer;
      body.push(`   ⑤ 원문 이미지: ${img || '(주소 없음)'}`);
    }
  });
  if (items.length > detailLimit) {
    body.push('', `※ ${detailLimit}자리까지만 상세히 보였습니다 — 나머지 ${items.length - detailLimit}자리는 위 요약 줄에 최우선 후보만 적었습니다.`);
  }
  return [...head, ...body, '', LACUNA_WARNING, LACUNA_FOOTNOTE].join('\n');
}

export { RULES as LACUNA_RULE_LIST, CITATIONS as LACUNA_CITATION_LIST };

// ── 도구 응답(문자열) — route.js 가 얇게 감싸 쓴다 ───────────────────────
// ctx: { docs, docRef, findDoc, episodeByKey, docsOfEpisode, iiifOf, corpus, cites, counts }
const STATS = new WeakMap();
function statsOf(docs) {
  let s = STATS.get(docs);
  if (s) return s;
  const mk = () => ({ docs: 0, docsAll: 0, positions: 0, boxes: 0, sample: [] });
  s = { original: mk(), read: mk() };
  for (const d of docs) {
    const ref = d.ep ? `${d.ep}#${d.o}` : `${d.slug}#${d.o}`;
    for (const f of SEARCH_FIELDS) {
      const all = lacunaPositions(d[f] || '', BOXES);
      if (!all.length) continue;
      s[f].docsAll += 1;
      const pos = all.filter((p) => !isLegend(d[f] || '', p));
      if (!pos.length) continue;
      s[f].docs += 1;
      s[f].positions += pos.length;
      s[f].boxes += pos.reduce((a, x) => a + x.run, 0);
      if (s[f].sample.length < 3) s[f].sample.push(ref);
    }
  }
  STATS.set(docs, s);
  return s;
}

export function lacunaToolText(ctx, { id = '', ep = '', field = 'original', maxCandidates = 3 }) {
  const { docs, docRef, findDoc, episodeByKey, docsOfEpisode, iiifOf, corpus, cites, counts } = ctx;
  const fieldNote = field === 'all' ? 'original+read' : field;
  const other = field === 'original' ? 'read' : field === 'read' ? 'original' : '';

  // (1) 문서 하나 — 빈칸마다 후보·근거·이미지
  if (String(id || '').trim()) {
    const i = findDoc(id);
    if (i == null) {
      const m = String(id).match(/^\s*(?:EP\.?)?\s*(\d{1,4})\s*#/i);
      const hint = m && Number(m[1]) > counts.episodes ? `\n- ${m[1]}편은 없습니다 — 편 번호는 1~${counts.episodes} 사이입니다.` : '';
      return `'${id}' 문서를 찾지 못했습니다. 자료ID 전체 또는 "EP.02#2" 형식으로 주세요.${hint}\n찾는 법: curation_search(query="…") · 빈칸 문서 개요: curation_lacuna()`;
    }
    const d = docs[i];
    const key = docRef(d);
    const items = analyzeDocument({ doc: d, key, field, corpus, cites, iiif: iiifOf(d) });
    if (!items.length) {
      return `[${key}] ${d.title || ''}\n${fieldNote} 필드에는 □(빈칸)가 없습니다.${other ? ` field="${other}"로도 확인해 보세요.` : ''}\n→ 원문·판독 전문: curation_item(id="${key}")`;
    }
    return renderDocumentReport({ doc: d, key, items, field: fieldNote, maxCandidates });
  }

  // (2) 편 하나 — □가 있는 문서와 최우선 후보만 요약
  if (String(ep || '').trim()) {
    const e = episodeByKey(ep);
    if (!e) return `'${ep}' 편을 찾지 못했습니다.\n- 편 번호는 1~${counts.episodes} 사이입니다(예: "145", "EP.145").\n- 번호 전 기획 예시 ${counts.episodes_pre_series}편은 폴더 이름으로만 찾을 수 있습니다.`;
    const fields = field === 'all' ? SEARCH_FIELDS : [field];
    const rows = [];
    for (const d of docsOfEpisode(e)) {
      const key = docRef(d);
      const pos = fields.reduce((a, ff) => a + lacunaPositions(d[ff] || '', BOXES).filter((p) => !isLegend(d[ff] || '', p)).length, 0);
      if (!pos) continue;
      const first = analyzeDocument({ doc: d, key, field, corpus, cites, iiif: iiifOf(d), maxScan: 1 })[0];
      const best = first && first.candidates[0];
      rows.push(`${rows.length + 1}. [${key}] ${d.year || '연도 미상'} · ${d.type || '유형 미상'} · ${oneLine(d.title, 50)} — 빈칸 ${pos}자리`
        + (best ? `\n   최우선 후보: ${best.text}(${best.confidence}) — ${first.snippet}` : '\n   자동 후보 없음 — 원문 이미지를 보고 사람이 판독해야 합니다.'));
    }
    if (!rows.length) {
      return `[${e.ep}] ${e.title}\n문서 ${e.docs}건 가운데 ${fieldNote} 필드에 □(빈칸)가 있는 문서가 없습니다.`
        + (other ? `\n→ field="${other}"(다른 필드)로도 확인해 보세요.` : '')
        + `\n→ 편 구성: curation_episode(episode="${e.ep}")`;
    }
    return `[${e.ep}] ${e.title}\n□(빈칸)가 있는 문서 ${rows.length}건 (field=${fieldNote})\n\n` + rows.join('\n')
      + `\n\n→ 문서 하나 자세히: curation_lacuna(id="${rows[0].match(/\[([^\]]+)\]/)[1]}") — 후보·근거·원문 이미지\n`
      + LACUNA_WARNING;
  }

  // (3) 아무것도 없으면 — 데이터셋 개요와 쓰는 법
  const s = statsOf(docs);
  const line = (x, label) => `- ${label}: 문서 ${x.docsAll}건 · 본문 빈칸 ${x.boxes}자(${x.positions}자리)`
    + (x.docsAll > x.docs ? ` · 해설·범례 문구 속 기호만 있는 문서 ${x.docsAll - x.docs}건` : '')
    + ` — 예: ${x.sample.join(', ')}`;
  return `「고문서 한 장」 문서 ${counts.docs + counts.docs_pre_series}건의 빈칸(□) 추정 — 원문은 고치지 않고 후보·근거·신뢰도·출처·원문 이미지만 냅니다.\n\n`
    + line(s.original, 'original(원문)') + '\n' + line(s.read, 'read(판독문)') + '\n\n'
    + '쓰는 법\n- 문서 하나: curation_lacuna(id="EP.02#2") → 빈칸마다 후보·근거 유형·신뢰도·출처·IIIF 이미지\n'
    + '- 편 하나: curation_lacuna(ep="145") → 그 편에서 □가 있는 문서와 최우선 후보만 요약\n'
    + '- field="read"로 판독문의 □를 보거나 field="all"로 둘 다 볼 수 있습니다.\n\n'
    + `예: EP.02#2의 陰曆八月二十□行 → 日(신뢰도 높음, ② …日行 정형). ${LACUNA_WARNING}`;
}
