// 고문서 빈칸(□) 추정 — `plugins/lacuna-inference` 의 lacuna_infer.py·patterns.md 를
// JavaScript 로 옮긴 읽기 전용 엔진. 원문(□)은 절대 고치지 않고, 별도의 '추정 후보' 층만 낸다.
//
// 근거 5종
//   ① 관용구·서간 투식        : lacuna_rules.js 의 evidence_type: idiom 규칙
//   ② 날짜·간지·관직·수량·대칭 : structural 규칙 + 같은 문서의 병렬 줄
//   ③ 경전·고전 인용 대조      : lacuna_rules.js 의 citations
//   ④ 코퍼스 내부 교차 검색    : 같은 데이터셋 다른 문서에서 앞뒤 문맥이 일치하는 구절
//   ⑤ 원문 이미지 잔존 필획    : 이미지·캔버스·뷰어 주소를 함께 내고, 판독은 사람이 한다
//   ⑥ 잔획·부수 단서 (v1.2)    : partial_clue 로 준 부수·총획에 맞는 글자를 교차 가중·재정렬
//   ⑦ 같은 문서 안 대조 (v1.4): 원문↔판독 상호 보완 · 국역 날짜 · 연호 원년+문서 연도
//
// 이 파일은 데이터를 읽지 않는다(순수 함수). 코퍼스·문서는 호출부(route.js)가 DOCS 로 만든다.
import { LACUNA_PATTERNS } from './lacuna_rules.js';
import { LACUNA_RADICALS } from './lacuna_radicals.js';
import { oneLine, dataOnlyChars } from './text.js';

export const LACUNA_WARNING = '※ 미확정 참고용 가설이며 원문 판독이 아닙니다 — 인용·전시·간행에는 원문 이미지 대조와 사람 검토가 필요합니다.';
export const LACUNA_FOOTNOTE = '※ 원문의 □는 지우거나 덮어쓰지 않았습니다. 후보는 근거와 신뢰도를 붙인 가설일 뿐이며, ⑤ 원문 이미지에서 필획을 확인하기 전에는 확정이 아닙니다.';

// ── 빈칸 자리의 정본 표기 ────────────────────────────────────────────────
//   같은 자리를 부를 때마다 말이 달라지지 않도록, 글자 오프셋(1부터)과 자리 번호를
//   한 가지 문장으로 고정한다. 예: '원문 31번째 글자부터 1글자 · slot_index_1based=1 (총 2자리)'
const fieldLabel = (f) => (f === 'read' ? '판독문' : '원문');
export const charSpan = (it) => `${fieldLabel(it.field)} ${it.offset + 1}번째 글자부터 ${it.run}글자`;
export const slotPos = (it, no, total) => `${charSpan(it)} · slot_index_1based=${no} (총 ${total}자리)`;
export const BOXES = '□▢';
export const LACUNA_FIELDS = ['original', 'read', 'all'];
export const MAX_QUERY_TEXT = 2000;   // 임의 텍스트(text=) 입력 상한 — 넘으면 한국어 안내로 거부
export const QUERY_DISCLAIMER = '미확정 추정 가설 — 원문 □ 불변';

const STRENGTH = { high: 0.62, medium: 0.44, low: 0.26 };
const CONF_HIGH = 0.62;
const CONF_MID = 0.38;
const SEARCH_FIELDS = ['original', 'read'];
const RULES = LACUNA_PATTERNS.rules || [];
const CITATIONS = LACUNA_PATTERNS.citations || [];
const CLUE_WEIGHT = 0.12;      // ⑥ 잔획·부수 단서가 맞을 때 더하는 점수 (파이썬 판과 같은 값)
const CLUE_ONLY_BASE = 0.06;   // 단서만 맞고 문맥 근거가 얕은 후보
const CLUE_ONLY_PER_DOC = 0.04;
// ⑧ 동일 편·문서 교차 (v1.5.0) — 점수는 lacuna_infer.py 와 같다
const CROSS_SAME_DOC = 0.36;
const CROSS_SAME_DOC_ONE = 0.30;
const CROSS_SAME_EP = 0.32;
const CROSS_EP_META = 0.28;
const CROSS_AGREE = 0.06;
// 수량·날짜 글자는 ⑧ 후보로 쓰지 않는다 — 서식(양안·배지)의 빈 자리는 항목마다 값이 다르다
const CROSS_NO_FILL = new Set([...'〇元一二三四五六七八九十百千萬億廿卅初壹貳參肆伍陸柒捌玖拾佰仟'
  + '年月日時分寸尺斗升石束負結卜畝反步里間']);
const CROSS_FIELDS = ['read', 'original', 'title', 'caption', 'story', 'summary', 'note', 'translation', 'tdesc'];
const CROSS_EP_FIELDS = ['title', 'purpose', 'message', 'question', 'wish', 'backstage', 'collection', 'holder'];
// ⑩ 국역·해제 대조 (v1.7.0) — 규칙의 `ko_contains`를 확인할 한국어 서술 필드
const KO_FIELDS = ['translation', 'note', 'story', 'summary', 'caption'];
const CROSS_HAN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
const CROSS_TERM = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]{2,}/g;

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

// 판독 불확실 표시 `(?)`·`(…)`·`…` — 글자가 아니므로 대조 전에 지운다(v1.1).
const ANNOT = /\(\?*\)|\(…\)|\(마멸\)|\(훼손\)|…/g;

const CLUE_STROKE = /(?:총\s*)?(\d{1,2})\s*(?:획|strokes?)/i;
const CLUE_SPLIT = /[\s,/·+;|]+/;
const CLUE_BY_VARIANT = new Map();
const CLUE_BY_NAME = new Map();
for (const c of LACUNA_RADICALS.clues || []) {
  for (const v of [c.char, ...(c.variants || [])]) if (v) CLUE_BY_VARIANT.set(v, c);
  for (const n of c.names || []) CLUE_BY_NAME.set(n, c);
}

// 부분 단서(`氵`, `삼수변`, `氵 10획`, `10획`)를 부수 번호·총획 조건으로 푼다 — lacuna_infer.py 와 같은 문구.
export function parseClue(raw) {
  const asked = String(raw == null ? '' : raw).trim();
  const out = { ok: false, asked, radical: null, strokes: null, label: '', position: '', note: '', id: '' };
  if (!asked) {
    out.note = '부분 단서가 비었습니다.';
    return out;
  }
  let work = asked;
  const m = CLUE_STROKE.exec(work);
  if (m) {
    out.strokes = Number(m[1]);
    if (!(out.strokes >= 1 && out.strokes <= 40)) {
      out.note = `획수 ${out.strokes}이(가) 1~40 범위를 벗어났습니다.`;
      out.strokes = null;
      return out;
    }
    work = `${work.slice(0, m.index)} ${work.slice(m.index + m[0].length)}`.trim();
  }
  const tokens = work.split(CLUE_SPLIT).filter(Boolean);
  let clue = null;
  const rest = [];
  for (const tok of tokens) {
    if (!clue && CLUE_BY_VARIANT.has(tok)) clue = CLUE_BY_VARIANT.get(tok);
    else if (!clue && CLUE_BY_NAME.has(tok)) clue = CLUE_BY_NAME.get(tok);
    else rest.push(tok);
  }
  if (rest.length) {
    out.note = `부분 단서 '${asked}' 가운데 '${rest.join(' ')}'을(를) 알아보지 못했습니다 — `
      + '부수 글자(예: 氵 亻 訁 辶 日 木 心 艹)나 이름(삼수변·사람인변·책받침·날일·나무목), '
      + '또는 총획(예: 10획).';
    return out;
  }
  if (!clue && out.strokes == null) {
    out.note = `부분 단서 '${asked}'을(를) 알아보지 못했습니다 — `
      + '부수 글자(예: 氵 亻 訁 辶 日 木 心 艹)나 이름(삼수변·사람인변·책받침·날일·나무목), '
      + '또는 총획(예: 10획).';
    return out;
  }
  if (clue) {
    out.radical = clue.radical;
    out.position = clue.position || '';
    out.id = clue.id || '';
    const variants = clue.variants || [];
    const names = clue.names || [];
    let sym;
    if (tokens.includes(clue.char)) sym = clue.char;
    else if (variants.length) sym = variants[0];
    else sym = clue.char || '';
    let name = names[0] || '';
    if (variants.includes(sym)) {
      const shaped = names.find((n) => /변|머리|받침/.test(n));
      if (shaped) name = shaped;
    }
    out.label = name ? `${sym} ${name}` : sym;
    if (out.strokes) out.label += ` · 총 ${out.strokes}획`;
  } else {
    out.label = `총 ${out.strokes}획`;
  }
  out.ok = true;
  return out;
}

// 글자 하나가 단서에 맞는가 — true/false, 표에 없으면 null(모른다고 단정하지 않음).
export function charClueStatus(ch, clue) {
  if (!clue || !clue.ok) return null;
  const info = (LACUNA_RADICALS.chars || {})[ch];
  if (!info) return null;
  if (clue.radical != null && info[0] !== clue.radical) return false;
  if (clue.strokes != null && info[1] !== clue.strokes) return false;
  return true;
}

// 후보 글자(1~3자) 전체가 단서에 맞는가. 한 글자라도 어긋나면 false.
export function clueStatus(text, clue) {
  if (!clue || !clue.ok) return null;
  let unknown = false;
  for (const ch of String(text || '')) {
    const st = charClueStatus(ch, clue);
    if (st === false) return false;
    if (st === null) unknown = true;
  }
  return unknown ? null : true;
}

// 보고서에 쓸 ⑥ 근거 한 줄 — 氵(삼수변) 일치 · 海 10획.
export function clueEvidence(text, clue) {
  const parts = [];
  for (const ch of String(text || '')) {
    const info = (LACUNA_RADICALS.chars || {})[ch];
    if (info) parts.push(`${ch} ${info[1]}획`);
  }
  return `${(clue && clue.label) || ''} 일치${parts.length ? ` (${parts.join(', ')})` : ''}`;
}

export const cleanCtx = (s) => norm(s).replace(ANNOT, '');

