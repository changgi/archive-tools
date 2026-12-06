/*!
 * brief-a4.js — 「고문서 한 장」 A4 1장 연구·체험 요약 브리핑 (.doc)
 * archive-tools presentation · A4 한 쪽 · UTF-8 BOM · Word/한글 호환 · 브라우저 로컬 생성(서버 전송 0B)
 *
 * 만드는 것
 *   build({lang, mode, scope, conditions, docs, extras})
 *     mode 'studio' — 지금 읽는 문서(+나란히 비교 문서). 원문·현대어·빈칸 근거까지 깊게.
 *     mode 'list'   — 즐겨찾기 문헌이나 지금 화면의 문서 5건까지. 표 + 대표 해설 + 빈칸 하이라이트.
 *     → { html, name, bytes, stats, mode, lang }
 *
 * DOM·네트워크를 쓰지 않는다. 화면이 이미 불러온 값만 받아 문자열을 돌려주므로
 * 브라우저(window.ATBrief)와 Node(require)에서 같은 코드를 시험할 수 있다.
 *
 * 조판: @page A4(210×297mm) · 여백 10/11/9mm · 본문 8.6pt · 표 7.8pt.
 *       Chromium A4 인쇄에서 정확히 1쪽에 들어가도록 블록 수와 글자 수를 고정한다.
 *       파일은 HTML(.doc) + UTF-8 BOM — 워드·한글에서 표·글자가 그대로 열린다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ATBrief = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = '1.0.0';
  var SITE = 'https://archive-tools-web.archives.ai.kr/presentation';
  var MCP = 'https://archive-tools.archives.ai.kr/api/mcp';
  var SERIES = '고문서 한 장';
  var AUTHOR = '송창기';
  var MAX_LIST = 5;

  // ── 값 도우미 ──────────────────────────────────────────────────────────
  function s(v) { return v == null ? '' : String(v); }
  function esc(v) {
    return s(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function clean(v) { return s(v).replace(/\s+/g, ' ').trim(); }
  function cut(v, n) {
    var t = clean(v);
    return t.length > n ? t.slice(0, n - 1) + '…' : t;
  }
  function nfmt(n) { return s(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { d = d || new Date(); return s(d.getFullYear()) + pad(d.getMonth() + 1) + pad(d.getDate()); }
  function stamp(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' KST';
  }
  function docNo(d, lang) {
    d = d || new Date();
    return 'AT-BRF-' + (lang === 'en' ? 'EN-' : '') + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
  }
  function slug(v) {
    var t = s(v).replace(/[^0-9A-Za-z가-힣.]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    return (t || 'brief').slice(0, 46);
  }
  function uniq(a) { var seen = {}, out = []; (a || []).forEach(function (x) { if (x && !seen[x]) { seen[x] = 1; out.push(x); } }); return out; }
  function epOf(id) { var m = s(id).match(/^(EP\.\d{1,3})/); return m ? m[1] : ''; }

  // ── 문안 (KO / EN) ─────────────────────────────────────────────────────
  var T = {
    ko: {
      kick: 'ARCHIVE-TOOLS · 「' + SERIES + '」 · A4 1장 브리핑',
      title: '고문서 연구·체험 요약 브리핑',
      sub: '선택한 문서 · 즐겨찾기 · 체험 조건을 한 장으로 — 인쇄 · 결재 · 공유용',
      lang: '한국어 (KO)',
      madeAt: '작성일시', madeBy: '만든 곳', madeVal: '이 브라우저 · 서버 전송 0B',
      canon: '정본', endpoint: 'MCP 엔드포인트',
      s1: '브리핑 범위와 체험 조건',
      scope: '브리핑 범위', cond: '체험 조건', target: '대상',
      s2: '핵심 수치',
      stDoc: '대상 문서', stEp: '수록 편', stSlot: '□ 빈칸 자리', stCand: '1순위 후보 제시',
      s3s: '문서 요약 — 지금 읽는 문서',
      s3l: '대상 문서 — 한눈에',
      year: '연대', type: '유형', holder: '소장처', episode: '수록 편',
      sum: '한 줄 요약', orig: '원문 발췌', tran: '현대어', colDoc: '문서 · 한 줄 요약',
      lacCap: '빈칸 자리 {s}곳 · 1순위 후보 {c}곳 · 신뢰도 0.7 이상 {h}곳 — 원문의 □는 지우지 않았습니다.',
      s4: '빈칸(□) 추정 — 근거 있는 가설',
      noLacList: '이 묶음에는 1순위 후보가 붙은 □ 자리가 없습니다 — 원문의 □는 지우지 않았고, 근거가 붙는 자리만 후보로 제시합니다.',
      s4n: '빈칸 표', ctx: '문맥', cand: '1순위 후보', conf: '신뢰도', why: '근거', doc: '문서',
      noLac: '이 문서에는 □ 자리가 없습니다 — 원문이 온전히 남아 있어 추정할 빈칸이 없고, 원문은 그대로 두었습니다.',
      sOut: '이 문서로 바로 만드는 것',
      outs: ['활동지 .doc — 원문 · 빈칸표 · 현대어 · 질문 2개',
        '50분 수업 지도안 .doc — 성취기준 · 과정안 · 발문',
        '통합 연구 패키지 .zip — 안내·CSV·BibTeX·RIS·요약서 5파일',
        '카드뉴스 PNG · 카톡 JPEG · QR · 해설 듣기'],
      s5: '체험 경로 — 1분 안에 다시 열기',
      pStudio: '1분 체험실', pExhibit: '도슨트 전시관', pGallery: '203편 3D 전시관', pHub: '발표 허브', pMcp: '에이전트 연결',
      s6: '인용·출처',
      citeHead: 'KCI 인용', source: '출처',
      sourceVal: '한국학중앙연구원 한국고문서자료관 소장 원문 · 판독·번역·해제 ' + AUTHOR + ', archive-tools, 2026 (사람 대조 전 초안)',
      fine: '이 파일은 브라우저 안에서만 만들어졌습니다 — 서버로 보낸 내용 0바이트. 원문의 □는 고치지 않았고, 빈칸 후보는 확정이 아니라 근거를 붙인 가설입니다. 인용·간행 전에 원문 이미지를 확인하고, 이미지 재사용은 소장처의 동의를 받아 주세요. 코드 MIT License · 해설 텍스트 CC BY 4.0.',
      more: '외 {n}건은 즐겨찾기 비교표와 연구 메모(.doc)에서 이어집니다.',
      lacSum: '이 브리핑의 빈칸 자리 {s}곳 가운데 {c}곳에 1순위 후보를 붙였고, 그중 신뢰도 0.7 이상이 {h}곳입니다. 원문의 □는 지우지 않았으며 후보는 확정이 아닌 가설입니다 — 문서마다 상위 자리는 위 3장에, 전체 자리는 체험실 ③단계에 있습니다.',
      condFav: '즐겨찾기', condView: '지금 화면', condCourse: '테마 코스', condMode: '보기 모드',
      vis: '혼인·노비·과세 같은 일상 키워드로 묶은 726건 가운데 지금 화면에 걸린 문서',
      total: '문서 {d}건 · 편 {e} · 소장처 {h}곳'
    },
    en: {
      kick: 'ARCHIVE-TOOLS · 「' + SERIES + '」 · one-page A4 brief',
      title: 'Research and hands-on summary brief',
      sub: 'Selected documents, favourites and session conditions on one sheet — for print, sign-off and sharing',
      lang: 'English (EN)',
      madeAt: 'Created', madeBy: 'Made in', madeVal: 'this browser · 0 B sent to any server',
      canon: 'Canonical', endpoint: 'MCP endpoint',
      s1: 'Scope and session conditions',
      scope: 'Scope', cond: 'Session', target: 'Targets',
      s2: 'Key figures',
      stDoc: 'documents', stEp: 'episodes', stSlot: 'blank (□) slots', stCand: 'top-candidate proposals',
      s3s: 'Document summary — what you are reading',
      s3l: 'Documents at a glance',
      year: 'Year', type: 'Type', holder: 'Collection', episode: 'Episode',
      sum: 'One-line summary', orig: 'Original (excerpt)', tran: 'Modern Korean', colDoc: 'Document · one-line summary',
      lacCap: '{s} blank slots · {c} with a top candidate · {h} scoring 0.7 or higher — □ marks in the original are untouched.',
      s4: 'Blank (□) inference — an evidenced hypothesis',
      noLacList: 'No □ slot in this set carries a top candidate — the original marks are untouched, and only slots with evidence are proposed.',
      s4n: 'Blank slot', ctx: 'Context', cand: 'Top candidate', conf: 'Confidence', why: 'Evidence', doc: 'Document',
      noLac: 'This document has no □ slots — the original survives intact, so there is nothing to infer, and the original is left untouched.',
      sOut: 'Made from this document in one click',
      outs: ['Worksheet .doc — original, blanks, modern Korean, 2 questions',
        '50-min lesson plan .doc — standards, steps, answers',
        'Research package .zip — 5 files: guide, CSV, BibTeX, RIS, summary',
        'Card news PNG · KakaoTalk JPEG · QR · speech'],
      s5: 'Ways back in — reopen it in a minute',
      pStudio: '1-minute studio', pExhibit: 'Docent gallery', pGallery: '3D gallery · 203 episodes', pHub: 'Presentation hub', pMcp: 'Connect an agent',
      s6: 'Citation and source',
      citeHead: 'KCI citation', source: 'Source',
      sourceVal: 'Original: Korean Archives of Classical Documents, Academy of Korean Studies · reading, translation and commentary by ' + AUTHOR + ', archive-tools, 2026 (pre-review draft)',
      fine: 'Assembled inside the browser — 0 bytes sent to any server. □ marks in the original are untouched; candidates are an evidenced hypothesis, not a fix. Check the original image before quoting, and clear image reuse with the holding collection. Code MIT License · commentary CC BY 4.0.',
      more: '{n} more continue in the favourites comparison table and the research memo (.doc).',
      lacSum: 'Of the {s} blank slots in this brief, {c} carry a top candidate and {h} of those score 0.7 or higher. □ marks in the original are untouched; every candidate is a hypothesis, not a fix. Step ③ of the studio lists them all.',
      condFav: 'favourites', condView: 'current view', condCourse: 'theme course', condMode: 'view mode',
      vis: 'documents currently on screen among the 726 grouped by everyday keyword',
      total: '{d} document{s1} · {e} episode{s2} · {h} collection{s3}'
    }
  };

  function fmt(t, o) {
    return s(t).replace(/\{(\w+)\}/g, function (m, k) { return o && o[k] != null ? o[k] : m; });
  }

  // ── 레코드 정규화 (스튜디오 라이브 응답 · 서지 색인 · 연구 묶음 셋 다 받는다) ──
  function normDoc(d) {
    d = d || {};
    var ep = d.ep || epOf(d.id);
    var year = d.y || d.year || 0;
    if (!year) {
      var m = s(d.t || d.title || '').match(/(\d{4})\s*년/);
      if (m) year = parseInt(m[1], 10);
    }
    var lc = (d.lc || d.lacuna || []).map(function (x) {
      var cands = x.c || x.cands || [];
      return {
        p: x.p || x.where || '',
        f: x.f || '',
        n: x.n || 1,
        w: x.w || x.ctx || '',
        u: x.u || (x.none ? { l: x.none } : null),
        c: cands.map(function (c) {
          return { t: c.t || c.ch || '', s: (c.s != null ? c.s : c.score), l: c.l || c.level || '', b: c.b || c.reasons || [] };
        })
      };
    });
    return {
      id: d.id || '', t: s(d.t || d.title || d.id || ''), year: year,
      ty: d.ty || d.type || '', h: d.h || d.holder || d.place || '', ep: ep,
      or: d.or || d.original || '', tr: d.tr || d.translation || '', nt: d.nt || d.note || '',
      sm: d.sm || d.summary || '', lc: lc
    };
  }

  function statOf(docs) {
    var eps = uniq(docs.map(function (d) { return d.ep || epOf(d.id) || d.id; }));
    var holders = uniq(docs.map(function (d) { return d.h; }));
    var slots = 0, withCand = 0, high = 0;
    docs.forEach(function (d) {
      d.lc.forEach(function (x) {
        slots += (x.n || 1);
        var c = (x.c || [])[0];
        if (c && c.t) {
          withCand++;
          if (c.s >= 0.7) high++;
        }
      });
    });
    return { docs: docs.length, eps: eps.length, holders: holders.length, slots: slots, cands: withCand, high: high };
  }

  // ── 조판 ───────────────────────────────────────────────────────────────
  function style() {
    return '<style>'
      + '@page{size:A4;margin:10mm 11mm 9mm 11mm;mso-page-orientation:portrait}'
      + 'html,body{margin:0;padding:0}'
      + 'body{font-family:"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","맑은 고딕",sans-serif;font-size:8.6pt;line-height:1.47;color:#1b1a17;background:#fff}'
      + 'h1{font-family:"Batang","Noto Serif KR","바탕",serif;font-size:16pt;line-height:1.2;margin:1pt 0 2pt;letter-spacing:-.2pt}'
      + 'p{margin:0}'
      + 'table{border-collapse:collapse;width:100%;table-layout:fixed}'
      + 'td,th{vertical-align:top}'
      + '.hd{width:100%;border-bottom:1.6pt solid #8a6a3a;margin-bottom:0}'
      + '.hd td{padding:0 0 3pt}'
      + '.kick{font-size:6.6pt;letter-spacing:.16em;color:#8a6a3a;text-transform:uppercase;line-height:1.3}'
      + '.kick .ko{letter-spacing:0;text-transform:none}'
      + '.sub{font-size:7.6pt;color:#5d564a;margin-top:1pt}'
      + '.hr{width:31%;text-align:right;padding-left:6pt}'
      + '.docno{font-family:"Consolas","Courier New",monospace;font-size:7.8pt;font-weight:700;letter-spacing:0;white-space:nowrap}'
      + '.lg{font-size:7pt;color:#6b6357;margin-top:1pt}'
      + '.meta{margin:3.5pt 0 0;font-size:7.4pt}'
      + '.meta th{width:13%;text-align:left;font-weight:700;color:#4a4234;background:#f4eede;padding:2pt 4pt;border:.5pt solid #ddd0b6}'
      + '.meta td{padding:2pt 4pt;border:.5pt solid #ddd0b6;background:#fbf8f1}'
      + '.meta td.w{width:37%}'
      + 'h2{font-size:9.4pt;margin:6.2pt 0 2.2pt;padding-bottom:1.2pt;border-bottom:.8pt solid #cbb894;color:#3a2f1e;letter-spacing:-.1pt}'
      + '.kv th{width:14%;text-align:left;font-weight:700;color:#4a4234;background:#f4eede;padding:2.2pt 4pt;border:.5pt solid #d9cbb0}'
      + '.kv td{padding:2.1pt 4pt;border:.5pt solid #d9cbb0;line-height:1.4}'
      + '.nums td{width:25%;border:.6pt solid #d9cbb0;background:#faf6ec;padding:3.4pt 5pt;text-align:left}'
      + '.nums b{display:block;font-family:"Batang","Noto Serif KR",serif;font-size:13pt;line-height:1.05;color:#7a5420}'
      + '.nums span{font-size:7pt;color:#5d564a}'
      + '.dh{padding:2pt 0 0;font-size:9pt;line-height:1.4}'
      + '.dh .n{display:inline-block;width:11pt;height:11pt;line-height:11pt;text-align:center;font-size:7pt;font-weight:700;color:#fff;background:#8a6a3a;margin-right:3pt;vertical-align:1pt}'
      + '.did{font-family:"Consolas","Courier New",monospace;font-size:7.2pt;color:#7d7364;font-weight:400}'
      + '.dm{margin-top:1.5pt;font-size:7.3pt}'
      + '.dm th{width:9%;text-align:left;font-weight:700;color:#5a5142;background:#f5f0e3;padding:1.4pt 3pt;border:.5pt solid #ded2b8}'
      + '.dm td{width:24%;padding:1.4pt 3pt;border:.5pt solid #ded2b8}'
      + '.sm{margin-top:1.3pt;line-height:1.4}'
      + '.sm b{color:#5a4326}'
      + '.quo{margin-top:1.5pt;font-size:7.6pt}'
      + '.quo th{width:11%;text-align:left;font-weight:700;color:#5a5142;background:#f5f0e3;padding:1.6pt 3.5pt;border:.5pt solid #ded2b8}'
      + '.quo td{padding:1.5pt 3.5pt;border:.5pt solid #ded2b8;line-height:1.42}'
      + '.han{font-family:"Batang","Noto Serif KR","바탕",serif;font-size:7.8pt;letter-spacing:.02em;background:#fbf8f1}'
      + '.lc{margin-top:1.5pt;font-size:7.1pt}'
      + '.lc th{font-weight:700;color:#4a4234;background:#f2ebdb;padding:1.4pt 3pt;border:.5pt solid #d9cbb0;text-align:left}'
      + '.lc td{padding:1.3pt 3pt;border:.5pt solid #d9cbb0;line-height:1.35}'
      + '.lc td.han{font-size:7.4pt}'
      + '.sc{font-family:"Consolas","Courier New",monospace;font-weight:700;color:#7a5420}'
      + '.ll td{padding:1.4pt 3pt;border:.5pt solid #d9cbb0;line-height:1.4;vertical-align:top}'
      + '.ll th{padding:1.6pt 3pt;border:.5pt solid #b9ab92;background:#efe7d5;text-align:left;font-size:7.2pt}'
      + '.ll .id{font-family:"Consolas","Courier New",monospace;font-size:6.9pt;color:#6f6656;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.ll .tt{font-weight:700}'
      + '.ll .s2{display:block;color:#5d564a;font-size:6.9pt;line-height:1.35;margin-top:.6pt}'
      + '.path{font-size:7.6pt;line-height:1.55;margin:0 0 1pt}'
      + '.path b{display:inline-block;min-width:56pt;color:#5a4326}'
      + '.path code{font-family:"Consolas","Courier New",monospace;font-size:7.2pt;color:#3f3626;word-break:break-all}'
      + '.ct{font-size:7.3pt;line-height:1.45;background:#faf6ec;border-left:2pt solid #c8b18a;padding:3pt 5pt}'
      + '.ct b{color:#5a4326}'
      + '.fine{margin-top:4pt;padding-top:2.5pt;border-top:.6pt dashed #b9ab92;font-size:6.5pt;line-height:1.45;color:#6b6357}'
      + '.nb{background:#f7f0df;border:.6pt solid #d9cbb0;padding:3pt 5pt;font-size:7.4pt;line-height:1.45}'
      + '.cap{margin-top:2pt;font-size:7pt;line-height:1.4;color:#5d564a}'
      + '.outs td{width:50%;border:.5pt solid #ded2b8;background:#fbf8f1;padding:1.8pt 3.5pt;font-size:7.4pt;line-height:1.4}'
      + '</style>';
  }

  // ── 조각 ───────────────────────────────────────────────────────────────
  function kickHTML(L) {
    var k = L.kick;
    return esc(k).replace(/「高?고문서 한 장」/, function (m) { return '<span class="ko">' + m + '</span>'; });
  }
  function head(L, o) {
    return '<table class="hd"><tr><td>'
      + '<p class="kick">' + kickHTML(L) + '</p>'
      + '<h1>' + esc(L.title) + '</h1>'
      + '<p class="sub">' + esc(L.sub) + '</p>'
      + '</td><td class="hr">'
      + '<p class="docno">' + esc(o.no) + '</p>'
      + '<p class="lg">' + esc(L.lang) + ' · ' + esc(o.pages) + '</p>'
      + '</td></tr></table>';
  }
  function metaTable(L, o) {
    return '<table class="meta"><tr>'
      + '<th>' + esc(L.madeAt) + '</th><td class="w">' + esc(o.stamp) + '</td>'
      + '<th>' + esc(L.madeBy) + '</th><td>' + esc(L.madeVal) + '</td></tr>'
      + '<tr><th>' + esc(L.canon) + '</th><td colspan="3">' + esc(SITE + '/') + '</td></tr>'
      + '</table>';
  }
  function scopeTable(L, o) {
    var rows = '<tr><th>' + esc(L.scope) + '</th><td><b>' + esc(o.scope.title) + '</b>'
      + (o.scope.desc ? ' — ' + esc(o.scope.desc) : '') + '</td></tr>';
    if (o.conditions && o.conditions.length) {
      rows += '<tr><th>' + esc(L.cond) + '</th><td>';
      rows += o.conditions.map(function (c) { return '<b>' + esc(c.k) + '</b> ' + esc(c.v); }).join(' · ');
      rows += '</td></tr>';
    }
    rows += '<tr><th>' + esc(L.target) + '</th><td>' + esc(o.scope.total) + '</td></tr>';
    return '<table class="kv">' + rows + '</table>';
  }
  function numsTable(L, st) {
    var cells = [
      [nfmt(st.docs), L.stDoc], [nfmt(st.eps), L.stEp],
      [nfmt(st.slots), L.stSlot], [nfmt(st.cands), L.stCand]
    ];
    return '<table class="nums"><tr>' + cells.map(function (c) {
      return '<td><b>' + esc(c[0]) + '</b><span>' + esc(c[1]) + '</span></td>';
    }).join('') + '</tr></table>';
  }
  function lacRows(L, list) {
    var h = '<tr><th style="width:31%">' + esc(L.ctx) + '</th><th style="width:21%">' + esc(L.cand)
      + '</th><th style="width:9%">' + esc(L.conf) + '</th><th>' + esc(L.why) + '</th></tr>';
    list.forEach(function (x) {
      var c = (x.c || [])[0] || {};
      var where = x.w || x.p || '';
      h += '<tr><td class="han">' + esc(cut(where.replace(/[⟦⟧]/g, ''), 42)) + '</td>'
        + '<td class="han"><b>' + esc(c.t || '—') + '</b>' + (x.n > 1 ? ' <span style="font-size:6.6pt">(' + esc(x.n) + '자)</span>' : '') + '</td>'
        + '<td class="sc">' + esc(c.s != null ? c.s : '—') + '</td>'
        + '<td>' + esc(cut((c.b && c.b.length ? c.b[0] : (x.u && x.u.l ? x.u.l : '')), 62)) + '</td></tr>';
    });
    return '<table class="lc">' + h + '</table>';
  }
  function studioDoc(L, d, i) {
    var h = '<div class="dh"><span class="n">' + (i + 1) + '</span><b>' + esc(cut(d.t || d.id, 56)) + '</b> <span class="did">' + esc(d.id) + '</span></div>';
    h += '<table class="dm"><tr>'
      + '<th>' + esc(L.year) + '</th><td>' + esc(d.year || '—') + '</td>'
      + '<th>' + esc(L.type) + '</th><td>' + esc(cut(d.ty || '—', 22)) + '</td>'
      + '<th>' + esc(L.holder) + '</th><td>' + esc(cut(d.h || '—', 26)) + '</td></tr></table>';
    if (d.sm) h += '<p class="sm"><b>' + esc(L.sum) + '</b> ' + esc(cut(d.sm, 138)) + '</p>';
    if (d.or || d.tr) {
      h += '<table class="quo">';
      if (d.or) h += '<tr><th>' + esc(L.orig) + '</th><td class="han">' + esc(cut(d.or, 88)) + '</td></tr>';
      if (d.tr) h += '<tr><th>' + esc(L.tran) + '</th><td>' + esc(cut(d.tr, 116)) + '</td></tr>';
      h += '</table>';
    }
    if (d.lc && d.lc.length) h += lacRows(L, d.lc.slice(0, 2));
    else h += '<p class="nb" style="margin-top:1.5pt">' + esc(L.noLac) + '</p>';
    return h;
  }
  function listTable(L, docs, more) {
    var h = '<table class="ll"><tr>'
      + '<th style="width:4%">#</th><th style="width:13%">ID</th><th style="width:41%">' + esc(L.colDoc) + '</th>'
      + '<th style="width:9%">' + esc(L.year) + '</th><th style="width:8%">' + esc(L.stSlot) + '</th><th style="width:25%">' + esc(L.holder) + '</th></tr>';
    docs.forEach(function (d, i) {
      h += '<tr><td>' + (i + 1) + '</td>'
        + '<td class="id">' + esc(d.id) + '</td>'
        + '<td class="tt">' + esc(cut(d.t || d.id, 42))
        + (d.sm ? '<span class="s2">' + esc(cut(d.sm, 40)) + '</span>' : '') + '</td>'
        + '<td>' + esc(d.year || '—') + '</td>'
        + '<td class="sc">' + esc(d.lc.reduce(function (a, x) { return a + (x.n || 1); }, 0) || '—') + '</td>'
        + '<td>' + esc(cut(d.h || '—', 24)) + '</td></tr>';
    });
    h += '</table>';
    if (more > 0) h += '<p class="nb" style="margin-top:2pt">' + esc(fmt(L.more, { n: nfmt(more) })) + '</p>';
    return h;
  }
  function lacAll(L, docs, max) {
    var rows = [];
    docs.forEach(function (d) {
      d.lc.forEach(function (x) { if ((x.c || [])[0] && (x.c[0].t || '')) rows.push({ d: d, x: x }); });
    });
    rows.sort(function (a, b) { return (b.x.c[0].s || 0) - (a.x.c[0].s || 0); });
    rows = rows.slice(0, max);
    if (!rows.length) return '<p class="nb">' + esc(L.noLacList) + '</p>';
    var h = '<table class="lc"><tr><th style="width:13%">' + esc(L.doc) + '</th><th style="width:32%">' + esc(L.ctx)
      + '</th><th style="width:18%">' + esc(L.cand) + '</th><th style="width:8%">' + esc(L.conf) + '</th><th>' + esc(L.why) + '</th></tr>';
    rows.forEach(function (r) {
      var c = r.x.c[0];
      h += '<tr><td class="id">' + esc(r.d.id) + '</td>'
        + '<td class="han">' + esc(cut(clean(r.x.w || r.x.p).replace(/[⟦⟧]/g, ''), 40)) + '</td>'
        + '<td class="han"><b>' + esc(c.t) + '</b></td>'
        + '<td class="sc">' + esc(c.s != null ? c.s : '—') + '</td>'
        + '<td>' + esc(cut((c.b && c.b[0]) || '', 50)) + '</td></tr>';
    });
    return h + '</table>';
  }
  function paths(L, o) {
    var q = o.links || {};
    var rows = [];
    if (q.studio) rows.push([L.pStudio, q.studio]);
    if (q.exhibit) rows.push([L.pExhibit, q.exhibit]);
    if (q.gallery) rows.push([L.pGallery, q.gallery]);
    rows.push([L.pHub, SITE + '/ · ' + MCP]);
    return rows.map(function (r) {
      return '<p class="path"><b>' + esc(r[0]) + '</b> <code>' + esc(r[1]) + '</code></p>';
    }).join('');
  }
  function cite(L, o, doc) {
    var kci = o.kci || '';
    var h = '<p class="ct">';
    if (kci) h += '<b>' + esc(L.citeHead) + '</b> ' + esc(kci);
    else if (doc) h += '<b>' + esc(L.citeHead) + '</b> ' + esc(cut(doc.t, 70)) + ' — '
      + esc(doc.id) + ' · 「' + esc(SERIES) + '」 (archive-tools, 2026). ' + esc(SITE + '/exhibit.html');
    h += '<br><b>' + esc(L.source) + '</b> ' + esc(L.sourceVal) + '</p>';
    return h;
  }

  // ── 문서 조립 ──────────────────────────────────────────────────────────
  function build(o) {
    o = o || {};
    var lang = o.lang === 'en' ? 'en' : 'ko';
    var L = T[lang];
    var when = o.date instanceof Date ? o.date : new Date();
    var mode = o.mode === 'list' ? 'list' : 'studio';
    var all = (o.docs || []).map(normDoc).filter(function (d) { return d.id; });
    if (!all.length) throw new Error(lang === 'en' ? 'Choose a document first.' : '문서를 먼저 고르세요.');
    var docs = mode === 'list' ? all.slice(0, MAX_LIST) : all.slice(0, 2);
    var st = statOf(all);
    var scope = o.scope || {};
    var total = scope.total || fmt(L.total, { d: nfmt(st.docs), e: nfmt(st.eps), h: nfmt(st.holders),
      s1: st.docs === 1 ? '' : 's', s2: st.eps === 1 ? '' : 's', s3: st.holders === 1 ? '' : 's' });

    var H = [];
    H.push('<!DOCTYPE html><html lang="' + lang + '" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">');
    H.push('<head><meta charset="utf-8"><title>' + esc(L.title) + ' — ' + esc(SERIES) + '</title>');
    H.push('<meta name="ProgId" content="Word.Document"><meta name="Generator" content="archive-tools ' + VERSION + '">');
    H.push('<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->');
    H.push(style());
    H.push('</head><body>');

    var sec = 0;
    function h2(t) { sec++; H.push('<h2>' + sec + '. ' + esc(t) + '</h2>'); }

    H.push(head(L, { no: docNo(when, lang), pages: '1 / 1' }));
    H.push(metaTable(L, { stamp: stamp(when) }));
    h2(L.s1);
    H.push(scopeTable(L, { scope: { title: scope.title || SERIES, desc: scope.desc || '', total: total }, conditions: o.conditions }));
    h2(L.s2);
    H.push(numsTable(L, st));
    H.push('<p class="cap">' + esc(fmt(L.lacCap, { s: nfmt(st.slots), c: nfmt(st.cands), h: nfmt(st.high) })) + '</p>');

    if (mode === 'studio') {
      h2(L.s3s);
      docs.forEach(function (d, i) { H.push(studioDoc(L, d, i)); });
      if (docs.length === 1) {
        h2(L.sOut);
        var half = Math.ceil(L.outs.length / 2);
        H.push('<table class="outs">');
        for (var oi = 0; oi < L.outs.length; oi += half) {
          H.push('<tr>' + L.outs.slice(oi, oi + half).map(function (t) { return '<td>· ' + esc(t) + '</td>'; }).join('') + '</tr>');
        }
        H.push('</table>');
      }
    } else {
      h2(L.s3l);
      H.push(listTable(L, docs, Math.max(0, all.length - docs.length)));
      h2(L.s4);
      H.push(lacAll(L, all, 2));
    }

    h2(L.s5);
    H.push(paths(L, o));
    h2(L.s6);
    H.push(cite(L, o, docs[0]));
    H.push('<p class="fine">' + esc(L.fine) + '</p>');
    H.push('</body></html>');

    var html = H.join('\n') + '\n';
    var label = docs.length === 1 ? docs[0].id : (docs.length + (lang === 'en' ? '-docs' : '건'));
    var name = (lang === 'en' ? 'archive-tools_A4_brief_' : '고문서한장_A4브리핑_') + slug(label) + '_' + ymd(when) + '.doc';
    return {
      html: '\ufeff' + html, body: html, name: name, lang: lang, mode: mode,
      bytes: utf8Len('\ufeff' + html),
      stats: st, docs: docs.map(function (d) { return d.id; }), truncated: all.length - docs.length
    };
  }

  function utf8Len(str) {
    var n = 0;
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) n += 1;
      else if (c < 0x800) n += 2;
      else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; }
      else n += 3;
    }
    return n;
  }

  function save(name, html) {
    var blob = new Blob([html], { type: 'application/msword;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 10000);
    return blob.size;
  }

  return {
    VERSION: VERSION,
    build: build,
    save: save,
    download: function (o) { var out = build(o); out.saved = save(out.name, out.html); return out; },
    normalize: normDoc,
    statOf: statOf,
    _dict: T
  };
});