// 표시를 지운 사본과 '사본 글자 → 원문 위치' 지도.
export function stripAnnot(s) {
  const out = [];
  const cmap = [];
  let i = 0;
  while (i < s.length) {
    ANNOT.lastIndex = i;
    const m = ANNOT.exec(s);
    if (m && m.index === i) {
      i = m.index + m[0].length;
      continue;
    }
    out.push(s[i]);
    cmap.push(i);
    i += 1;
  }
  return [out.join(''), cmap];
}

// 문맥 대조 — 정리된 문맥은 글자 그대로 비교한다(`□`도 한 글자로 본다).
const sameChar = (a, b) => a === b;

// 규칙 하나가 이 빈칸에 걸리는가 — 걸리면 후보 목록, 아니면 [].
// `ko_contains`(v1.7 ⑩)가 적힌 규칙은 문서의 국역·해제에 그 문구가 있을 때만 걸린다.
function ruleCandidates(rule, left, right, run, docType = '', koText = '') {
  const [lo, hi] = rule.run || [1, 3];
  if (!(lo <= run && run <= hi)) return [];
  if (rule.types && docType && !rule.types.includes(docType)) return [];
  if (rule.ko_contains && !(koText && rule.ko_contains.some((s) => koText.includes(s)))) return [];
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
  constructor(entries, { clean = true } = {}) {
    this.info = [];
    this.starts = [];
    const parts = [];
    let pos = 0;
    for (const e of entries) {
      const raw = norm(e.text);
      if (!raw) continue;
      // 대조용으로 `(?)`·`…` 표시를 지운 사본을 쓰고, 위치는 원문으로 되돌릴 수 있게 지도를 남긴다.
      // clean=false 이면 표시를 그대로 둔 '원문 버퍼'(느슨한 보조 일치용).
      const [t, cmap] = clean ? stripAnnot(raw) : [raw, Array.from({ length: raw.length }, (_, i) => i)];
      if (!t) continue;
      parts.push(t);
      this.info.push({ key: e.key, field: e.field, start: pos, length: t.length, raw, cmap });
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

  // 빈칸 자리를 `…`로 표시한 주변 구절 — 원문(표시 그대로)에서 잘라 낸다.
  snippet(pos, fillLen, rightLen, pad = 10) {
    const e = this.at(pos);
    if (!e) return '';
    const { cmap, raw } = e;
    const c0 = pos - e.start;
    const c1 = Math.min(e.length - 1, c0 + Math.max(fillLen, 1) - 1);
    const o0 = cmap[c0] != null ? cmap[c0] : 0;
    const o1 = cmap[c1] != null ? cmap[c1] + 1 : raw.length;
    const lo = Math.max(0, o0 - pad);
    const hi = Math.min(raw.length, o1 + pad);
    return (lo > 0 ? '…' : '') + raw.slice(lo, hi) + (hi < raw.length ? '…' : '');
  }

  // 앞뒤 문맥이 일치하는 다른 자리에서 빈칸 글자를 찾는다 — v1.1 최장 일치.
  complete(left, right, maxGap = 3) {
    const lf = cleanCtx(left).slice(-12);
    const rf = cleanCtx(right).slice(0, 12);
    if (rf.length < 2) return {};
    const noBox = (s) => !hasBox(s);
    if (lf.length >= 2 && noBox(lf.slice(-1)) && noBox(lf.slice(-2, -1))) {
      return this.scanComplete(lf, rf, maxGap, 'left');
    }
    if (rf.length >= 3 && noBox(rf.slice(0, 1)) && noBox(rf.slice(1, 2))) {
      return this.scanComplete(lf, rf, maxGap, 'right');
    }
    return {};
  }

  scanComplete(lf, rf, maxGap, anchorSide) {
    const buf = this.buf;
    const out = {};
    const store = (fill, s, g, ctxLen, rlen) => {
      const e = this.at(s);
      if (!e) return;
      const bucket = out[fill] || (out[fill] = {});
      if (!bucket[e.key]) bucket[e.key] = { field: e.field, snippet: this.snippet(s, g, rlen), ctx: ctxLen };
      else if (bucket[e.key].ctx < ctxLen) bucket[e.key].ctx = ctxLen;
    };
    if (anchorSide === 'left') {
      const anchor = lf.slice(-2);
      for (const p of this.post.get(anchor) || []) {
        let lmatch = 2;
        let j = lf.length - 3;
        let q = p - 1;
        while (j >= 0 && q >= 0 && sameChar(lf[j], buf[q])) { lmatch += 1; j -= 1; q -= 1; }
        for (let g = 1; g <= maxGap; g++) {
          const s = p + 2;
          const fill = buf.slice(s, s + g);
          if (fill.length < g || fill.includes('\0') || hasBox(fill)) break;
          if (!validFill(fill)) continue;
          // ① 그대로 맞붙는 자리
          let rmatch = 0;
          let rq = s + g;
          while (rmatch < rf.length && rq < buf.length && sameChar(rf[rmatch], buf[rq])) { rmatch += 1; rq += 1; }
          if (rmatch >= 2 && lmatch + rmatch >= 4) {
            store(fill, s, g, lmatch + rmatch, rmatch);
            break;
          }
          // ② 원문 쪽에 글자 하나가 더 남아 있는 자리(삭제 1) — 문맥이 길 때만
          if (lmatch >= 3) {
            rmatch = 0;
            rq = s + g + 1;
            while (rmatch < rf.length && rq < buf.length && sameChar(rf[rmatch], buf[rq])) { rmatch += 1; rq += 1; }
            if (rmatch >= 2 && lmatch + rmatch >= 6) {
              store(fill, s, g, lmatch + rmatch, rmatch);
              break;
            }
          }
        }
      }
      return out;
    }
    // 오른쪽 기준점 — 앞 문맥이 짧거나 `□`로 시작할 때
    const anchor = rf.slice(0, 2);
    for (const p of this.post.get(anchor) || []) {
      if (p + 2 > buf.length) continue;
      let rfix = 2;
      let q = p + 2;
      while (rfix < rf.length && q < buf.length && sameChar(rf[rfix], buf[q])) { rfix += 1; q += 1; }
      if (rfix < 3) continue;
      for (let g = 1; g <= maxGap; g++) {
        const s = p - g;
        if (s < 0) continue;
        const fill = buf.slice(s, p);
        if (fill.length < g || fill.includes('\0') || hasBox(fill)) continue;
        if (!validFill(fill)) continue;
        let lmatch = 0;
        let qq = s - 1;
        while (lmatch < lf.length && qq >= 0 && sameChar(lf[lf.length - 1 - lmatch], buf[qq])) { lmatch += 1; qq -= 1; }
        // 빈칸 바로 앞 글자가 남아 있으면 반드시 같아야 한다
        // — `兼□使爲差定事`가 `行節制使爲差定事`(行節制使)에 끌려가지 않게 하는 조건.
        if (lf.length >= 1 && !hasBox(lf.slice(-1)) && lmatch < 1) continue;
        if (lmatch + rfix < 5) continue;
        store(fill, s, g, lmatch + rfix, rfix);
        break;
      }
    }
    return out;
  }

  // 엄격 일치(complete)가 비었을 때만 쓰는 보조 일치 — 근거 표시는 `loose`.
  completeLoose(left, right, maxGap = 3, clean = true) {
    const prep = clean ? cleanCtx : norm;
    const lf = prep(left).slice(-10);
    const rf = prep(right).slice(0, 10);
    if (rf.length < 2) return {};
    const buf = this.buf;
    const out = {};
    const scan = (anchor, rlenFixed, gapAfter) => {
      for (const p of this.post.get(anchor) || []) {
        for (let g = 1; g <= maxGap; g++) {
          const s = gapAfter ? p + anchor.length : p - g;
          const fill = gapAfter ? buf.slice(s, s + g) : buf.slice(s, p);
          const tailStart = gapAfter ? s + g : p;
          const rightLen = rlenFixed;
          if (s < 0 || fill.length < g || fill.includes('\0') || hasBox(fill)) continue;
          if (!validFill(fill)) continue;
          if (rightLen && (tailStart + rightLen > buf.length || buf.slice(tailStart, tailStart + rightLen) !== rf.slice(0, rightLen))) continue;
          const e = this.at(s);
          if (!e) continue;
          const bucket = out[fill] || (out[fill] = {});
          if (!bucket[e.key]) {
            bucket[e.key] = { field: e.field, snippet: this.snippet(s, g, Math.max(rightLen, 2)), ctx: 4, loose: true };
          }
          break;
        }
      }
    };
    if (lf.length >= 2) {
      for (let rl = Math.min(rf.length, 6); rl > 1; rl--) {
        scan(lf.slice(-2), rl, true);
        if (Object.keys(out).length) return out;
      }
    }
    if (lf.length >= 1) {
      for (let rl = Math.min(rf.length, 6); rl > 2; rl--) {
        scan(lf.slice(-1), rl, true);
        if (Object.keys(out).length) return out;
      }
    }
    if (rf.length >= 3) {
      for (let rl = Math.min(rf.length, 6); rl > 2; rl--) {
        scan(rf.slice(0, rl), 0, false);
        if (Object.keys(out).length) return out;
      }
    }
    return out;
  }

  // 한쪽 문맥(3자 이상)만으로 앞/뒤 글자를 훑는다 — 낮은 확신의 보조 근거.
  wildcard(left, right, maxGap = 2, limit = 8) {
    const out = {};
    const seen = new Set();
    for (const [lf, rf] of [[cleanCtx(left), cleanCtx(right)], [norm(left), norm(right)]]) {
      const sig = lf + '\u0001' + rf;
      if (seen.has(sig)) continue;
      seen.add(sig);
      this.wildScan(out, lf.slice(-6), rf.slice(0, 6), maxGap, limit);
    }
    return out;
  }

  wildScan(out, L, R, maxGap, limit) {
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
        if (p + 3 > buf.length || buf.slice(p, p + 3) !== anchor) continue;
        for (let g = 1; g <= maxGap; g++) {
          const st = p - g;
          if (st < 0) continue;
          const fill = buf.slice(st, p);
          if (fill.length < g || fill.includes('\0') || hasBox(fill)) continue;
          add(fill, st, g, 3);
          break;
        }
      }
    } else if (L.length >= 4) {
      const anchor = L.slice(-3);
      for (const p of this.post.get(anchor.slice(0, 2)) || []) {
        if (p + 3 > buf.length || buf.slice(p, p + 3) !== anchor) continue;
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
  }
}

export function buildCorpus(docs, keyOf, opts = {}) {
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
  return new Corpus(entries, opts);
}

// ── ⑧ 동일 편·문서 교차용 한자 용어 색인 (v1.5.0, lacuna_infer.py 와 같은 규칙) ────
const hanTerms = (s) => (typeof s === 'string' && s ? (s.match(CROSS_TERM) || []) : []);

export function buildTermPools(docs, keyOf, episodes) {
  const doc = new Map();
  const ep = new Map();
  const meta = new Map();
  for (const d of docs) {
    const k = keyOf(d);
    const set = new Set();
    for (const f of CROSS_FIELDS) for (const t of hanTerms(d[f])) set.add(t);
    for (const p of d.persons || []) for (const t of hanTerms(p)) set.add(t);
    doc.set(k, set);
    if (!ep.has(d.ep)) ep.set(d.ep, new Map());
    ep.get(d.ep).set(k, set);
  }
  for (const e of episodes || []) {
    const set = new Set();
    for (const f of CROSS_EP_FIELDS) for (const t of hanTerms(e[f])) set.add(t);
    meta.set(e.ep, set);
  }
  return { doc, ep, meta };
}

// ⑧ 한 자리의 교차 근거 — 빈칸을 품은 한자 덩어리 전체가 다른 곳에 그대로 있을 때만.
export function crossEvidence(key, ep, text, off, run, pools, boxes = BOXES) {
  if (!pools) return {};
  let s = off;
  while (s > 0 && !boxes.includes(text[s - 1]) && CROSS_HAN.test(text[s - 1])) s -= 1;
  let e = off + run;
  while (e < text.length && !boxes.includes(text[e]) && CROSS_HAN.test(text[e])) e += 1;
  const P = text.slice(s, off);
  const S = text.slice(off + run, e);
  if (P.length + S.length < 2) return {};
  const both = !!P && !!S && P.length + S.length >= 3;
  const oneSide = (!P && S.length >= 2) || (!S && P.length >= 2);
  if (!(both || oneSide)) return {};
  const want = P.length + run + S.length;
  const matches = (t) => t.length === want && t.startsWith(P) && t.endsWith(S);
  const siblings = new Map();
  for (const [k2, t2] of (pools.ep.get(ep) || new Map())) {
    if (k2 === key) continue;
    for (const t of t2) {
      if (!matches(t)) continue;
      if (!siblings.has(t)) siblings.set(t, new Set());
      siblings.get(t).add(k2);
    }
  }
  const docHits = [...(pools.doc.get(key) || new Set())].filter(matches).sort();
  const groups = [];
  if (docHits.length) groups.push(['same_doc', docHits]);
  if (both) {
    const sib = [...siblings.entries()].filter(([t, ks]) => ks.size >= 2 && !docHits.includes(t)).map(([t]) => t).sort();
    if (sib.length) groups.push(['same_ep', sib]);
    const metaHits = [...(pools.meta.get(ep) || new Set())].filter(matches).sort();
    if (metaHits.length) groups.push(['ep_meta', metaHits]);
  }
  if (!groups.length) return {};
  const values = new Set();
  for (const [, found] of groups) for (const t of found) values.add(t.slice(P.length, P.length + run));
  if (values.size !== 1) return {};
  const ch = [...values][0];
  if (!validFill(ch)) return {};
  if ([...ch].some((c) => CROSS_NO_FILL.has(c))) return {};
  const out = {};
  for (const [name, found] of groups) {
    let label; let weight; let basis;
    const term = found[0];
    if (name === 'same_doc') {
      label = '같은 문서'; weight = both ? CROSS_SAME_DOC : CROSS_SAME_DOC_ONE;
      basis = `같은 문서 다른 곳에 '${term}'가 글자 그대로 있다 — 이 자리만 □`;
    } else if (name === 'same_ep') {
      label = '같은 편'; weight = CROSS_SAME_EP;
      const ks = [...(siblings.get(term) || new Set())].sort();
      basis = `같은 편 다른 문서 ${ks.length}건(${ks.slice(0, 3).join(' · ')})에 '${term}'가 글자 그대로 있다`;
    } else {
      label = '편 해제'; weight = CROSS_EP_META;
      basis = `편 해제·이야기에 '${term}'가 적혀 있다`;
    }
    if (!out[ch]) out[ch] = [];
    out[ch].push({ source: label, basis, weight, term });
  }
  if (Object.keys(out).length === 1 && new Set(out[ch].map((ev) => ev.source)).size >= 2) {
    out[ch].push({ source: '교차 일치', basis: '서로 다른 출처가 같은 글자를 가리킨다', weight: CROSS_AGREE, term: '' });
  }
  return out;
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

// ── ⑦ 문서 내부 대조 (v1.4.0) — 같은 문서의 다른 필드·국역·연도가 빈칸을 푼다 ──────
// lacuna_infer.py 와 같은 표·같은 규칙·같은 점수. 고문서 한자는 BMP라 코드 단위가 같다.
export const ERAS = [
  ['洪武', 1368], ['萬曆', 1573], ['天啓', 1621], ['崇禎', 1628], ['順治', 1644],
  ['康熙', 1662], ['雍正', 1723], ['乾隆', 1736], ['嘉慶', 1796], ['道光', 1821],
  ['咸豐', 1851], ['同治', 1862], ['光緖', 1875], ['宣統', 1909],
  ['開國', 1392], ['建陽', 1896], ['光武', 1897], ['隆熙', 1907],
];
const ERA_NAMES = ERAS.map(([n]) => n);
const ERAS_ALT = [...ERA_NAMES].sort((a, b) => b.length - a.length || (a < b ? -1 : a > b ? 1 : 0)).join('|');
const HAN_DIGITS = '〇一二三四五六七八九';
const HAN_RUN = '〇元一二十三四五六七八九廿卅百';
const INTERNAL_READ = 0.42;
const INTERNAL_FIELD = 0.44;
const INTERNAL_TRANS = 0.38;
const INTERNAL_META = 0.34;
const INTERNAL_AGREE = 0.22;
const INTERNAL_ANNOT = 0.44;   // ⑦-d 괄호 판독 보조 `(三)` — 전사자가 스스로 적어 둔 읽기

// 1~999 → 한자 숫자(고문서 표기: 10=十, 21=二十一, 504=五百四).
export function hanNum(n) {
  if (n == null || n <= 0) return '';
  if (n < 10) return HAN_DIGITS[n];
  if (n < 20) return '十' + (n % 10 ? HAN_DIGITS[n % 10] : '');
  if (n < 100) {
    const t = Math.floor(n / 10);
    const o = n % 10;
    return HAN_DIGITS[t] + '十' + (o ? HAN_DIGITS[o] : '');
  }
  const h = Math.floor(n / 100);
  const rem = n % 100;
  let s = (h > 1 ? HAN_DIGITS[h] : '') + '百';
  if (rem) s += rem < 10 ? HAN_DIGITS[rem] : hanNum(rem);
  return s;
}

// 한자 숫자 문자열 → 값. 알아보지 못하면 null(추측하지 않는다).
export function hanValue(s) {
  let total = 0;
  let cur = 0;
  let ok = false;
  for (const ch of String(s || '')) {
    if (HAN_DIGITS.includes(ch) && ch !== '〇') {
      cur = HAN_DIGITS.indexOf(ch);
      ok = true;
    } else if (ch === '十') {
      total += (cur || 1) * 10;
      cur = 0;
      ok = true;
    } else if (ch === '百') {
      total += (cur || 1) * 100;
      cur = 0;
      ok = true;
    } else if (ch === '廿') {
      total += 20;
      cur = 0;
      ok = true;
    } else if (ch === '卅') {
      total += 30;
      cur = 0;
      ok = true;
    } else if (ch === '元') {
      cur = 1;
      ok = true;
    } else {
      return null;
    }
  }
  return ok ? total + cur : null;
}

const YEAR_TOK = new RegExp('(?:(崇禎紀元後|' + ERAS_ALT + ')\\s*)?([' + HAN_RUN + '□▢]{1,4})年', 'g');
const MONTH_TOK = new RegExp('(閏?)([正' + HAN_RUN + '□▢]{1,3})月', 'g');
const DAY_TOK = new RegExp('(초?)([' + HAN_RUN + '□▢]{1,4})(日|行)', 'g');
const TR_DATE = /(\d{1,4})\s*년\s*(?:\(\s*(\d{3,4})\s*\))?\s*(?:(\d{1,2})\s*월\s*)?(?:(\d{1,2})\s*일)?/g;
const TR_MD = /(?<![\d년])(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?/g;

function tokValue(body) {
  if (!body || hasBox(body)) return null;
  if (body === '正') return 1;
  return hanValue(body);
}

// 한 줄에서 날짜 토큰(연·월·일)을 뽑는다 — 위치·연호·값·빈칸 수·남은 글자.
export function dateTokens(line) {
  const out = [];
  const scan = (re, kind) => {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(line)) !== null) {
      const body = kind === 'year' ? m[2] : m[2];
      const start = kind === 'year' ? m.index + m[0].length - 1 - body.length : m.index + m[0].length - 1 - body.length;
      out.push({
        kind,
        start,
        end: start + body.length,
        era: kind === 'year' ? (m[1] || '') : '',
        body,
        value: tokValue(body),
        boxes: [...body].filter((c) => BOXES.includes(c)).length,
      });
      if (m[0].length === 0) re.lastIndex += 1;
    }
  };
  scan(YEAR_TOK, 'year');
  scan(MONTH_TOK, 'month');
  scan(DAY_TOK, 'day');
  out.sort((a, b) => a.start - b.start);
  return out;
}

// 값 → 채울 글자. 날짜틀에 남은 글자가 있으면 그 앞뒤만 채운다(三□十八 · 二十□).
export function fillForValue(v, boxesN, body = '') {
  const full = v ? hanNum(v) : '';
  if (!full) return '';
  const known = [...String(body || '')].filter((c) => !BOXES.includes(c)).join('');
  if (full.length === boxesN) return full;
  if (known && full.length > boxesN) {
    if (full.startsWith(known) && full.length - known.length === boxesN) return full.slice(known.length);
    if (full.endsWith(known) && full.length - known.length === boxesN) return full.slice(0, full.length - known.length);
  }
  return '';
}

// 빈칸이 속한 날짜틀 — 같은 줄의 연·월·일 토큰을 이어 붙인다.
export function frameAround(tokens, off) {
  let idx = -1;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.start <= off && off < Math.max(t.end, t.start + 1)) {
      idx = i;
      break;
    }
  }
  if (idx < 0) return null;
  const owner = tokens[idx];
  const frame = { year: null, month: null, day: null, comp: owner.kind };
  frame[owner.kind] = owner;
  const take = (kind, order) => {
    let best = null;
    const seq = order > 0 ? tokens.slice(idx + 1) : tokens.slice(0, idx).reverse();
    for (const t of seq) {
      if (t.kind === kind) {
        const gap = order > 0 ? t.start - owner.end : owner.start - t.end;
        if (gap >= -2 && gap <= 14) best = t;
        break;
      }
      if (order > 0 && t.start - owner.end > 14) break;
      if (order < 0 && owner.start - t.end > 14) break;
    }
    return best;
  };
  if (owner.kind === 'year') {
    frame.month = take('month', 1);
    if (frame.month) {
      const base = frame.month;
      for (const t of tokens) {
        if (t.kind === 'day' && t.start - base.end >= 0 && t.start - base.end <= 10) {
          frame.day = t;
          break;
        }
      }
    }
  } else if (owner.kind === 'month') {
    frame.year = take('year', -1);
    for (const t of tokens) {
      if (t.kind === 'day' && t.start - owner.end >= 0 && t.start - owner.end <= 10) {
        frame.day = t;
        break;
      }
    }
  } else {
    frame.month = take('month', -1);
    if (frame.month) {
      for (let i = idx - 1; i >= 0; i--) {
        const t = tokens[i];
        if (t.kind === 'year' && frame.month.start - t.end >= 0 && frame.month.start - t.end <= 14) {
          frame.year = t;
          break;
        }
      }
    }
  }
  return frame;
}

export function eraStart(era) {
  for (const [name, start] of ERAS) if (era && era.startsWith(name)) return start;
  return null;
}

// 문서 한 필드에서 날짜틀을 모두 뽑는다 — 같은 문서의 판독문·국역 대조용.
export function docDateFrames(text) {
  const frames = [];
  for (const line of String(text || '').split('\n')) {
    const toks = dateTokens(line);
    for (const t of toks) {
      if (t.kind !== 'year') continue;
      const f = frameAround(toks, t.start);
      if (f) frames.push(f);
    }
    if (!toks.some((t) => t.kind === 'year')) {
      for (const t of toks) {
        if (t.kind !== 'month') continue;
        const f = frameAround(toks, t.start);
        if (f) frames.push(f);
      }
    }
  }
  return frames;
}

// 국역에서 날짜를 뽑는다 — (연수, 서기, 월, 일).
export function translationDates(tr) {
  const out = [];
  TR_DATE.lastIndex = 0;
  let m;
  while ((m = TR_DATE.exec(tr || '')) !== null) {
    if (!m.slice(1).some((x) => x)) continue;
    out.push({ y: m[1] ? Number(m[1]) : null, gy: m[2] ? Number(m[2]) : null,
      m: m[3] ? Number(m[3]) : null, d: m[4] ? Number(m[4]) : null });
    if (m[0].length === 0) TR_DATE.lastIndex += 1;
  }
  TR_MD.lastIndex = 0;
  while ((m = TR_MD.exec(tr || '')) !== null) {
    out.push({ y: null, gy: null, m: Number(m[1]), d: m[2] ? Number(m[2]) : null });
    if (m[0].length === 0) TR_MD.lastIndex += 1;
  }
  return out;
}

// ⑦ 같은 문서 안 대조 — 다른 필드(원문↔판독)·국역 날짜·연호+문서 연도.
// 돌려주는 값: {채울 글자: [{source, basis, weight}]}. 근거가 서로 어긋나면 아무것도 내지 않는다.
export function internalEvidence(doc, field, left, right, run, rawLine, off, boxes = BOXES) {
  const found = new Map();
  const add = (ch, source, basis, weight) => {
    if (!ch || !validFill(ch)) return;
    if (!found.has(ch)) found.set(ch, []);
    found.get(ch).push({ source, basis, weight });
  };

  // ⑦-d 전사자가 빈칸 바로 뒤에 적어 둔 괄호 읽기 — 그 자체가 그의 판독이다.
  const mAnn = /^\(([\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff])\)/.exec(cleanCtx(right || ''));
  if (mAnn) {
    add(mAnn[1], '판독 보조', `전사자가 빈칸 바로 뒤에 '(${mAnn[1]})'으로 읽기를 적어 두었다`, INTERNAL_ANNOT);
  }

  const other = doc[field === 'original' ? 'read' : 'original'] || '';
  if (other) {
    const ot = cleanCtx(other);
    const lf = cleanCtx(left).slice(-8);
    const rf = cleanCtx(right).slice(0, 8);
    let hit = null;
    for (let L = Math.min(lf.length, 8); L >= 3 && !hit; L--) {
      const seg = lf.slice(-L);
      let idx = ot.indexOf(seg);
      while (idx >= 0) {
        const s = idx + seg.length;
        const fill = ot.slice(s, s + run);
        if (fill.length >= run && !hasBox(fill) && validFill(fill)
          && (!rf || ot.slice(s + run).startsWith(rf.slice(0, Math.min(rf.length, 3))))) {
          hit = [fill, L, ot.slice(Math.max(0, s - 8), s + run + 8)];
          break;
        }
        idx = ot.indexOf(seg, idx + 1);
      }
    }
    if (!hit && rf.length >= 3) {
      for (let L = Math.min(rf.length, 8); L >= 3 && !hit; L--) {
        const seg = rf.slice(0, L);
        let idx = ot.indexOf(seg);
        while (idx >= 0) {
          const s = idx - run;
          if (s >= 0) {
            const fill = ot.slice(s, idx);
            if (fill.length >= run && !hasBox(fill) && validFill(fill)
              && (!lf || ot.slice(0, s).endsWith(lf.slice(-Math.min(lf.length, 4))))) {
              hit = [fill, L, ot.slice(Math.max(0, s - 8), s + run + 8)];
              break;
            }
          }
          idx = ot.indexOf(seg, idx + 1);
        }
      }
    }
    if (hit) {
      const src = field === 'original' ? 'read' : 'original';
      add(hit[0], src, `${src} 필드 같은 자리에 '${hit[0]}' — 「…${hit[2]}…」`, INTERNAL_FIELD);
    }
  }

  const toks = dateTokens(rawLine);
  const frame = frameAround(toks, off);
  if (!frame) return found;
  const comp = frame.comp;
  const my = frame[comp] || {};
  const boxesN = my.boxes || run;
  const era = (frame.year || {}).era || '';
  const fy = (frame.year || {}).value;
  const fm = (frame.month || {}).value;
  const fd = (frame.day || {}).value;
  const docYear = typeof doc.year === 'number' ? doc.year : null;
  let eraYear = null;
  if (era && docYear) {
    const start = eraStart(era);
    eraYear = start ? docYear - start + 1 : null;
  }
  const values = []; // [값, 출처, 근거, 가중]
  const body = my.body || '';
  const usable = (v) => !!fillForValue(v, boxesN, body);

  for (const f of docDateFrames(other)) {
    const qy = (f.year || {}).value;
    const qm = (f.month || {}).value;
    const qd = (f.day || {}).value;
    const qera = (f.year || {}).era || '';
    if (era && qera && era !== qera) continue;
    if (fy != null && qy != null && fy !== qy) continue;
    if (fm != null && qm != null && fm !== qm) continue;
    if (fd != null && qd != null && fd !== qd) continue;
    let hits = 0;
    if (fy != null && qy != null) hits += 1;
    if (fm != null && qm != null) hits += 1;
    if (fd != null && qd != null) hits += 1;
    const v = { year: qy, month: qm, day: qd }[comp];
    if (v == null || hits < 1 || !usable(v)) continue;
    const src = field === 'original' ? 'read' : 'original';
    const h = fillForValue(v, boxesN, body);
    values.push([h, `${src} 날짜`, `${src} 필드의 같은 날짜틀 — ${comp}=${v}「${h}」`, INTERNAL_READ]);
  }

  const trDates = translationDates(doc.translation || '');
  for (const e of trDates) {
    const cand = comp === 'year' ? e.y : comp === 'month' ? e.m : e.d;
    if (cand == null) continue;
    if (fy != null && e.y != null && fy !== e.y) continue;
    if (fm != null && e.m != null && fm !== e.m) continue;
    if (fd != null && e.d != null && fd !== e.d) continue;
    let hits = 0;
    if (fy != null && e.y != null) hits += 1;
    if (fm != null && e.m != null) hits += 1;
    if (fd != null && e.d != null) hits += 1;
    if (fy == null && eraYear != null && e.y === eraYear) hits += 1;
    if (e.gy && docYear && e.gy === docYear) hits += 1;
    if (hits < 1) continue;
    if (comp === 'day') {
      const m = new RegExp('([' + HAN_RUN + ']+)$').exec(left);
      const pre = m ? hanValue(m[1]) : null;
      if (pre != null && cand - pre > 0 && cand - pre < 10 && boxesN === 1) {
        values.push([hanNum(cand - pre), '국역 날짜', `국역 '${cand}일' − 앞자리 ${pre} = ${cand - pre}`, INTERNAL_TRANS]);
        continue;
      }
    }
    if (usable(cand)) {
      const label = { year: '년', month: '월', day: '일' }[comp];
      values.push([fillForValue(cand, boxesN, body), '국역 날짜', `국역이 같은 날짜를 '${cand}${label}'로 적었다`, INTERNAL_TRANS]);
    }
  }

  if (comp === 'year' && era && docYear && fy == null) {
    const start = eraStart(era);
    if (start) {
      let v = docYear - start + 1;
      const clash = trDates.some((e) => (fm == null || e.m == null || fm === e.m)
        && (fd == null || e.d == null || fd === e.d)
        && (e.y != null && e.y !== v)
        && (e.m != null || e.d != null));
      if (clash) v = null;
      if (v && v >= 1 && v <= 400 && usable(v)) {
        const h = fillForValue(v, boxesN, body);
        const gyOk = trDates.some((e) => e.gy === docYear);
        const agree = trDates.some((e) => e.y === v);
        values.push([h, '연호·연도',
          `연호 ${era} 원년 ${start} · 문서 연도 ${docYear} → ${v}년`
          + (gyOk ? ' · 국역의 서기 표기와 일치' : '') + (agree ? ' · 국역의 연수와 일치' : ''),
          INTERNAL_META + (gyOk || agree ? 0.06 : 0)]);
      }
    }
  }

  const out = new Map();
  const seen = new Set();
  for (const [ch, source, basis, weight] of values) {
    if (!ch || !validFill(ch)) continue;
    const key = `${ch}\u0000${source}\u0000${basis}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!out.has(ch)) out.set(ch, []);
    out.get(ch).push({ source, basis, weight });
  }
  for (const [ch, evs] of out) {
    const srcs = new Set(evs.map((e) => e.source));
    if (srcs.size >= 2) {
      evs.push({ source: '대조 일치', basis: `서로 다른 근거 ${srcs.size}가지가 모두 '${ch}'`, weight: INTERNAL_AGREE });
    }
  }
  if (out.size > 1) {
    for (const ch of [...out.keys()]) {
      if (new Set(out.get(ch).filter((e) => e.source !== '대조 일치').map((e) => e.source)).size < 2) out.delete(ch);
    }
  }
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
  const refs = { viewer: doc.viewer || '', canvas: '', canvasIndex: doc.o, image: '' };
  if (iiif) {
    // 정적 Pages에 실제로 있는 파일 = 캔버스의 원문 이미지(01.jpg…). canvas/N 식별자는 파일이 없다(404).
    refs.canvas = `${iiif}${String(doc.o).padStart(2, '0')}.jpg`;
    if (img) refs.image = iiif + img.replace(/^\.?\//, '').replace(/^\/?images?\//, '');
  }
  return refs;
}

function snippetOf(text, pos, run) {
  const ls = pos.line_start || 0;
  let le = text.indexOf('\n', pos.end);
  if (le === -1) le = text.length;
  const before = [...text.slice(ls, pos.offset)];
  const after = [...text.slice(pos.end, le)];
  const pre = before.slice(-18).join('');
  const post = after.slice(0, 18).join('');
  // 문맥 줄은 그대로 보여 주되, 지시문·역할 표기로 읽힐 수 있는 문자는 화이트리스트로 걸러 낸다.
  return dataOnlyChars((before.length > 18 ? '…' : '') + pre + '⟦' + '□'.repeat(run) + '⟧' + post + (after.length > 18 ? '…' : ''));
}

// 임의 텍스트(text=) 한 건 → 코퍼스 문서와 같은 모양(키는 TEXT#1).
export function queryTextDoc(text, docType = '') {
  return { ep: 'TEXT', o: 1, title: '직접 입력한 한문', type: docType || '', year: null,
    read: '', original: text, viewer: '', img: '' };
}

// text 인자의 문제를 한국어 안내 한 줄로 돌려준다(문제가 없으면 빈 문자열).
// — lacuna_infer.py 의 text_arg_problem 과 같은 문구를 쓴다(파이썬·JS 단일 출처).
export function textArgProblem(text) {
  const s = String(text == null ? '' : text);
  if (!s.trim()) {
    return 'text가 비었습니다 — □(빈칸)를 넣은 한문 한두 줄이 필요합니다.'
      + ' 예: text="陰曆八月二十□行 景孝殿忌辰祭"';
  }
  if ([...s].length > MAX_QUERY_TEXT) {
    return `text는 ${MAX_QUERY_TEXT.toLocaleString('en-US')}자까지입니다 — 받은 값 ${[...s].length.toLocaleString('en-US')}자. `
      + '문서 한두 줄로 줄이거나, 코퍼스에 있는 문서는 curation_lacuna(id="EP.01#1")처럼 id로 지정합니다.';
  }
  if (!hasBox(s)) {
    return 'text에 □(빈칸)가 없습니다 — 추정할 자리가 없어 결과를 낼 수 없습니다. '
      + '지워졌거나 읽지 못한 자리는 □로 표기합니다. 예: "陰曆八月二十□行"';
  }
  return '';
}

// 임의 텍스트만으로 추론한다 — 문서 하나를 볼 때와 같은 엔진·같은 점수·같은 구조.
export function analyzeQuery({ text, docType = '', corpus, cites, clue, pools }) {
  const doc = queryTextDoc(text, docType);
  return analyzeDocument({ doc, key: 'TEXT#1', field: 'original', corpus, cites, iiif: '', clue, pools });
}

// ── 한 빈칸의 후보 묶음 ─────────────────────────────────────────────────
function buildItem({ doc, key, field, text, pos, run, corpus, cites, iiif, rawCorpus, clue, pools }) {
  const left = pos.left;
  const right = pos.right;
  const useClue = !!(clue && clue.ok);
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
      e = { rules: [], corpus: {}, cites: {}, parallel: [], wildcard: {}, loose: {}, internal: [], cross: [] };
      cands.set(c, e);
    }
    return e;
  };

  // ⑦ 같은 문서 안 대조 (v1.4.0) — 판독문·국역·연호+문서 연도
  const lineEnd = text.indexOf('\n', pos.offset) === -1 ? text.length : text.indexOf('\n', pos.offset);
  const rawLine = text.slice(pos.line_start || 0, lineEnd);
  for (const [c, evs] of internalEvidence(doc, field, left, right, run, rawLine, pos.offset - (pos.line_start || 0), BOXES)) {
    slot(c).internal = evs;
  }

  // ⑧ 같은 문서·같은 편 교차 (v1.5.0) — 날짜틀 안은 ②·⑦ 이 다룬다
  if (pools && !frameAround(dateTokens(rawLine), pos.offset - (pos.line_start || 0))) {
    for (const [c, evs] of Object.entries(crossEvidence(key, doc.ep, text, pos.offset, run, pools, BOXES))) {
      slot(c).cross = evs;
    }
  }

  // ① ② 패턴 규칙 (유형 정합 — types 가 적힌 규칙은 그 문서 유형에서만)
  const docType = String(doc.type || '');
  const koText = KO_FIELDS.map((f) => String(doc[f] || '')).join(' ');
  for (const rule of RULES) {
    const list = ruleCandidates(rule, left, right, run, docType, koText);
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

  // ④-b 앞뒤 일치가 없을 때만 — 느슨한 일치(표시 포함 문맥까지 넓힌 보조 근거)
  if (!cands.size) {
    let loose = corpus.completeLoose(left, right, gap);
    if (!Object.keys(loose).length && rawCorpus) {
      // 같은 손상 구절이 여러 벌 있는 문서(초안·등본)에서만 걸리는 마지막 보조
      loose = rawCorpus.completeLoose(left, right, gap, false);
    }
    const rankedLoose = Object.entries(loose).sort((a, b) => (Object.keys(b[1]).length - Object.keys(a[1]).length)
      || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).slice(0, 6);
    for (const [c, hits] of rankedLoose) slot(c).loose = hits;
  }

  // ④-c 한쪽 문맥만 맞는 보조 후보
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
  // 만장일치 — 같은 문맥 틀에서 나온 후보 가운데 이 글자를 지지한 문서 비율
  const frameDocs = new Set();
  for (const e of cands.values()) for (const k of Object.keys(e.corpus)) frameDocs.add(k);
  const scored = [];
  for (const [c, e] of cands) {
    let s = 0;
    const cstat = useClue ? clueStatus(c, clue) : null;
    if (e.rules.length) {
      const best = e.rules.reduce((a, b) => ((STRENGTH[a.rule.strength || 'low'] || 0.26) >= (STRENGTH[b.rule.strength || 'low'] || 0.26) ? a : b));
      s += (STRENGTH[best.rule.strength || 'low'] || 0.26) / (1 + 0.12 * best.rank);
    }
    const n = Object.keys(e.corpus).length;
    if (n) {
      const ctx = Math.max(0, ...Object.values(e.corpus).map((v) => v.ctx || 0));
      // 일치한 문맥이 길수록 강한 근거 — 8자 이상 0.14, 6자 0.11, 4자 0.07
      const per = ctx >= 8 ? 0.14 : ctx >= 6 ? 0.11 : ctx >= 4 ? 0.07 : 0.04;
      s += Math.min(0.32, per * n) + (n >= 2 ? 0.06 : 0);
      if (n >= 2 && frameDocs.size && n / frameDocs.size >= 0.8) s += 0.05; // 같은 틀의 후보가 모두 이 글자를 가리킨다
      if (corpusCands.length === 1 && n >= 2) s += 0.06;
    }
    const nl = Object.keys(e.loose || {}).length;
    if (nl) s += Math.min(0.16, 0.05 * nl); // 느슨한 일치 — 우연일 수 있어 낮게 묶는다
    if (Object.keys(e.cites).length) s += 0.25;
    if (e.internal && e.internal.length) {
      const bySrc = new Map();
      for (const ev of e.internal) {
        if (ev.source === '대조 일치') continue;
        bySrc.set(ev.source, Math.max(bySrc.get(ev.source) || 0, ev.weight || 0));
      }
      let sum = 0;
      for (const w of bySrc.values()) sum += w;
      s += sum;
      if (bySrc.size >= 2) s += INTERNAL_AGREE;
    }
    if (e.cross && e.cross.length) {
      const weights = e.cross.filter((ev) => ev.source !== '교차 일치').map((ev) => ev.weight || 0);
      if (weights.length) s += Math.max(...weights);
      if (e.cross.some((ev) => ev.source === '교차 일치')) s += CROSS_AGREE;
    }
    if (e.parallel.length) s += 0.12;
    if (Object.keys(e.wildcard).length) s += Math.min(0.2, 0.09 * Object.keys(e.wildcard).length);
    if (useClue && cstat === true) s += CLUE_WEIGHT; // ⑥ 잔획·부수 단서가 맞는 글자를 우선 가중
    s = Math.round(Math.min(s, 0.95) * 1000) / 1000;
    scored.push({
      text: c,
      score: s,
      confidence: confidenceOf(s),
      rules: e.rules.map(({ rule }) => ({ id: rule.id, slot: rule.slot || '', strength: rule.strength || '', basis: rule.basis || '', evidence_type: rule.evidence_type || 'structural' })),
      corpus: Object.entries(e.corpus).map(([k, v]) => ({ doc: k, field: v.field, snippet: v.snippet })),
      wildcard: Object.entries(e.wildcard).map(([k, v]) => ({ doc: k, field: v.field, snippet: v.snippet })),
      loose: Object.entries(e.loose || {}).map(([k, v]) => ({ doc: k, field: v.field, snippet: v.snippet })),
      citations: Object.values(e.cites).map((v) => ({ source: v.source, snippet: v.snippet })),
      parallel: e.parallel,
      internal: (e.internal || []).map((v) => ({ source: v.source, basis: v.basis })),
      cross: (e.cross || []).map((v) => ({ source: v.source, term: v.term || '', basis: v.basis })),
      clue_match: cstat === true ? true : (cstat === false ? false : null),
    });
  }

  // ⑥-b 단서만 맞는 보조 후보 — 단서에 맞는 후보가 하나도 없고, 코퍼스 한쪽 문맥에 그 글자가 있을 때
  if (useClue && !scored.some((x) => x.clue_match)) {
    for (const [c, hits] of clueHints(corpus, left, right, clue)) {
      if (scored.some((x) => x.text === c)) continue;
      const s = Math.round(Math.min(CLUE_ONLY_BASE + CLUE_ONLY_PER_DOC * Object.keys(hits).length, 0.22) * 1000) / 1000;
      scored.push({
        text: c, score: s, confidence: confidenceOf(s), rules: [], corpus: [],
        wildcard: Object.entries(hits).map(([k, v]) => ({ doc: k, field: v.field, snippet: v.snippet })),
        loose: [], citations: [], parallel: [], clue_match: true, clue_only: true,
      });
    }
  }

  if (useClue) {
    // 단서에 맞는 글자를 먼저 — 다른 근거가 강해도 보이는 필획과 어긋나는 후보를 앞세우지 않는다.
    scored.sort((a, b) => (a.clue_match === b.clue_match ? 0 : a.clue_match ? -1 : 1)
      || b.score - a.score || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0));
  } else {
    scored.sort((a, b) => b.score - a.score || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0));
  }

  const warnings = [LACUNA_WARNING];
  if (run > 1) {
    if (scored.length && scored[0].text.length < run) {
      warnings.push(`빈칸 ${run}자 중 ${scored[0].text.length}자만 채우는 후보다 — 나머지 자리는 공백·훼손일 수 있다.`);
    } else {
      warnings.push(`연속 빈칸 ${run}자 — 후보를 붙여 읽기 전에 이미지로 자리 수를 확인한다.`);
    }
  }
  if (!scored.length) warnings.push('자동 후보 없음 — 이 빈칸은 사람이 원문 이미지를 보고 판독해야 한다.');
  const reason = scored.length ? null : unresolvedReason(doc, field, text, pos, run, BOXES);
  const near = text.slice(Math.max(0, pos.offset - 3), pos.offset + run + 3);
  if (pos.line_text.includes('(?)') || near.includes('(?)')) {
    warnings.push('원 판독에 (?) 표시가 붙은 자리다 — 판독자도 확신하지 못한 글자다.');
  }
  let clueMismatch = false;
  if (useClue) {
    if (!scored.some((x) => x.clue_match)) {
      clueMismatch = true;
      warnings.push(`부분 단서 '${clue.label || clue.asked}'에 맞는 후보가 없습니다 — `
        + '후보를 단서에 끼워 맞추지 않았습니다. 단서(부수·총획)를 다시 확인하거나, '
        + '원문 이미지에서 필획을 확인하기 전에는 후보 없음입니다.');
    } else if (scored[0].clue_only) {
      warnings.push(`⑥ 단서 '${clue.label}'만 맞는 보조 후보다 — 문맥 근거가 얕아 단서 자체는 원문 이미지로 확인할 사항입니다.`);
    }
  }

  return {
    ...base,
    doc_note_hint: noteHint(doc.note || '', left, right),
    candidates: scored.slice(0, 5),
    unresolved_reason: reason,
    warnings,
    clue: useClue ? { asked: clue.asked, label: clue.label, radical: clue.radical, strokes: clue.strokes } : null,
    clue_mismatch: clueMismatch,
  };
}

// 후보가 없는 자리에 **왜 비었는지**를 붙인다 (v1.6.0). 파이썬 판과 같은 규칙·같은 문구.
const REASON_LABEL = {
  hangul: '초서·한글 편지 — 한글 음절 자리라 한자 후보를 내지 않는다',
  name: '인명·지명 — 같은 사람·땅이 확인될 때만 채운다',
  form: '수량·서식 — 항목마다 값이 달라 다른 항목의 수를 가져오지 않는다',
  damage: '훼손 과다 — 같은 줄에 □·(?)가 몰려 앵커를 잡을 수 없다',
  anchor: '앵커 없음 — 빈칸 앞뒤에 남은 글자가 1자 이하다',
  sparse: '근거 부족 — 문맥은 있으나 어떤 근거도 임계에 못 미쳤다',
};
const SURNAMES = new Set([...'김리이박최정강조윤장임한오서신권황안송유홍전고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예경봉사부피'
  + '李金朴崔鄭姜趙尹張林韓吳徐申權黃安宋柳洪全高文梁孫裵白許南沈盧河郭成車朱禹具閔陳池嚴蔡元千方孔玄咸邊廉呂秋都蘇石宣薛馬吉延魏表明奇潘王琴玉陸印孟諸牟卓菊魚殷片龍芮慶奉史夫皮'
  + '黃甫南宮鮮于西門獨孤']);
const HAN_CH = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;

export function unresolvedReason(doc, field, text, pos, run, boxes = BOXES) {
  const off = pos.offset;
  const line = pos.line_text || '';
  const left = cleanCtx(pos.left || '');
  const right = cleanCtx(pos.right || '');
  const snip = text.slice(Math.max(0, off - 12), off) + '□'.repeat(run) + text.slice(off + run, off + run + 12);
  let hang = 0;
  let han = 0;
  for (const c of snip) {
    const o = c.codePointAt(0);
    if (o >= 0xac00 && o <= 0xd7a3) hang += 1;
    else if ((o >= 0x3400 && o <= 0x4dbf) || (o >= 0x4e00 && o <= 0x9fff) || (o >= 0xf900 && o <= 0xfaff)) han += 1;
  }
  if (hang >= 3 && hang >= han) {
    return { code: 'hangul', label: REASON_LABEL.hangul, basis: `앞뒤 12자에 한글 ${hang}자 · 한자 ${han}자 — 한글 편지·초서 자리` };
  }
  const adj = (s, side) => {
    const seq = side === 'left' ? [...s].reverse() : [...s];
    const out = [];
    for (const c of seq) {
      if (HAN_CH.test(c)) out.push(c);
      else break;
    }
    return side === 'left' ? out.reverse().join('') : out.join('');
  };
  const la = adj(left, 'left');
  const ra = adj(right, 'right');
  const around = `${la}${'□'.repeat(run)}${ra}`.slice(-10);
  if ((la && SURNAMES.has(la.slice(-1)) && la.length + run <= 4)
    || (ra && SURNAMES.has(ra[0]) && ra.length + run <= 3)) {
    return { code: 'name', label: REASON_LABEL.name, basis: `'${around}' — 성씨로 시작하는 이름 자리` };
  }
  if (/[氏奴婢員君公宅洞里面郡縣山江浦寺院村坊居]/.test(right.slice(0, 2) + left.slice(-2))) {
    return { code: 'name', label: REASON_LABEL.name, basis: `'${around}' — 사람·땅 이름이 붙는 자리` };
  }
  const lineStart = pos.line_start ?? 0;
  let lineEnd = text.indexOf('\n', off);
  if (lineEnd === -1) lineEnd = text.length;
  const rawLine = text.slice(lineStart, lineEnd);
  if (frameAround(dateTokens(rawLine), off - lineStart)
    || /^(束|負|結|斗|升|石|兩|錢|匹|凡事|間|尺|寸|口|里)/.test(right)) {
    return { code: 'form', label: REASON_LABEL.form, basis: `'${around}' — 날짜·수량 서식의 빈 자리` };
  }
  const boxesN = (line.match(/[□▢]/g) || []).length;
  if (boxesN >= 3 || (line.match(/\(\?\)/g) || []).length >= 3) {
    return { code: 'damage', label: REASON_LABEL.damage, basis: `한 줄에 □ ${boxesN}자 · (?) ${(line.match(/\(\?\)/g) || []).length}곳` };
  }
  if (la.length + ra.length <= 1) {
    return { code: 'anchor', label: REASON_LABEL.anchor, basis: `남은 한자 앞 ${la.length}자 · 뒤 ${ra.length}자` };
  }
  return { code: 'sparse', label: REASON_LABEL.sparse, basis: `앞 '${la.slice(-6)}' · 뒤 '${ra.slice(0, 6)}'` };
}

// 한쪽 문맥만 맞는 후보 가운데 ⑥ 단서(부수·총획)에 맞는 글자만 골라 낸다.
function clueHints(corpus, left, right, clue) {  const wild = corpus.wildcard(left, right, 2, 40);
  return Object.entries(wild)
    .filter(([c]) => clueStatus(c, clue) === true)
    .sort((a, b) => Object.keys(b[1]).length - Object.keys(a[1]).length || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, 6);
}

// 문서 하나의 빈칸 전부(고른 필드만) — maxScan 으로 앞에서 몇 자리만 볼 수 있다.
export function analyzeDocument({ doc, key, field, corpus, cites, iiif, rawCorpus, boxes = BOXES, maxScan = 0, clue, pools }) {
  const fields = field === 'all' ? SEARCH_FIELDS : [field];
  const items = [];
  for (const f of fields) {
    const text = doc[f] || '';
    if (!hasBox(text)) continue;
    for (const pos of lacunaPositions(text, boxes)) {
      items.push(buildItem({ doc, key, field: f, text, pos, run: pos.run, corpus, cites, iiif, rawCorpus, clue, pools }));
      if (maxScan && items.length >= maxScan) return items;
    }
  }
  return items;
}

// ── 사람이 읽는 보고 — 원문은 그대로, 후보는 근거와 함께 ──────────────────
const EV = {
  idiom: '① 관용구·서간 투식',
  citation: '③ 경전·고전 인용',
  structural: '② 날짜·간지·수량',
};
const STRUCTURAL_SLOT = /날짜|간지|수량/;
const OFFICE_SLOT = /관직|관제|관청|품계|서식/;

// 근거 번호 — 규칙의 evidence_type 보다 slot 이 더 정확한 경우가 있다(예: day-haeng 은 idiom 표시지만 날짜 정형).
const evLabel = (ev) => (ev.evidence_type === 'internal' ? '⑦ 문서 내부 대조'
  : ev.evidence_type === 'translation' ? '⑩ 국역·해제 대조'
    : STRUCTURAL_SLOT.test(ev.slot || '') ? EV.structural
    : OFFICE_SLOT.test(ev.slot || '') ? '② 관직·관제·정형'
      : ev.evidence_type === 'citation' ? EV.citation
        : ev.evidence_type === 'idiom' ? EV.idiom : '② 날짜·간지·관직·수량');

const shortDoc = (s, n = 60) => (String(s || '').length <= n ? String(s || '') : String(s || '').slice(0, n - 1) + '…');

function evidenceLines(c, clue = null) {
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
  for (const iv of (c.internal || []).slice(0, 3)) {
    rows.push(`    근거 ⑦ ${iv.source}: ${iv.basis}`);
  }
  for (const cv of (c.cross || []).slice(0, 3)) {
    rows.push(`    근거 ⑧ ${cv.source}: ${cv.basis}`);
  }
  if (c.clue_match) {
    rows.push(`    근거 ⑥ 잔획·부수 단서: ${clueEvidence(c.text, clue || {})}${c.clue_only ? ' (단서만 일치 — 문맥 근거 얕음)' : ''}`);
  }
  return rows;
}

export function renderDocumentReport({ doc, key, items, field, maxCandidates = 3, detailLimit = 15, noImage = false,
  subhead = '', footNotes = [], clue = null, clueNote = '' }) {
  const first = noImage ? null : items.find((it) => it.image && (it.image.image || it.image.canvas || it.image.viewer));
  const real = items.filter((it) => !it.legend).length;
  const legend = items.length - real;
  const head = [
    `[${key}] ${doc.title || '(제목 없음)'}`,
    subhead || (`${doc.type || '유형 미상'} · ${doc.year || '연도 미상'}${doc.ep ? ` · ${doc.ep}` : ''} · 빈칸 ${real}자리(field=${field})`
      + (legend ? ` · 해설·범례 문구 속 기호 ${legend}자리 별도` : '')),
    '□는 원문 그대로이고, 아래는 근거를 붙인 추정 후보입니다.',
  ];
  if (clue && clue.ok) {
    const anyMatch = items.some((it) => (it.candidates || []).some((c) => c.clue_match === true));
    head.push(anyMatch
      ? `⑥ 잔획·부수 단서: ${clue.label} — 단서에 맞는 글자를 후보 앞에 두었습니다(맞는 후보가 없으면 끼워 맞추지 않음).`
      : `⑥ 잔획·부수 단서: ${clue.label} — 단서에 맞는 후보가 없어 끼워 맞추지 않았습니다. 단서(부수·총획) 확인이 필요한 자리입니다.`);
  } else if (clueNote) head.push(`⑥ 잔획·부수 단서: ${clueNote}`);
  if (first && first.image.image) head.push(`⑤ 원문 이미지: ${first.image.image}${first.image.canvasIndex ? ` · 캔버스 ${first.image.canvasIndex}` : ''}`);
  if (first && first.image.viewer) head.push(`⑤ 자료관 뷰어: ${first.image.viewer}`);
  head.push('');
  const body = [];
  let slotNo = 0;
  items.forEach((it, i) => {
    const n = i + 1;
    const tag = field.includes('+') ? `[${it.field}] ` : '';
    if (it.legend) {
      body.push(`${n}) ${tag}${it.line}번째 줄 ${it.col}번째 글자 · 연속 ${it.run}자 — ${it.warnings[0]}`);
      return;
    }
    slotNo += 1;
    const detail = i < detailLimit;
    if (!detail) {
      const best = it.candidates[0];
      body.push(`${n}) ${tag}${it.line}번째 줄 ${it.col}번째 글자 · ${it.run}자: ${best ? `${best.text}(${best.confidence})` : `후보 없음 — ${(it.unresolved_reason || {}).code ? (it.unresolved_reason.label || '').split(' — ')[0] : ''}`}`
        + ` · ${charSpan(it)}`);
      return;
    }
    body.push(`${n}) ${tag}${it.line}번째 줄 ${it.col}번째 글자 · 연속 ${it.run}자`);
    body.push(`   위치: ${slotPos(it, slotNo, real)}`);
    body.push(`   문맥: ${it.snippet}`);
    if (it.doc_note_hint) body.push(`   해제 단서: ${shortDoc(it.doc_note_hint, 200)}`);
    const cands = it.candidates.slice(0, maxCandidates);
    if (!cands.length) {
      const why = it.unresolved_reason;
      body.push(`   후보: 없음 — ${why ? `${why.label.split(' — ')[0]} · ${why.basis}` : '근거를 찾지 못했습니다'} — 원문 이미지를 보고 사람이 판독해야 합니다.`);
    } else {
      cands.forEach((c, k) => {
        body.push(`   ${k === 0 ? '후보' : '대안'}: ${c.text} — 신뢰도 ${c.confidence} (${c.score})`);
        body.push(...evidenceLines(c, clue));
      });
      if (it.candidates.length > cands.length) {
        body.push(`   (후보 ${it.candidates.length}개 중 ${cands.length}개)`);
      }
    }
    if (it.clue_mismatch) {
      body.push(`   ⑥ 잔획·부수 단서 '${clue ? clue.label : ''}'와 맞는 후보가 없습니다 — 끼워 맞추지 않았습니다.`);
    }
    if (!noImage && (!first || !first.image.image)) {
      const img = it.image.image || it.image.canvas || it.image.viewer;
      body.push(`   ⑤ 원문 이미지: ${img || '(주소 없음)'}`);
    }
  });
  if (items.length > detailLimit) {
    body.push('', `※ ${detailLimit}자리까지만 상세히 보였습니다 — 나머지 ${items.length - detailLimit}자리는 위 요약 줄에 최우선 후보만 적었습니다.`);
  }
  return [...head, ...body, '', ...footNotes, LACUNA_WARNING, LACUNA_FOOTNOTE].join('\n');
}

// 임의 텍스트(text=) 보고 — 문서 하나를 볼 때와 같은 줄 모양(문맥·후보·신뢰도·근거)을 그대로 쓴다.
export function lacunaTextReport({ text, docType = '', items, maxCandidates = 3, corpusDocs = 0, clue = null }) {
  const doc = queryTextDoc(text, docType);
  const boxes = items.reduce((a, it) => a + it.run, 0);
  const subhead = `직접 입력한 한문 · 유형 ${docType ? dataOnlyChars(docType) : '지정 안 함'} · 입력 ${[...String(text)].length}자 · `
    + `빈칸 ${items.filter((it) => !it.legend).length}자리(${boxes}자)`
    + (corpusDocs ? ` · 코퍼스 교차 기준 「고문서 한 장」 ${corpusDocs}건` : ' · 코퍼스 없이 규칙 근거만')
    + (clue && clue.ok ? ` · ⑥ 단서 ${clue.label}` : '');
  // 임의 텍스트(text=) 모드에서는 호출자가 붙여 넣은 글자를 결과에 되비추지 않는다 —
  // 문맥 줄은 코퍼스 쪽 근거로 대신하고(근거 ④), 요청한 글자 자신은 표시하지 않는다.
  // (플랫폼 자동 검수 지적: 도구 결과에 호출자 텍스트가 섞이면 간접 프롬프트 주입으로 읽힌다)
  const noEcho = items.map((it) => ({
    ...it,
    snippet: '(요청한 텍스트 — 표시하지 않음)',
    candidates: (it.candidates || []).map((c) => ({ ...c, parallel: [] })),
  }));
  return renderDocumentReport({
    doc, key: '직접 입력', items: noEcho, field: 'original', maxCandidates, noImage: true, subhead, clue,
    footNotes: [
      '※ 직접 입력한 텍스트라 원문 이미지(⑤)는 없습니다 — 필획 대조는 같은 구절이 있는 코퍼스 문서의 IIIF 이미지로 가능합니다.',
      QUERY_DISCLAIMER,
    ],
  });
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

// 여러 문서 일괄(v1.5.0) — 문서마다 빈칸·최우선 후보를 한 줄로, 끝에 합계.
// 에이전트가 curation_search로 모은 ID 여러 건을 한 번에 처리하려고 둔 갈래다(왕복·토큰 절약).
function lacunaBatchText({ idList, docs, docRef, findDoc, field, fieldNote, other, corpus, cites,
  iiifOf, clue, maxCandidates, maxDocs = 12, pools, counts }) {
  const uniq = [];
  for (const x of idList) if (!uniq.includes(x)) uniq.push(x);
  const limit = Math.max(1, Math.min(20, Number(maxDocs) || 12));
  const want = uniq.slice(0, limit);
  const missing = [];
  const rows = [];
  const tally = { docs: 0, docsNoBox: 0, slots: 0, withCand: 0, none: 0, 높음: 0, 중간: 0, 낮음: 0, reason: {} };
  let firstKey = '';
  want.forEach((q, n) => {
    const i = findDoc(q);
    if (i == null || i < 0) {
      missing.push(q);
      return;
    }
    const d = docs[i];
    const key = docRef(d);
    const items = analyzeDocument({ doc: d, key, field, corpus, cites, iiif: iiifOf(d), clue, pools });
    const real = items.filter((it) => !it.legend);    if (!real.length) {
      tally.docsNoBox += 1;
      rows.push(`${n + 1}. [${key}] ${d.year || '연도 미상'} · ${d.type || '유형 미상'} · ${oneLine(d.title, 46)}\n`
        + `   □ 없음${other ? ` — field="${other}"로도 확인 가능.` : ''}`);
      return;
    }
    tally.docs += 1;
    tally.slots += real.length;
    if (!firstKey) firstKey = key;
    const lines = [];
    for (const it of real.slice(0, 3)) {
      const best = it.candidates[0];
      if (best) {
        tally.withCand += 1;
        tally[best.confidence] += 1;
      } else {
        tally.none += 1;
        const rc = (it.unresolved_reason || {}).code || 'sparse';
        tally.reason[rc] = (tally.reason[rc] || 0) + 1;
      }
      const ev = best ? (best.cross && best.cross.length ? ` · 근거 ⑧ ${best.cross[0].source}`
        : best.internal && best.internal.length ? ` · 근거 ⑦ ${best.internal[0].source}`
          : best.rules.length ? ` · 근거 ${best.rules[0].id}`
            : best.corpus.length ? ` · 근거 ④ 코퍼스 ${best.corpus.length}건` : '') : '';
      lines.push(`   - ${it.line}번째 줄 ${it.col}번째 글자(${it.run}자) · ${charSpan(it)}: ${it.snippet}`
        + (best ? ` → ${best.text}(${best.confidence} ${best.score})${ev}` : ` → 후보 없음(${it.unresolved_reason ? it.unresolved_reason.label.split(' — ')[0] : '사람이 원문 이미지로 판독'})`));
    }
    if (real.length > 3) {
      for (const it of real.slice(3)) {
        if (it.candidates[0]) {
          tally.withCand += 1;
          tally[it.candidates[0].confidence] += 1;
        } else {
          tally.none += 1;
          const rc = (it.unresolved_reason || {}).code || 'sparse';
          tally.reason[rc] = (tally.reason[rc] || 0) + 1;
        }
      }
      lines.push(`   …빈칸 ${real.length - 3}자리 더 있음 — 상세: curation_lacuna(id="${key}")`);
    }
    rows.push(`${n + 1}. [${key}] ${d.year || '연도 미상'} · ${d.type || '유형 미상'} · ${oneLine(d.title, 46)} — 빈칸 ${real.length}자리`);
    rows.push(...lines);
  });
  if (!rows.length && !missing.length) return '문서 ID가 비었습니다 — ids="EP.02#2,EP.39#1"처럼 쉼표로 문서를 나열합니다.';
  const head = `빈칸 일괄 조회 — 요청 ${uniq.length}건${uniq.length > want.length ? ` 중 ${want.length}건` : ''} · field=${fieldNote}`;
  const sum = `합계: □ 있는 문서 ${tally.docs}건 · 빈칸 ${tally.slots}자리 — 후보 있음 ${tally.withCand}`
    + `(높음 ${tally.높음}·중간 ${tally.중간}·낮음 ${tally.낮음}) · 후보 없음 ${tally.none}`
    + (tally.docsNoBox ? ` · □ 없는 문서 ${tally.docsNoBox}건` : '')
    + (Object.keys(tally.reason).length ? `\n   후보 없음 이유: ${Object.entries(tally.reason).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${REASON_LABEL[k] ? REASON_LABEL[k].split(' — ')[0] : k} ${v}`).join(' · ')}` : '');
  const tail = [
    '', sum,
    missing.length ? `찾지 못한 자료ID ${missing.length}건 — 자료ID 전체 또는 "EP.02#2" 형식입니다.` : '',
    uniq.length > want.length ? `※ 한 번에 ${limit}건까지입니다 — 나머지 ${uniq.length - want.length}건은 다음 호출로 나뉩니다.` : '',
    `상세·근거·원문 이미지: curation_lacuna(id="${firstKey || 'EP.02#2'}")`,
    LACUNA_WARNING,
  ].filter(Boolean);
  return [head, '', ...rows, ...tail].join('\n');
}

export function lacunaToolText(ctx, { id = '', ep = '', field = 'original', maxCandidates = 3, text = '', docType = '', partialClue = '', ids = [], maxDocs = 12 }) {
  const { docs, docRef, findDoc, episodeByKey, docsOfEpisode, iiifOf, corpus, cites, counts, pools } = ctx;
  const clue = String(partialClue == null ? '' : partialClue).trim() ? parseClue(partialClue) : null;
  const clueNote = clue && !clue.ok ? clue.note : '';
  const fieldNote = field === 'all' ? 'original+read' : field;
  const other = field === 'original' ? 'read' : field === 'read' ? 'original' : '';
  const hasId = String(id || '').trim().length > 0;
  const hasEp = String(ep || '').trim().length > 0;
  const hasText = text != null && String(text).length > 0;
  const idList = (Array.isArray(ids) ? ids : String(ids == null ? '' : ids).split(/[,;\n\s]+/))
    .map((x) => String(x || '').trim()).filter(Boolean);
  const ignored = !hasId && !hasEp ? '' : (hasText && String(text).trim()
    ? '\n※ text도 함께 왔지만 id·ep를 먼저 봤습니다 — 임의 텍스트만 추론할 때는 id·ep 없이 text만 주는 경우에 해당합니다.' : '');

  // (0) 여러 문서 일괄 — 한 번에 초안·요약과 합계를 낸다(v1.5.0)
  if (idList.length && !hasId && !hasEp) {
    return lacunaBatchText({ idList, docs, docRef, findDoc, field, fieldNote, other, corpus, cites,
      iiifOf, clue, maxCandidates, maxDocs, pools, counts });
  }

  // (1-a) 임의 텍스트 — id·ep 없이 text 만 왔을 때(2,000자 이하·□ 필수)
  if (!hasId && !hasEp && hasText) {
    const problem = textArgProblem(text);
    if (problem) return problem;   // 빈 값·공백만·□ 없음·길이 초과를 한국어로 안내한다(크래시 없음)
    const items = analyzeQuery({ text, docType, corpus, cites, clue, pools });
    return lacunaTextReport({ text, docType, items, maxCandidates, corpusDocs: corpus.size, clue });
  }

  // (1) 문서 하나 — 빈칸마다 후보·근거·이미지
  if (String(id || '').trim()) {
    const i = findDoc(id);
    if (i == null || i < 0) {
      const m = String(id).match(/^\s*(?:EP\.?)?\s*(\d{1,4})\s*#/i);
      const hint = m && Number(m[1]) > counts.episodes ? `\n- ${m[1]}편은 없습니다 — 편 번호는 1~${counts.episodes} 사이입니다.` : '';
      return `요청한 문서를 찾지 못했습니다. 자료ID 전체 또는 "EP.02#2" 형식입니다.${hint}\n`;
    }
    const d = docs[i];
    const key = docRef(d);
    const items = analyzeDocument({ doc: d, key, field, corpus, cites, iiif: iiifOf(d), clue, pools });
    if (!items.length) {
      return `[${key}] ${d.title || ''}\n${fieldNote} 필드에는 □(빈칸)가 없습니다.${other ? ` field="${other}"로도 확인할 수 있습니다.` : ''}\n→ 원문·판독 전문: curation_item(id="${key}")`;
    }
    return renderDocumentReport({ doc: d, key, items, field: fieldNote, maxCandidates, clue, clueNote }) + (ignored ? `\n${ignored}` : '');
  }

  // (2) 편 하나 — □가 있는 문서와 최우선 후보만 요약
  if (String(ep || '').trim()) {
    const e = episodeByKey(ep);
    if (!e) return `요청한 편을 찾지 못했습니다.\n- 편 번호는 1~${counts.episodes} 사이입니다(예: "145", "EP.145").\n- 번호 전 기획 예시 ${counts.episodes_pre_series}편은 폴더 이름으로만 찾을 수 있습니다.`;
    const fields = field === 'all' ? SEARCH_FIELDS : [field];
    const rows = [];
    for (const d of docsOfEpisode(e)) {
      const key = docRef(d);
      const pos = fields.reduce((a, ff) => a + lacunaPositions(d[ff] || '', BOXES).filter((p) => !isLegend(d[ff] || '', p)).length, 0);
      if (!pos) continue;
      const first = analyzeDocument({ doc: d, key, field, corpus, cites, iiif: iiifOf(d), maxScan: 1, clue, pools })[0];
      const best = first && first.candidates[0];
      rows.push(`${rows.length + 1}. [${key}] ${d.year || '연도 미상'} · ${d.type || '유형 미상'} · ${oneLine(d.title, 50)} — 빈칸 ${pos}자리`
        + (best ? `\n   최우선 후보: ${best.text}(${best.confidence}) — ${first.snippet}` : '\n   자동 후보 없음 — 원문 이미지를 보고 사람이 판독해야 합니다.'));
    }
    if (!rows.length) {
      return `[${e.ep}] ${e.title}\n문서 ${e.docs}건 가운데 ${fieldNote} 필드에 □(빈칸)가 있는 문서가 없습니다.`
        + (other ? `\n→ field="${other}"(다른 필드)도 같은 문서에서 확인할 수 있습니다.` : '')
        + `\n→ 편 구성: curation_episode(episode="${e.ep}")`;
    }
    return `[${e.ep}] ${e.title}\n□(빈칸)가 있는 문서 ${rows.length}건 (field=${fieldNote})\n\n` + rows.join('\n')
      + `\n\n→ 문서 하나 자세히: curation_lacuna(id="${rows[0].match(/\[([^\]]+)\]/)[1]}") — 후보·근거·원문 이미지\n`
      + LACUNA_WARNING + (ignored ? `\n${ignored}` : '');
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
    + '- 여러 문서: curation_lacuna(ids="EP.02#2,EP.39#1,EP.184#1") → 문서마다 빈칸·최우선 후보와 합계(후보 있음/없음·신뢰도)를 한 번에\n'
    + `- 임의 텍스트: curation_lacuna(text="兼□□使爲差定事") → 코퍼스 ${counts.docs + counts.docs_pre_series}건을 기준으로 즉시 추론(최대 2,000자, □ 필수)\n`
    + '- 잔획·부수 단서: curation_lacuna(text="海□圖", partial_clue="氵") → 보이는 부수(氵·亻·訁·辶)·이름(삼수변)·총획(10획)에 맞는 후보를 앞에 놓는다\n'
    + '- field="read"로 판독문의 □를 보거나 field="all"로 둘 다 볼 수 있습니다.\n\n'
    + `예: EP.02#2의 陰曆八月二十□行 → 日(신뢰도 높음, ② …日行 정형). ${LACUNA_WARNING}`;
}
