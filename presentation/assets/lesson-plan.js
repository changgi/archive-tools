/*!
 * lesson-plan.js — 「고문서 한 장」 교사용 수업 지도안 · 50분 차시별 교수·학습 과정안 (.doc)
 * archive-tools presentation · A4 WordprocessingML 2003 · UTF-8 BOM · 브라우저 로컬 생성(서버 전송 0)
 *
 * 만드는 것
 *   buildCourse({course, docent, edu, glossary, dist, date})
 *     → 선택한 테마 코스의 「📖 10선 요약 카드북 + 교사용 50분 수업 지도안」
 *   buildItem({item, edu, glossary, lacuna, date})
 *     → 지금 읽는 고문서 한 장의 「📖 1분 해설 카드 + 교사용 50분 수업 지도안」
 *
 * 두 함수 모두 DOM·네트워크를 쓰지 않는다. 이미 화면에 불러온 JSON만 받아 문자열을 돌려주므로,
 * 파일 만들기(Blob)와 내려받기는 부르는 쪽이 맡는다. 브라우저에서는 window.ArchiveLessonPlan,
 * Node에서는 require()로 같은 코드를 시험할 수 있다.
 *
 * 조판: A4(11906×16838 twips) · 바탕체 · 머리글 없음 · UTF-8 BOM은 내려받는 쪽에서 붙인다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ArchiveLessonPlan = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = '1.0.0';
  var WFONT = '바탕';
  var OPT = ['①', '②', '③', '④'];

  // ── 값 도우미 ──────────────────────────────────────────────────────────
  function s(v) { return v == null ? '' : String(v); }
  function cut(v, n) {
    var t = s(v).replace(/\s+/g, ' ').trim();
    return t.length > n ? t.slice(0, n - 1) + '…' : t;
  }
  function nfmt(n) { return s(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function uniq(a) {
    var seen = {}, out = [];
    a.forEach(function (x) { if (x && !seen[x]) { seen[x] = 1; out.push(x); } });
    return out;
  }
  function dateParts(d) {
    d = d || new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return {
      ymd: '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()),
      ko: d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.',
      hm: p(d.getHours()) + ':' + p(d.getMinutes()),
      iso: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
    };
  }

  // ── WordprocessingML 2003 조판 도우미 ─────────────────────────────────
  function xesc(v) {
    return s(v)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function wr(text, o) {
    o = o || {};
    var f = o.font || WFONT, sz = o.sz || 20, col = o.color || '000000';
    var rPr = '<w:rPr><w:rFonts w:ascii="' + f + '" w:h-ansi="' + f + '" w:eastAsia="' + f + '" w:cs="' + f + '"/>';
    if (o.b) rPr += '<w:b/><w:b-cs/>';
    if (o.i) rPr += '<w:i/><w:i-cs/>';
    rPr += '<w:color w:val="' + col + '"/>';
    rPr += '<w:sz w:val="' + sz + '"/><w:sz-cs w:val="' + sz + '"/>';
    if (o.u) rPr += '<w:u w:val="single"/>';
    rPr += '</w:rPr>';
    return '<w:r>' + rPr + (text === '' || text == null ? '' : '<w:t>' + xesc(text) + '</w:t>') + '</w:r>';
  }
  function wp(runs, o) {
    o = o || {};
    var pPr = '<w:pPr>';
    if (o.keep) pPr += '<w:keepNext/>';
    if (o.page) pPr += '<w:pageBreakBefore/>';
    if (o.border) pPr += '<w:pBdr><w:' + o.border + ' w:val="single" w:sz="' + (o.bsz || 6) + '" w:space="1" w:color="' + (o.bcolor || '808080') + '"/></w:pBdr>';
    if (o.shade) pPr += '<w:shd w:val="clear" w:color="auto" w:fill="' + o.shade + '"/>';
    pPr += '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after == null ? 70 : o.after) + '" w:line="' + (o.line || 280) + '" w:lineRule="auto"/>';
    if (o.left || o.first || o.hanging) pPr += '<w:ind' + (o.left ? ' w:left="' + o.left + '"' : '') + (o.first ? ' w:first-line="' + o.first + '"' : '') + (o.hanging ? ' w:hanging="' + o.hanging + '"' : '') + '/>';
    if (o.align) pPr += '<w:jc w:val="' + o.align + '"/>';
    pPr += '</w:pPr>';
    return '<w:p>' + pPr + (runs || '') + '</w:p>';
  }
  function wcell(c, w, o) {
    o = o || {};
    var paras = Object.prototype.toString.call(c) === '[object Array]' ? c : [c];
    var h = '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' +
      (o.shade ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.shade + '"/>' : '') +
      '<w:vAlign w:val="' + (o.valign || 'center') + '"/></w:tcPr>';
    if (!paras.length) paras = [''];
    paras.forEach(function (t) {
      h += wp(wr(t == null ? '' : t, { b: o.b, sz: o.sz || 18, color: o.color }), { align: o.align, after: 15, line: 250 });
    });
    return h + '</w:tc>';
  }
  function wtbl(rows, widths) {
    var total = 0;
    widths.forEach(function (w) { total += w; });
    var h = '<w:tbl><w:tblPr><w:tblW w:w="' + total + '" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>' +
      ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (x) {
        return '<w:' + x + ' w:val="single" w:sz="4" w:space="0" w:color="595959"/>';
      }).join('') +
      '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
      widths.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>';
    rows.forEach(function (r) {
      h += '<w:tr>';
      for (var i = 0; i < widths.length; i++) {
        var c = r[i];
        if (c === undefined || c === null) { h += wcell('', widths[i]); continue; }
        if (typeof c === 'object' && (c.text !== undefined || c.shade || c.b)) h += wcell(c.text === undefined ? '' : c.text, widths[i], c);
        else h += wcell(c, widths[i]);
      }
      h += '</w:tr>';
    });
    return h + '</w:tbl>';
  }
  function hcell(t, extra) {
    var o = { text: t, b: 1, align: 'center', shade: 'E7E1D6', sz: 15 };
    for (var k in (extra || {})) o[k] = extra[k];
    return o;
  }
  function wsec(text, page) {
    return wp(wr(text, { b: 1, sz: 25, color: '241D13' }),
      { before: 300, after: 100, line: 300, keep: 1, page: page ? 1 : 0, border: 'bottom', bcolor: 'C4964A', bsz: 8 });
  }
  function wsub(text) {
    return wp(wr(text, { b: 1, sz: 19, color: '5B4622' }), { before: 170, after: 50, line: 280, keep: 1 });
  }
  function wline(after) {
    return wp(wr('', { sz: 20 }), { border: 'bottom', bcolor: 'A6A6A6', after: after == null ? 240 : after, line: 240 });
  }
  function blank(h) { return wp(wr('', { sz: 10 }), { line: 240, after: h || 40 }); }
  function noteBox(paras, fill) {
    var out = [];
    paras.forEach(function (p, i) {
      out.push(wp(wr(p, { sz: 15, color: '43382A' }), {
        shade: fill || 'F7F3EA', left: 140, after: i === paras.length - 1 ? 90 : 30, line: 258, keep: 0
      }));
    });
    return out.join('');
  }
  function bullets(items, o) {
    o = o || {};
    return items.map(function (t) {
      return wp(wr('·  ', { sz: o.sz || 17, b: 1, color: '7A5420' }) + wr(t, { sz: o.sz || 17 }), {
        left: o.left == null ? 240 : o.left, hanging: 150, after: o.after == null ? 35 : o.after, line: o.line || 268
      });
    }).join('');
  }

  // ── 문서 껍데기 (A4 · WordprocessingML 2003) ──────────────────────────
  function docXml(title, blocks, props) {
    props = props || {};
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n' +
      '<?mso-application progid="Word.Document"?>\r\n' +
      '<w:wordDocument xmlns:w="http://schemas.microsoft.com/office/word/2003/wordml" xmlns:wx="http://schemas.microsoft.com/office/word/2003/auxHint" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w10="urn:schemas-microsoft-com:office:word" xmlns:aml="http://schemas.microsoft.com/aml/2001/core" xml:space="preserve" w:macrosPresent="no" w:embeddedObjPresent="no" w:ocxPresent="no">' +
      '<o:DocumentProperties><o:Title>' + xesc(title) + '</o:Title><o:Author>고문서 한 장 · archive-tools</o:Author><o:Company>archive-tools</o:Company>' +
      '<o:Description>' + xesc(props.desc || '') + '</o:Description></o:DocumentProperties>' +
      '<w:fonts><w:defaultFonts w:ascii="' + WFONT + '" w:h-ansi="' + WFONT + '" w:cs="' + WFONT + '" w:eastAsia="' + WFONT + '"/></w:fonts>' +
      '<w:styles><w:style w:type="paragraph" w:default="on" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:widowControl w:val="off"/><w:spacing w:after="0" w:line="280" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr><w:rPr><w:rFonts w:ascii="' + WFONT + '" w:h-ansi="' + WFONT + '" w:eastAsia="' + WFONT + '" w:cs="' + WFONT + '"/><w:sz w:val="20"/><w:sz-cs w:val="20"/></w:rPr></w:style></w:styles>' +
      '<w:docPr><w:view w:val="print"/><w:zoom w:percent="100"/><w:doNotOptimizeForBrowser/></w:docPr>' +
      '<w:body><wx:sect>' + blocks +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1304" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>' +
      '<w:cols w:space="425"/><w:docGrid w:type="lines" w:linePitch="312"/></w:sectPr>' +
      '</wx:sect></w:body></w:wordDocument>';
  }

  // ── 자료에서 카드·어휘·퀴즈 뽑기 ──────────────────────────────────────
  function distMeta(id, dist, docent) {
    var m = dist && dist.docs && dist.docs[id];
    var ep = s(id).split('#')[0];
    if (m) {
      return {
        year: m[3] || 0,
        type: ((dist.types || [])[m[1]] || {}).n || '',
        holder: ((dist.holders || [])[m[2]] || {}).n || ''
      };
    }
    return { year: 0, type: '', holder: (((docent || {}).episodes || {})[ep] || {}).holder || '' };
  }
  function cardOf(id, docent, dist, kind) {
    var d = ((docent || {}).documents || {})[id] || {};
    var ep = s(id).split('#')[0];
    var meta = distMeta(id, dist, docent);
    return {
      id: id, ep: ep, t: d.t || id, e: d.e || [], p: d.p || '', q: d.q || '',
      year: meta.year, type: meta.type, holder: meta.holder,
      epTitle: (((docent || {}).episodes || {})[ep] || {}).title || '',
      kind: kind || '코스'
    };
  }
  // 코스 정거장 → 같은 편의 다른 문서(편마다 2장까지) → 같은 시대 문서 → 코퍼스 순서.
  // 언제나 10장을 채우되, 어디서 온 카드인지(kind)를 카드에 적는다. 추정으로 채우지 않는다.
  function pickCards(course, docent, dist, want) {
    want = want || 10;
    var used = {}, picks = [], dq = {}, stops = (course || {}).stops || [];
    // 같은 편에서 보충하는 카드는 그 편의 정거장 수와 합쳐 2장까지만 — 한 편이 카드북을 독차지하지 않게.
    stops.forEach(function (st) { var ep = s(st.did).split('#')[0]; dq[ep] = (dq[ep] || 0) + 1; });
    function push(id, kind, ep) {
      if (picks.length >= want || !id || used[id]) return;
      if (!((docent || {}).documents || {})[id]) return;
      if (ep && (dq[ep] = dq[ep] || 0) >= 2) return;
      if (ep) dq[ep]++;
      used[id] = 1; picks.push({ id: id, kind: kind });
    }
    stops.forEach(function (st) { push(st.did, '코스 정거장'); });
    stops.forEach(function (st) {
      var ep = s(st.did).split('#')[0];
      var ds = (((docent || {}).episodes || {})[ep] || {}).docs || [];
      ds.forEach(function (id) { push(id, '같은 편', ep); });
    });
    if (picks.length < want && dist && dist.docs) {
      var eras = {};
      stops.forEach(function (st) { var m = dist.docs[st.did]; if (m) eras[m[0]] = 1; });
      Object.keys(dist.docs).sort().forEach(function (id) {
        var m = dist.docs[id];
        if (m && eras[m[0]]) push(id, '이어 읽기', s(id).split('#')[0]);
      });
    }
    Object.keys((docent || {}).documents || {}).sort().forEach(function (id) { push(id, '이어 읽기', s(id).split('#')[0]); });
    return picks.map(function (p) { return cardOf(p.id, docent, dist, p.kind); });
  }
  function termsOf(ids, glossary, limit) {
    var out = [], seen = {};
    ids.forEach(function (id) {
      var g = ((glossary || {}).documents || {})[id];
      if (!g) return;
      (g.terms || []).forEach(function (t) {
        var k = (t.term || '') + '|' + (t.hanja || '');
        if (!t.term || seen[k] || out.length >= limit) return;
        seen[k] = 1;
        out.push({ term: t.term, hanja: t.hanja || '', kind: t.kind || '', easy: t.easy || '', where: t.where || '', id: id });
      });
    });
    return out;
  }
  function quizzesOf(eps, edu, limit) {
    var out = [], seen = {};
    eps.forEach(function (ep) {
      if (seen[ep] || out.length >= limit) return;
      var e = ((edu || {}).episodes || {})[ep];
      if (!e || !e.quiz || !e.quiz.question) return;
      seen[ep] = 1;
      out.push({ ep: ep, quiz: e.quiz, hook: e.teacher_hook || null, students: e.students || [] });
    });
    return out;
  }

  // ── 공통 조각 ─────────────────────────────────────────────────────────
  function cover(title, subtitle, line1, line2, info, note) {
    var b = [];
    b.push(wp(wr('고문서 한 장 · archive-tools · 도슨트 전시관', { sz: 16, color: '5A5A5A' }), { align: 'center', after: 30, line: 240 }));
    b.push(wp(wr(title, { b: 1, sz: 34 }), { align: 'center', after: 20, line: 310 }));
    b.push(wp(wr(subtitle, { b: 1, sz: 23, color: '7A5420' }), { align: 'center', after: 24, line: 290 }));
    if (line1) b.push(wp(wr(line1, { b: 1, sz: 20 }), { align: 'center', after: 12, line: 275 }));
    if (line2) b.push(wp(wr(line2, { sz: 17, color: '404040' }), { align: 'center', after: 150, line: 265 }));
    else b.push(blank(120));
    b.push(wtbl(info, [1700, 7938]));
    if (note) b.push(blank(90) + noteBox(note, 'F4EFE4'));
    return b.join('');
  }
  function signRow(D) {
    return wp(wr('작성  ________________________     검토  ________________________     결재  ________________________', { sz: 15, color: '404040' }),
      { before: 220, after: 60, line: 280 });
  }
  function sourceFoot(D, extra) {
    var out = [];
    out.push(wp(wr('', { sz: 12 }), { border: 'top', bcolor: '808080', before: 240, after: 50 }));
    out.push(wp(wr('출처 · 고문서 원문 이미지: 한국학중앙연구원 한국고문서자료관 소장·제공(이미지 재사용은 소장처 동의 필요). ' +
      '판독·번역·해제는 「고문서 한 장」 큐레이션, 1분 해설·퀴즈·발문은 Claude Opus 5.5가 archive-tools 도구(curation_item·curation_episode·curation_search)를 실제로 호출해 쓴 초안입니다. ' +
      '사람이 원문과 대조하기 전이므로 인용·전시·간행 전에 원문 이미지 검토가 필요하고, 원문의 □는 훼손된 글자로 추정해 채우지 않았습니다.', { sz: 13, color: '595959' }), { line: 225, after: 25 }));
    if (extra) out.push(wp(wr(extra, { sz: 13, color: '595959' }), { line: 225, after: 25 }));
    out.push(wp(wr('이 파일은 브라우저 안에서 만들어졌습니다(서버로 보낸 내용 0B) · archive-tools-web.archives.ai.kr/presentation/ · 엮은이 Song Chang-gi · ' + D.ko + ' ' + D.hm + ' KST · 지도안 v' + VERSION, { sz: 13, color: '808080' }), { line: 225 }));
    return out.join('');
  }

  // ══════════════════════════════════════════════════════════════════════
  //  1) 테마 코스 — 10선 요약 카드북 + 교사용 50분 수업 지도안
  // ══════════════════════════════════════════════════════════════════════
  function buildCourse(o) {
    o = o || {};
    var c = o.course || {};
    var docent = o.docent || {}, edu = o.edu || {}, glossary = o.glossary || {}, dist = o.dist || {};
    var D = dateParts(o.date);
    var no = (c.no < 10 ? '0' : '') + s(c.no);
    var cards = o.cards || pickCards(c, docent, dist, 10);
    var stops = (c.stops || []).map(function (st) {
      var id = s(st.did);
      return { id: id, ep: id.split('#')[0], label: st.label || '', why: st.why || '', card: cardOf(id, docent, dist, '코스 정거장') };
    });
    var eps = uniq(stops.map(function (x) { return x.ep; }));
    var quizzes = quizzesOf(eps, edu, 3);
    var terms = termsOf(cards.map(function (x) { return x.id; }), glossary, 12);
    var years = cards.map(function (x) { return x.year; }).filter(Boolean);
    var holderCount = uniq(cards.map(function (x) { return x.holder; }).filter(Boolean)).length;
    var b = [];

    // ── 표지 ──
    var info = [
      ['문서번호', '고문서한장-수업지도안-' + D.ymd + '-코스' + no],
      ['작성일', D.ko + ' (생성 ' + D.hm + ' KST)'],
      ['단원·제재', '테마 관람 코스 ' + no + '. ' + s(c.title) + ' — 고문서 ' + stops.length + '건'],
      ['수업 대상', '중학교 1~3학년 · 고등학교 1학년 (한문 미학습 학급 가능)'],
      ['차시·시간', '1차시 / 50분 (도입 5분 · 전개 35분 · 정리 10분)'],
      ['수업 형태', '모둠 4인 · 모둠 6개 기준 (편성에 따라 2인 1조로 조정)'],
      ['준비물', '이 지도안 10선 카드 인쇄본 · 원문 이미지(화면 또는 인쇄) · 1분 체험실 접속 기기 · 모둠 판서지'],
      ['수록 카드', cards.length + '장 (코스 정거장 ' + stops.length + ' · 보충 ' + Math.max(0, cards.length - stops.length) + ')'],
      ['연대·소장처', (years.length ? Math.min.apply(null, years) + '–' + Math.max.apply(null, years) + '년' : '연대 미상') + ' · 소장처 ' + holderCount + '곳']
    ];
    b.push(cover('교사용 수업 지도안', '50분 차시별 교수·학습 과정안',
      '테마 관람 코스 ' + no + '. ' + s(c.title), s(c.subtitle || c.desc || ''),
      info,
      ['이 지도안은 도슨트 전시관의 테마 코스에서 바로 만들었습니다. 2장 「10선 요약 카드북」은 그대로 인쇄해 모둠에 나눠 줄 수 있고, 3장 과정안은 도입 5분·전개 35분·정리 10분으로 짜여 있습니다.',
       '카드의 1분 해설은 한문을 모르는 학습자에게 그대로 읽어 줄 수 있는 세 문장입니다. 원문의 □는 훼손된 글자이므로 지우거나 추정해 채우지 않습니다.']));
    b.push(signRow(D));

    // ── 1. 수업 설계 개요 ──
    b.push(wsec('1. 수업 설계 개요', true));
    b.push(wsub('1.1 단원과 제재'));
    b.push(wp(wr('이 수업은 고문서 한 장을 ‘읽는 대상’이 아니라 ‘근거를 캐는 자료’로 씁니다. 테마 코스 「' + s(c.title) + '」의 정거장 ' + stops.length + '곳을 10선 카드로 펼쳐, 학생이 연대·발신자·받는 사람·목적을 스스로 확인하고 어휘를 원문 구절과 견주게 합니다.',
      { sz: 17 }), { line: 285, first: 200, after: 50 }));
    if ((c.intro || []).length) {
      b.push(wp(wr(cut((c.intro || []).join(' '), 420), { sz: 16, color: '404040' }), { line: 275, first: 200, after: 70 }));
    }
    b.push(wp(wr('이런 학급에', { b: 1, sz: 16, color: '7A5420' }) + wr('  ' + s(c['for'] || '고문서를 처음 접하는 학급'), { sz: 16 }), { left: 120, after: 40, line: 265 }));

    b.push(wsub('1.2 성취기준(요지)과 이 수업에서 하는 일'));
    b.push(wp(wr('2022 개정 교육과정의 해당 교과 성취기준을 이 수업에 맞게 줄인 것입니다. 학년·교과의 성취기준 코드와 진도는 소속 학교 교육과정 편성표에서 확인하세요.', { sz: 14, color: '595959' }), { after: 70, line: 245 }));
    b.push(wtbl([
      [hcell('교과·영역'), hcell('성취기준 요지'), hcell('이 수업에서 하는 일')],
      [{ text: '역사', sz: 15, align: 'center' }, { text: '역사 자료의 성격과 가치를 파악하고, 자료에 담긴 정보를 근거로 시대의 생활 모습과 변화를 설명한다.', sz: 15 }, { text: '카드 1~3의 연대·발신자·목적을 표로 정리하고, 연호가 바뀐 까닭을 설명한다.', sz: 15 }],
      [{ text: '한문', sz: 15, align: 'center' }, { text: '한문 자료에 나오는 어휘와 문장의 구조를 이해하고, 내용을 현대어로 바르게 풀어 읽는다.', sz: 15 }, { text: '원문 구절에서 어휘 5개를 찾아 뜻을 풀고, 1분 해설과 견주어 확인한다.', sz: 15 }],
      [{ text: '국어', sz: 15, align: 'center' }, { text: '목적과 상황에 맞게 자료를 선별해 읽고, 읽은 내용을 근거로 자신의 관점을 정리해 말하거나 쓴다.', sz: 15 }, { text: '카드 8~10을 비교해 코스의 흐름을 말하고, 근거를 들어 자기 해석을 발표한다.', sz: 15 }],
      [{ text: '정보', sz: 15, align: 'center' }, { text: '디지털 도구를 활용해 자료를 수집·분석하고 결과를 공유하며, 정보 윤리를 지킨다.', sz: 15 }, { text: '1분 체험실의 빈칸(□) 추정 결과를 신뢰도·근거와 함께 읽고, 확정과 가설을 구분한다.', sz: 15 }]
    ], [1100, 4300, 4238]));

    b.push(wsub('1.3 학습 목표'));
    b.push(bullets([
      '(지식) 코스에 실린 고문서 3건 이상에서 작성 연대·발신자·받는 사람·목적을 찾아 표로 정리할 수 있다.',
      '(기능) 원문 구절과 견주어 어휘 5개의 뜻을 풀고, 1분 해설을 자기 말로 다시 쓸 수 있다.',
      '(태도) 한 장의 종이가 남긴 생활의 흔적을 근거로 삼아, 해석이 갈리는 까닭을 말하고 다른 해석을 받아들일 수 있다.'
    ], { sz: 17 }));

    b.push(wsub('1.4 핵심 질문'));
    b.push(wp(wr('Q1. ', { b: 1, sz: 18, color: '7A5420' }) + wr('종이 한 장으로 ' + (years.length ? Math.min.apply(null, years) + '년 무렵' : '옛날') + ' 사람의 하루를 어디까지 알 수 있을까?', { sz: 18 }), { left: 120, after: 30, line: 275 }));
    b.push(wp(wr('Q2. ', { b: 1, sz: 18, color: '7A5420' }) + wr(s(c.ask || '이 문서를 쓴 사람은 무엇을 남기고 싶었을까?'), { sz: 18 }), { left: 120, after: 40, line: 275 }));

    b.push(wsub('1.5 수업 자료와 환경'));
    b.push(bullets([
      '이 지도안 2장의 카드 ' + cards.length + '장 — 모둠마다 1~2장씩 나눠 준다(카드 1장이 A4 1/3쪽).',
      '1분 체험실(studio.html) — 카드의 자료 ID를 넣으면 원문·현대어 해설·빈칸 근거가 함께 열린다. 교사 화면 1대면 된다.',
      '원문 이미지 — 소장처가 제공한 이미지를 화면으로 띄우거나 인쇄한다. 저작권은 소장처에 있다.',
      '학생 활동지(.doc) — 같은 코스로 만든 활동지를 함께 나눠 주면 정리 단계가 짧아진다.'
    ], { sz: 16 }));

    // ── 2. 10선 요약 카드북 ──
    b.push(wsec('2. 10선 요약 카드북 — 1분 해설 · 관람 포인트 · 질문', true));
    b.push(wp(wr('카드 한 장에 ① 문서 정보 ② 1분 해설(세 문장) ③ 관람 포인트 ④ 학생에게 던질 질문을 담았습니다. 인쇄해 모둠에 나눠 주고, 카드끼리 견주게 하세요. 오른쪽 위 표시는 카드의 출처입니다 — ‘코스 정거장’은 코스에 실린 문서, ‘같은 편’은 그 문서와 같은 편의 다른 문서, ‘이어 읽기’는 같은 시대로 보충한 문서입니다.',
      { sz: 16, color: '505050' }), { after: 100, line: 250 }));
    cards.forEach(function (cd, i) {
      var head = [
        { text: '카드 ' + (i + 1), b: 1, align: 'center', shade: '241D13', color: 'FFFFFF', sz: 16 },
        { text: cd.t, b: 1, sz: 18 },
        { text: cd.kind, align: 'center', shade: 'F2F2F2', sz: 12 }
      ];
      b.push(wp(wr('', { sz: 8 }), { after: 30 }));
      b.push(wtbl([head], [900, 6500, 2238]));
      var meta = [cd.year ? cd.year + '년' : '연대 미상', cd.type || '유형 미상', cd.holder ? '소장처 ' + cd.holder : '소장처 미상', cd.id].filter(Boolean).join(' · ');
      b.push(wp(wr(meta, { sz: 14, color: '595959' }), { before: 20, after: 40, line: 250 }));
      if (cd.e && cd.e.length) {
        b.push(wp(wr('1분 해설  ', { b: 1, sz: 15, color: '7A5420' }) + wr(cut(cd.e.join(' '), 420), { sz: 17 }), { left: 100, after: 40, line: 280 }));
      }
      if (cd.p) b.push(wp(wr('관람 포인트  ', { b: 1, sz: 15, color: '7A5420' }) + wr(cut(cd.p, 300), { sz: 16 }), { left: 100, after: 30, line: 272 }));
      if (cd.q) b.push(wp(wr('학생에게  ', { b: 1, sz: 15, color: '7A5420' }) + wr(cut(cd.q, 220), { sz: 16 }), { left: 100, after: 30, line: 272 }));
      b.push(wp(wr('바로 보기  ', { b: 1, sz: 13, color: '808080' }) + wr('archive-tools-web.archives.ai.kr/presentation/studio.html?id=' + encodeURIComponent(cd.id), { sz: 13, color: '808080' }), { left: 100, after: 90, line: 240 }));
      if (i === 4) b.push(wp(wr('', { sz: 8 }), { page: 1, after: 0 }));
    });

    // ── 3. 50분 과정안 ──
    b.push(wsec('3. 50분 교수·학습 과정안', true));
    b.push(wsub('3.1 시간 배분'));
    b.push(wtbl([
      [hcell('단계'), hcell('시간'), hcell('활동'), hcell('누가·무엇으로')],
      [{ text: '도입', sz: 15, align: 'center' }, { text: '5분', sz: 15, align: 'center' }, { text: '카드 1번 1분 해설 함께 듣기 · 오늘의 질문', sz: 15 }, { text: '교사 화면 · 체험실', sz: 15 }],
      [{ text: '전개 ①', sz: 15, align: 'center' }, { text: '10분', sz: 15, align: 'center' }, { text: '카드 1~3 읽고 문서 기본 정보 표 채우기', sz: 15 }, { text: '모둠 4인 · 카드', sz: 15 }],
      [{ text: '전개 ②', sz: 15, align: 'center' }, { text: '15분', sz: 15, align: 'center' }, { text: '카드 4~7에서 원문 구절·어휘 3개 찾기 → 모둠 발표', sz: 15 }, { text: '모둠 · 어휘 표', sz: 15 }],
      [{ text: '전개 ③', sz: 15, align: 'center' }, { text: '10분', sz: 15, align: 'center' }, { text: '카드 8~10 비교 · 빈칸(□) 추정 2자리', sz: 15 }, { text: '체험실 · 판서', sz: 15 }],
      [{ text: '정리', sz: 15, align: 'center' }, { text: '10분', sz: 15, align: 'center' }, { text: '3-2-1 정리 · 형성평가 4문항 · 차시 예고', sz: 15 }, { text: '활동지 · 자기 채점', sz: 15 }],
      [{ text: '합계', b: 1, sz: 15, align: 'center', shade: 'F2F2F2' }, { text: '50분', b: 1, sz: 15, align: 'center', shade: 'F2F2F2' }, { text: '', shade: 'F2F2F2' }, { text: '', shade: 'F2F2F2' }]
    ], [1100, 900, 5000, 2638]));

    b.push(wsub('3.2 과정안 — 단계 · 시간 · 교수·학습 활동 · 학생 발문 · 자료·유의점'));
    var rows = [[hcell('단계(시간)'), hcell('교수·학습 활동'), hcell('학생 활동 · 발문'), hcell('자료 · 유의점')]];
    rows.push([
      { text: '도입\n(5분)', b: 1, sz: 14, align: 'center' },
      { text: '① 인사·동기 유발: 체험실에서 카드 1번의 1분 해설을 소리 내어 함께 읽는다.\n② 오늘의 질문 제시: “종이 한 장으로 옛사람의 하루를 어디까지 알 수 있을까?”\n③ 학습 목표 3가지를 판서하고, 카드 10장을 모둠에 나눈다.', sz: 14 },
      { text: '· 1분 해설을 듣고 인상 깊은 낱말 하나를 공책에 적는다.\n· 발문: “이 종이에 적힌 것 중 지금도 쓰는 것은 무엇인가?”\n· 대답 예: 이름, 날짜, 관청 이름, 도장', sz: 14 },
      { text: '교사 화면 · 카드 1\n유의: 원문의 □는 훼손된 글자라고 먼저 알린다.', sz: 13 }
    ]);
    rows.push([
      { text: '전개 ①\n(10분)', b: 1, sz: 14, align: 'center' },
      { text: '① 카드 1~3을 모둠원이 하나씩 맡아 읽게 한다.\n② 판서한 ‘문서 기본 정보 표’(연대·유형·소장처·쓴 사람·받는 사람·목적)를 채우게 한다.\n③ 연대 표기(개국·광무 등)가 왕조의 달력임을 짚고, 지금의 연도와 어떻게 다른지 설명한다.', sz: 14 },
      { text: '· 모둠 4인: 3장을 나눠 읽고 표를 함께 채운다(1명은 기록).\n· 발문: “날짜를 세는 기준이 지금과 어떻게 다른가?”\n· 발문: “받는 사람이 적혀 있지 않은 카드는 왜 그럴까?”', sz: 14 },
      { text: '모둠 카드 · 판서\n유의: 연대가 없는 문서는 ‘연대 미상’으로 두게 한다. 추정해서 채우지 않는다.', sz: 13 }
    ]);
    rows.push([
      { text: '전개 ②\n(15분)', b: 1, sz: 14, align: 'center' },
      { text: '① 카드 4~7에서 원문 구절과 어휘 3개를 찾아 5장 ‘어휘 풀이 표’에 적게 한다.\n② 1분 해설과 견주어 뜻이 맞는지 확인하게 한다.\n③ 모둠별 2분 발표 — “이 낱말을 지금 말로 바꾸면?”', sz: 14 },
      { text: '· 원문 구절을 그대로 옮겨 적고, 어휘 옆에 뜻을 쓴다.\n· 발문: “그 뜻의 근거는 원문 어디에 있는가?”\n· 발문: “해설과 내 풀이가 다르면 어느 쪽을 믿을까? 왜?”', sz: 14 },
      { text: '어휘 표 · 카드\n유의: 어휘는 원문·번역·해제에 실제로 나온 말만 인정한다.', sz: 13 }
    ]);
    rows.push([
      { text: '전개 ③\n(10분)', b: 1, sz: 14, align: 'center' },
      { text: '① 카드 8~10을 앞 카드와 견주어 코스의 흐름을 한 문장으로 말하게 한다.\n② 체험실의 빈칸(□) 추정 2자리를 함께 연다.\n③ 후보·신뢰도·근거를 읽고, AI 후보와 자기 생각이 다를 때 무엇을 근거로 말할지 토론한다.', sz: 14 },
      { text: '· 모둠 토론 후 한 문장으로 정리해 발표한다.\n· 발문: “AI가 1순위로 든 글자를 그대로 믿어도 되는가?”\n· 발문: “확정과 가설은 어떻게 다른가?”', sz: 14 },
      { text: '체험실 · 판서\n유의: 후보는 확정이 아니라 근거를 붙인 가설이다. 신뢰도가 낮으면 ‘모른다’고 말하게 한다.', sz: 13 }
    ]);
    rows.push([
      { text: '정리\n(10분)', b: 1, sz: 14, align: 'center' },
      { text: '① 3-2-1 정리: 오늘 안 사실 3가지 · 새로 안 어휘 2개 · 남은 질문 1개.\n② 형성평가 4문항(6.2)을 풀고 자기 채점.\n③ 차시 예고: “내 주변의 종이 한 장으로 카드 만들기”.', sz: 14 },
      { text: '· 활동지에 3-2-1을 적고 한 사람씩 소리 내어 읽는다.\n· 형성평가 정답을 스스로 확인하고 틀린 문항을 표시한다.', sz: 14 },
      { text: '활동지 · 형성평가\n유의: 연호를 연도로 착각한 학생은 카드 1의 날짜 칸을 다시 짚는다.', sz: 13 }
    ]);
    b.push(wtbl(rows, [1050, 3400, 3300, 1888]));

    b.push(wsub('3.3 세부 활동 — 발문과 기대 반응'));
    b.push(wp(wr('전개 ①  “연대를 세는 기준이 다르다”', { b: 1, sz: 17 }), { before: 90, after: 30, line: 278, keep: 1 }));
    b.push(wp(wr('기대 반응 · 카드의 날짜가 ‘개국 504년’처럼 왕조가 세워진 해부터 세어져 있음을 찾고, 지금은 서기를 쓴다고 말한다. 교사는 “그럼 이 문서가 언제 쓰였는지 우리는 어떻게 알까?”로 되물어, 연호와 서기를 바꾸어 읽는 일이 역사 자료 읽기의 첫걸음임을 짚는다.', { sz: 16 }), { left: 140, line: 278, after: 60 }));
    b.push(wp(wr('전개 ②  “해설과 내 풀이가 다르면”', { b: 1, sz: 17 }), { before: 60, after: 30, line: 278, keep: 1 }));
    b.push(wp(wr('기대 반응 · “원문 구절을 근거로 말한 쪽을 믿는다”는 답이 나오면 충분하다. 근거 없이 그럴듯한 해석을 고르는 답에는 “그 해석을 뒷받침하는 글자가 원문 어디에 있나?”를 물어 스스로 고치게 한다.', { sz: 16 }), { left: 140, line: 278, after: 60 }));
    b.push(wp(wr('전개 ③  “AI 후보를 그대로 믿어도 되나”', { b: 1, sz: 17 }), { before: 60, after: 30, line: 278, keep: 1 }));
    b.push(wp(wr('기대 반응 · 신뢰도가 높아도 원문 이미지와 사람의 대조 전에는 확정이 아니라는 답이 목표다. 체험실이 보여 주는 후보·신뢰도·근거(①~⑩)를 함께 읽으며, 근거가 약한 자리는 “모른다”로 남기는 태도를 칭찬한다.', { sz: 16 }), { left: 140, line: 278, after: 60 }));

    // ── 4. 발문과 모범 답안 ──
    b.push(wsec('4. 학생 발문과 모범 답안', true));
    if (quizzes.length) {
      b.push(wsub('4.1 코스 퀴즈 — 발문 · 보기 · 정답 · 모범 답안'));
      b.push(wp(wr('정답과 해설을 먼저 읽고, 원문 이미지와 견주어 확인한 뒤 수업에 쓰세요. 학생에게는 4.1의 발문과 보기만 보여 주고 정답은 가립니다.', { sz: 15, color: '595959' }), { after: 80, line: 250 }));
      quizzes.forEach(function (q, i) {
        b.push(wp(wr('Q' + (i + 1) + '.  ' + q.ep + ' — ' + ((((docent || {}).episodes || {})[q.ep] || {}).title || ''), { b: 1, sz: 16, color: '5B4622' }), { before: 110, after: 30, line: 270, keep: 1 }));
        b.push(wp(wr(q.quiz.question, { sz: 17 }), { left: 100, after: 40, line: 280 }));
        (q.quiz.options || []).forEach(function (op, oi) {
          b.push(wp(wr(OPT[oi] + ' ' + op, { sz: 16 }), { left: 340, after: 15, line: 262 }));
        });
        var ans = q.quiz.answer || 0;
        b.push(wp(wr('정답  ' + (OPT[ans - 1] || '') + '  ' + ((q.quiz.options || [])[ans - 1] || ''), { b: 1, sz: 17, color: '1F4E79' }), { before: 40, after: 30, line: 270, shade: 'EAF1F7', left: 100 }));
        if (q.quiz.explanation) b.push(wp(wr('모범 답안  ', { b: 1, sz: 15, color: '7A5420' }) + wr(q.quiz.explanation, { sz: 16 }), { left: 100, after: 40, line: 280 }));
      });
    }
    if (quizzes.some(function (q) { return q.hook && q.hook.question; })) {
      b.push(wsub('4.2 수업 도입 발문 — 문맥과 기대 답안'));
      quizzes.forEach(function (q) {
        if (!q.hook || !q.hook.question) return;
        b.push(wp(wr(q.ep + '  ' + q.hook.question, { sz: 17 }), { before: 90, after: 30, line: 280, left: 100 }));
        if (q.hook.context) b.push(wp(wr('문맥·기대 답안  ', { b: 1, sz: 15, color: '7A5420' }) + wr(q.hook.context, { sz: 15 }), { left: 100, after: 40, line: 272 }));
      });
    }
    if (c.ask) {
      b.push(wsub('4.3 코스 마지막 질문 — 모범 답안과 지도 포인트'));
      b.push(wp(wr(c.ask, { sz: 17 }), { after: 40, line: 280, left: 100 }));
      b.push(wp(wr('모범 답안(예시)  ', { b: 1, sz: 15, color: '7A5420' }) + wr('정답은 하나가 아닙니다. 학생이 카드의 문서를 근거로 들고, “그 문서의 어느 부분이 그렇게 말하는가”를 짚으면 좋은 답입니다. 예를 들어 코스의 첫 문서와 마지막 문서를 견주어 무엇이 달라졌는지 말하면 충분합니다.', { sz: 16 }), { left: 100, after: 40, line: 280 }));
      b.push(wp(wr('지도 포인트  ', { b: 1, sz: 15, color: '404040' }) + wr('해설을 그대로 옮긴 답보다, 자기 말로 바꾸어 근거를 든 답을 높게 봅니다. 근거 없이 단정하는 답에는 “원문 구절로 돌아가자”고 되돌립니다.', { sz: 15 }), { left: 100, after: 60, line: 272 }));
    }
    b.push(wsub('4.4 개인 경험 발문 — 채점 기준'));
    b.push(wp(wr('카드의 “학생에게” 질문은 정답이 정해져 있지 않습니다. ① 자기 경험에서 구체적인 사례를 한 가지 들었는가 ② 그 경험과 카드의 문서를 연결해 말했는가 ③ 다른 사람의 사례를 듣고 자기 생각을 고쳤는가 — 이 세 가지로 봅니다.', { sz: 16 }), { left: 100, line: 280, after: 60 }));

    // ── 5. 어휘 풀이 ──
    b.push(wsec('5. 어휘 풀이 — 원문 구절과 함께', true));
    if (terms.length) {
      b.push(wp(wr('이 코스의 카드에 실제로 나온 어휘입니다. 원문 구절을 함께 실었으니, 학생이 원문에서 같은 글자를 찾아 밑줄을 긋게 하세요. 뜻은 쉬운 말로 풀었고, 한자는 원문 표기를 따랐습니다.', { sz: 15, color: '505050' }), { after: 80, line: 250 }));
      var trows = [[hcell('용어'), hcell('한자'), hcell('종류'), hcell('쉬운 풀이'), hcell('원문에 나온 구절')]];
      terms.forEach(function (t) {
        trows.push([
          { text: t.term, b: 1, sz: 15 },
          { text: t.hanja, sz: 14, align: 'center' },
          { text: t.kind, sz: 13, align: 'center' },
          { text: cut(t.easy, 150), sz: 14 },
          { text: cut(t.where, 60), sz: 13 }
        ]);
      });
      b.push(wtbl(trows, [1200, 1250, 900, 3700, 2588]));
      b.push(wp(wr('어휘는 원문·번역·해제에 실제로 나온 말만 실었습니다. 사전적 뜻을 덧붙일 때는 반드시 원문 구절과 함께 제시하세요.', { sz: 13, color: '595959' }), { before: 60, line: 240 }));
    } else {
      b.push(wp(wr('이 코스의 카드에는 어휘 풀이 자료가 준비되지 않았습니다. 2장 카드의 원문 구절에서 모르는 말을 골라, 학생과 함께 국어사전과 대조해 보세요.', { sz: 16, color: '595959' }), { line: 275 }));
    }

    // ── 6. 평가와 기록 ──
    b.push(wsec('6. 평가와 기록', true));
    b.push(wsub('6.1 수행 평가 루브릭 (3수준)'));
    b.push(wtbl([
      [hcell('관점'), hcell('상'), hcell('중'), hcell('하')],
      [{ text: '자료 읽기', b: 1, sz: 15, align: 'center' }, { text: '세 문서 이상에서 연대·발신자·목적을 근거와 함께 정확히 짚는다.', sz: 14 }, { text: '두 문서에서 짚고, 일부는 확인이 필요하다.', sz: 14 }, { text: '한 문서에서 부분적으로 짚는다.', sz: 14 }],
      [{ text: '어휘·근거', b: 1, sz: 15, align: 'center' }, { text: '어휘 5개의 뜻을 원문 구절과 연결해 풀이한다.', sz: 14 }, { text: '어휘 3~4개를 풀이한다.', sz: 14 }, { text: '어휘 1~2개, 또는 구절 없이 뜻만 쓴다.', sz: 14 }],
      [{ text: '토론·표현', b: 1, sz: 15, align: 'center' }, { text: '근거를 들어 자기 해석을 말하고, 다른 해석을 듣고 고친다.', sz: 14 }, { text: '자기 해석을 말한다.', sz: 14 }, { text: '해설을 그대로 옮긴다.', sz: 14 }]
    ], [1400, 3000, 2600, 2638]));

    b.push(wsub('6.2 형성평가 4문항 (정리 10분)'));
    var fx = [];
    if (quizzes[0]) {
      fx.push({ q: '1. ' + quizzes[0].quiz.question, a: '정답 ' + (OPT[(quizzes[0].quiz.answer || 0) - 1] || '') + ' — ' + cut(quizzes[0].quiz.explanation, 180) });
    } else {
      fx.push({ q: '1. 카드 1번 문서의 연대를 쓰고, 그 연대를 어떻게 알았는지 한 줄로 쓰시오.', a: '정답 예시 — 카드에 적힌 연대와 원문 날짜 칸의 연호를 근거로 쓴다.' });
    }
    fx.push({ q: '2. 오늘 찾은 어휘 두 개를 골라, 원문 구절과 함께 뜻을 쓰시오.', a: '정답 예시 — 5장의 어휘 표에서 원문 구절이 정확한 것.' });
    fx.push({ q: '3. 코스의 문서 가운데 연대가 가장 이른 것과 늦은 것을 쓰고, 그 사이에 무엇이 달라졌는지 한 문장으로 쓰시오.', a: '정답 예시 — 카드의 연대를 견주고, 연호·서식·관청 이름의 변화를 근거로 든다.' });
    fx.push({ q: '4. 빈칸(□) 후보를 볼 때 ‘확정’과 ‘가설’을 구분해야 하는 까닭을 쓰시오.', a: '정답 예시 — 후보는 근거와 신뢰도를 붙인 추정이며, 원문 이미지·사람 대조 전이므로 확정으로 쓰면 원문을 왜곡할 수 있다.' });
    fx.forEach(function (f) {
      b.push(wp(wr(f.q, { sz: 16 }), { before: 70, after: 25, line: 272, left: 60 }));
      b.push(wp(wr(f.a, { sz: 14, color: '1F4E79' }), { left: 260, after: 35, line: 255 }));
    });

    b.push(wsub('6.3 수행 과제 — 「내 주변의 종이 한 장」'));
    b.push(wp(wr('영수증·상장·안내문·입장권처럼 내 주변의 종이 한 장을 골라, 오늘 만든 카드와 같은 형식으로 카드 1장을 만든다. ① 문서명 ② 만든 때와 만든 사람 ③ 소장처(예: 우리 집 서랍) ④ 1분 해설 세 문장 ⑤ 관람 포인트 ⑥ 친구에게 던질 질문. 개인정보(이름·전화번호·주민번호)는 가리고 찍거나 적는다.', { sz: 16 }), { left: 100, line: 280, after: 50 }));
    b.push(wp(wr('평가 기준  ·  사실과 의견을 구분했는가 · 세 문장으로 설명했는가 · 질문이 문서의 내용과 이어지는가', { sz: 14, color: '595959' }), { left: 100, line: 255 }));

    // ── 7. 유의 사항 ──
    b.push(wsec('7. 유의 사항과 출처', true));
    b.push(bullets([
      '이 지도안의 1분 해설·퀴즈·발문은 AI가 쓴 초안입니다. 판독·번역·해제도 사람이 원문과 대조하기 전이므로, 인용·전시·간행 전에 원문 이미지 검토가 필요합니다.',
      '원문의 □는 훼손되어 읽을 수 없는 글자입니다. 추정해서 채우지 않고, 체험실의 후보는 근거·신뢰도를 붙인 가설로만 씁니다.',
      '연대가 확인되지 않은 문서는 ‘연대 미상’으로 두게 하세요. 그럴듯한 추정을 사실처럼 가르치지 않습니다.',
      '고문서 원문 이미지의 저작권은 소장처에 있습니다. 수업 목적이라도 외부 공개·상업적 이용은 소장처 동의가 필요합니다.',
      '학생이 가져온 실제 문서 과제에서는 이름·연락처 등 개인정보를 가리게 하세요.',
      '이 파일은 브라우저 안에서만 만들어졌고, 서버로 보낸 내용은 0B입니다.'
    ], { sz: 16, after: 45 }));
    b.push(wp(wr('수업 후 스스로 점검', { b: 1, sz: 17, color: '5B4622' }), { before: 140, after: 30, line: 275 }));
    b.push(bullets([
      '도입 5분에 학생이 스스로 질문을 하나 만들었는가?',
      '전개 35분에 모든 모둠이 원문 구절을 한 번 이상 소리 내어 읽었는가?',
      '정리 10분에 “모른다”고 말한 자리가 남았는가? — 남는 것이 정상입니다.'
    ], { sz: 15, after: 30 }));
    b.push(sourceFoot(D, '이 지도안은 테마 코스 ' + no + ' 「' + s(c.title) + '」의 카드 ' + cards.length + '장(코스 정거장 ' + stops.length + ' · 보충 ' + Math.max(0, cards.length - stops.length) + ')과 어휘 ' + terms.length + '개, 코스 퀴즈 ' + quizzes.length + '문항으로 만들었습니다.'));

    return {
      xml: docXml('교사용 수업 지도안 — 테마 코스 ' + no + '. ' + s(c.title), b.join(''), { desc: 'archive-tools 테마 코스 ' + no + ' 교사용 수업 지도안 · ' + D.ko }),
      filename: ('고문서한장_교사용수업지도안_코스' + no + '_' + s(c.title) + '_' + D.ymd + '.doc').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ''),
      title: '교사용 수업 지도안 — 코스 ' + no + '. ' + s(c.title),
      cards: cards.length, terms: terms.length, quizzes: quizzes.length, minutes: 50
    };
  }

  // ══════════════════════════════════════════════════════════════════════
  //  2) 고문서 한 장 — 1분 해설 카드 + 교사용 50분 수업 지도안
  // ══════════════════════════════════════════════════════════════════════
  function buildItem(o) {
    o = o || {};
    var it = o.item || {};
    var edu = o.edu || {}, glossary = o.glossary || {}, lac = o.lacuna || {};
    var D = dateParts(o.date);
    var id = s(it.id);
    var ep = (s(it.episode).match(/^EP\.\d+/) || [])[0] || (id.match(/^(EP\.\d+)/) || [])[1] || '';
    var name = s(it.name || it.title || id);
    var yr = parseInt(s(it.year).replace(/[^0-9]/g, '').slice(0, 4), 10) || 0;
    var e = ((edu.episodes || {})[ep]) || {};
    var g = ((glossary.documents || {})[id]) || {};
    var terms = (g.terms || []).slice(0, 8);
    var blanks = (lac.items || []).slice(0, 4);
    var b = [];

    var info = [
      ['문서번호', '고문서한장-수업지도안-' + D.ymd + '-' + id.replace(/[^0-9A-Za-z]/g, '')],
      ['작성일', D.ko + ' (생성 ' + D.hm + ' KST)'],
      ['단원·제재', '고문서 한 장 깊이 읽기 — ' + cut(name, 46) + ' (' + id + ')'],
      ['수업 대상', '중학교 1~3학년 · 고등학교 1학년 (한문 미학습 학급 가능)'],
      ['차시·시간', '1차시 / 50분 (도입 5분 · 전개 35분 · 정리 10분)'],
      ['수업 형태', '모둠 4인 · 모둠 6개 기준'],
      ['준비물', '이 지도안 인쇄본 · 원문 이미지 · 1분 체험실 기기 · 모둠 판서지'],
      ['자료', '고문서 1건 · 어휘 ' + terms.length + '개 · 빈칸 후보 ' + blanks.length + '자리']
    ];
    b.push(cover('교사용 수업 지도안', '50분 차시별 교수·학습 과정안',
      cut(name, 60), [yr ? yr + '년' : '연대 미상', it.type, it.place].filter(Boolean).join(' · '), info,
      ['한 장의 고문서를 50분 동안 깊이 읽는 차시입니다. 2장 카드는 그대로 인쇄해 나눠 줄 수 있고, 3장 과정안은 도입 5분·전개 35분·정리 10분으로 짜여 있습니다.',
       '원문의 □는 훼손된 글자입니다. 4장 빈칸 활동은 후보를 ‘확정’이 아니라 ‘근거를 붙인 가설’로 다룹니다.']));
    b.push(signRow(D));

    // 1. 설계 개요
    b.push(wsec('1. 한 장으로 하는 50분 설계', true));
    b.push(wsub('1.1 제재의 성격'));
    b.push(wp(wr('같은 문서를 ① 1분 해설로 전체를 잡고 ② 원문·판독·번역으로 낱말을 확인하고 ③ 빈칸(□) 추정으로 읽을 수 없는 자리를 다루는 순서로 갑니다. 한 장을 세 번 다른 깊이로 읽는 것이 이 차시의 설계입니다.',
      { sz: 17 }), { line: 285, first: 200, after: 60 }));
    if (it.summary || it.story) b.push(wp(wr(cut(it.summary || it.story, 420), { sz: 16, color: '404040' }), { line: 275, first: 200, after: 60 }));

    b.push(wsub('1.2 성취기준(요지)과 이 수업에서 하는 일'));
    b.push(wp(wr('2022 개정 교육과정의 해당 교과 성취기준을 이 수업에 맞게 줄인 것입니다. 학년·교과의 성취기준 코드와 진도는 소속 학교 교육과정 편성표에서 확인하세요.', { sz: 14, color: '595959' }), { after: 70, line: 245 }));
    b.push(wtbl([
      [hcell('교과·영역'), hcell('성취기준 요지'), hcell('이 수업에서 하는 일')],
      [{ text: '역사', sz: 15, align: 'center' }, { text: '역사 자료의 성격과 가치를 파악하고, 자료에 담긴 정보를 근거로 시대의 생활 모습을 설명한다.', sz: 15 }, { text: '문서의 연대·발신자·받는 사람·목적을 원문에서 확인한다.', sz: 15 }],
      [{ text: '한문', sz: 15, align: 'center' }, { text: '한문 자료의 어휘와 문장 구조를 이해하고 현대어로 풀어 읽는다.', sz: 15 }, { text: '판독문과 번역을 견주며 어휘의 뜻과 근거를 찾는다.', sz: 15 }],
      [{ text: '국어', sz: 15, align: 'center' }, { text: '읽은 내용을 근거로 자신의 관점을 정리해 말하거나 쓴다.', sz: 15 }, { text: '1분 해설을 자기 말로 다시 쓰고, 해석이 갈리는 지점을 말한다.', sz: 15 }],
      [{ text: '정보', sz: 15, align: 'center' }, { text: '디지털 도구로 자료를 분석하고 결과를 공유하며 정보 윤리를 지킨다.', sz: 15 }, { text: '빈칸 후보의 신뢰도·근거를 읽고 확정과 가설을 구분한다.', sz: 15 }]
    ], [1100, 4300, 4238]));

    b.push(wsub('1.3 학습 목표'));
    b.push(bullets([
      '(지식) 이 문서의 연대·유형·소장처·발신자·목적을 원문 근거와 함께 말할 수 있다.',
      '(기능) 판독문에서 어휘 3개의 뜻을 찾아 번역과 견주고, 1분 해설을 세 문장으로 자기 말로 쓸 수 있다.',
      '(태도) 읽을 수 없는 자리(□)를 지우지 않고, 근거가 약하면 “모른다”고 남길 수 있다.'
    ], { sz: 17 }));

    b.push(wsub('1.4 핵심 질문'));
    b.push(wp(wr('Q1. ', { b: 1, sz: 18, color: '7A5420' }) + wr('이 종이는 누가, 왜, 누구에게 썼을까?', { sz: 18 }), { left: 120, after: 30, line: 275 }));
    b.push(wp(wr('Q2. ', { b: 1, sz: 18, color: '7A5420' }) + wr('읽을 수 없는 글자를 만났을 때, 우리는 무엇을 근거로 말할 수 있을까?', { sz: 18 }), { left: 120, after: 40, line: 275 }));

    // 2. 카드
    b.push(wsec('2. 1분 해설 카드 — 이 문서 한 장', true));
    b.push(wtbl([
      [{ text: '카드 1', b: 1, align: 'center', shade: '241D13', color: 'FFFFFF', sz: 16 }, { text: name, b: 1, sz: 19 }, { text: id, align: 'center', shade: 'F2F2F2', sz: 12 }]
    ], [900, 6500, 2238]));
    b.push(wp(wr([yr ? yr + '년' : '연대 미상', it.type, it.place ? '소장처 ' + it.place : '', it.people ? '인물 ' + it.people : ''].filter(Boolean).join(' · '), { sz: 14, color: '595959' }), { before: 20, after: 60, line: 250 }));
    var eLines = (function () {
      if (Array.isArray(it.e) && it.e.length) return it.e;
      var t = s(it.story || it.summary || it.note || '');
      if (!t) return [];
      return t.split(/(?<=[.!?。])\s+/).filter(Boolean).slice(0, 3);
    })();
    if (eLines.length) b.push(wp(wr('1분 해설', { b: 1, sz: 16, color: '7A5420' }), { after: 25, line: 270, keep: 1 }));
    eLines.forEach(function (t, i) {
      b.push(wp(wr((i + 1) + '. ' + cut(t, 320), { sz: 17 }), { left: 140, after: 25, line: 282 }));
    });
    if (it.reading || it.original) {
      b.push(wp(wr('원문(판독)', { b: 1, sz: 16, color: '7A5420' }), { before: 110, after: 25, line: 270, keep: 1 }));
      b.push(wp(wr(cut(it.reading || it.original, 700), { sz: 17 }), { shade: 'FAF6EC', left: 140, after: 40, line: 290 }));
    }
    if (it.translation) {
      b.push(wp(wr('번역', { b: 1, sz: 16, color: '7A5420' }), { before: 70, after: 25, line: 270, keep: 1 }));
      b.push(wp(wr(cut(it.translation, 800), { sz: 16 }), { left: 140, after: 40, line: 280 }));
    }
    if (it.note) {
      b.push(wp(wr('해제', { b: 1, sz: 16, color: '7A5420' }), { before: 70, after: 25, line: 270, keep: 1 }));
      b.push(wp(wr(cut(it.note, 700), { sz: 16, color: '404040' }), { left: 140, after: 40, line: 278 }));
    }
    b.push(wp(wr('바로 보기  ', { b: 1, sz: 13, color: '808080' }) + wr('archive-tools-web.archives.ai.kr/presentation/studio.html?id=' + encodeURIComponent(id), { sz: 13, color: '808080' }), { left: 140, after: 40, line: 240 }));

    // 3. 과정안
    b.push(wsec('3. 50분 교수·학습 과정안', true));
    b.push(wsub('3.1 시간 배분'));
    b.push(wtbl([
      [hcell('단계'), hcell('시간'), hcell('활동'), hcell('자료')],
      [{ text: '도입', sz: 15, align: 'center' }, { text: '5분', sz: 15, align: 'center' }, { text: '1분 해설 함께 듣기 · 오늘의 질문', sz: 15 }, { text: '체험실 · 카드', sz: 15 }],
      [{ text: '전개 ①', sz: 15, align: 'center' }, { text: '10분', sz: 15, align: 'center' }, { text: '문서 정보 확인 · 원문 훑어 읽기', sz: 15 }, { text: '카드 · 원문 이미지', sz: 15 }],
      [{ text: '전개 ②', sz: 15, align: 'center' }, { text: '15분', sz: 15, align: 'center' }, { text: '판독·번역 대조 · 어휘 3개 찾기', sz: 15 }, { text: '5장 어휘 표', sz: 15 }],
      [{ text: '전개 ③', sz: 15, align: 'center' }, { text: '10분', sz: 15, align: 'center' }, { text: '빈칸(□) 추정 2자리 · 근거 토론', sz: 15 }, { text: '체험실 퀴즈', sz: 15 }],
      [{ text: '정리', sz: 15, align: 'center' }, { text: '10분', sz: 15, align: 'center' }, { text: '3-2-1 정리 · 형성평가 · 차시 예고', sz: 15 }, { text: '활동지', sz: 15 }]
    ], [1100, 900, 5300, 2338]));

    b.push(wsub('3.2 과정안 — 단계 · 시간 · 교수·학습 활동 · 학생 발문 · 자료·유의점'));
    var rows = [[hcell('단계(시간)'), hcell('교수·학습 활동'), hcell('학생 활동 · 발문'), hcell('자료 · 유의점')]];
    rows.push([
      { text: '도입\n(5분)', b: 1, sz: 14, align: 'center' },
      { text: '① 카드의 1분 해설 세 문장을 교사가 소리 내어 읽는다.\n② 질문: “이 종이는 누가, 왜 썼을까?”\n③ 학습 목표 3가지를 판서한다.', sz: 14 },
      { text: '· 해설을 듣고 궁금한 낱말 하나를 적는다.\n· 발문: “이 문서에 도장이 찍혀 있다면 왜 찍었을까?”', sz: 14 },
      { text: '체험실 · 카드\n유의: 원문의 □를 먼저 알린다.', sz: 13 }
    ]);
    rows.push([
      { text: '전개 ①\n(10분)', b: 1, sz: 14, align: 'center' },
      { text: '① 문서 정보(연대·유형·소장처·발신자·받는 사람·목적)를 카드에서 확인한다.\n② 원문 이미지를 띄우고, 판독문과 줄을 맞추어 훑어 읽는다.\n③ 모양이 눈에 띄는 글자(큰 글자·도장·여백)를 찾게 한다.', sz: 14 },
      { text: '· 카드에서 정보를 찾아 표로 옮겨 적는다.\n· 발문: “가장 큰 글자는 무엇이며 왜 클까?”\n· 발문: “여백이 넓은 까닭은 무엇일까?”', sz: 14 },
      { text: '원문 이미지 · 카드\n유의: 판독문은 초안임을 알린다.', sz: 13 }
    ]);
    rows.push([
      { text: '전개 ②\n(15분)', b: 1, sz: 14, align: 'center' },
      { text: '① 판독문과 번역을 나란히 놓고, 같은 내용을 가리키는 부분을 선으로 잇게 한다.\n② 어휘 3개를 골라 5장 표에 뜻과 원문 구절을 적게 한다.\n③ “번역과 내 풀이가 다르면?”을 모둠에서 토론한다.', sz: 14 },
      { text: '· 판독문과 번역을 대조하며 어휘를 찾는다.\n· 발문: “이 낱말을 지금 말로 바꾸면?”\n· 발문: “번역자가 이렇게 옮긴 근거는 어디에 있을까?”', sz: 14 },
      { text: '5장 어휘 표\n유의: 근거 없는 의역은 인정하지 않는다.', sz: 13 }
    ]);
    rows.push([
      { text: '전개 ③\n(10분)', b: 1, sz: 14, align: 'center' },
      { text: '① 체험실에서 이 문서의 빈칸(□) 2자리를 연다.\n② 후보·신뢰도·근거(①~⑩)를 함께 읽는다.\n③ 1순위 후보를 그대로 쓸지, “모른다”로 남길지 모둠이 정하고 이유를 말한다.', sz: 14 },
      { text: '· 후보 카드를 읽고 근거의 세기를 따진다.\n· 발문: “신뢰도가 높다는 것은 확정이라는 뜻인가?”\n· 발문: “근거가 약한 자리는 어떻게 남겨야 할까?”', sz: 14 },
      { text: '체험실 퀴즈\n유의: 확정과 가설을 구분한다.', sz: 13 }
    ]);
    rows.push([
      { text: '정리\n(10분)', b: 1, sz: 14, align: 'center' },
      { text: '① 3-2-1 정리: 사실 3 · 어휘 2 · 질문 1.\n② 형성평가 3문항(6.2) 자기 채점.\n③ 차시 예고: 같은 시대의 다른 문서와 견주기.', sz: 14 },
      { text: '· 활동지에 3-2-1을 적는다.\n· 틀린 문항은 카드로 돌아가 근거를 다시 찾는다.', sz: 14 },
      { text: '활동지\n유의: 연호와 서기 혼동을 확인한다.', sz: 13 }
    ]);
    b.push(wtbl(rows, [1050, 3400, 3300, 1888]));

    // 4. 빈칸 활동
    b.push(wsec('4. 빈칸(□) 추정 활동 — 근거를 읽는 연습', true));
    if (blanks.length) {
      b.push(wp(wr('이 문서에서 읽을 수 없는 자리입니다. 후보는 정답이 아니라 근거를 붙인 가설입니다. 학생에게는 “왜 이 글자를 1순위로 두었는가”를 먼저 읽게 하고, 근거가 약하면 “모른다”로 남기게 하세요.', { sz: 15, color: '505050' }), { after: 80, line: 250 }));
      var brows = [[hcell('자리'), hcell('문맥(앞뒤)'), hcell('1순위 후보'), hcell('신뢰도'), hcell('근거'), hcell('판단')]];
      blanks.forEach(function (x, i) {
        var c1 = (x.cands || [])[0] || {};
        var reasons = (c1.reasons || []).slice(0, 2).join(' · ');
        brows.push([
          { text: String(i + 1), sz: 14, align: 'center' },
          { text: cut(x.ctx || x.where || '', 70), sz: 13 },
          { text: (c1.ch || '—') + (c1.level ? ' (' + c1.level + ')' : ''), b: 1, sz: 15, align: 'center' },
          { text: c1.score != null ? String(c1.score) : '—', sz: 13, align: 'center' },
          { text: cut(reasons || (x.none || '근거 없음'), 110), sz: 12 },
          { text: '확정 / 보류', sz: 12, align: 'center' }
        ]);
      });
      b.push(wtbl(brows, [500, 2350, 1200, 750, 3800, 1038]));
      b.push(wp(wr('판단 칸은 모둠 토론 뒤에 적게 합니다. 신뢰도가 낮거나 근거가 서로 어긋나면 ‘보류’로 남기는 것이 바른 답입니다. 원문 이미지와 사람의 대조 없이 후보를 원문에 덮어쓰지 않습니다.', { sz: 14, color: '595959' }), { before: 60, line: 250 }));
    } else {
      b.push(wp(wr('이 문서에는 지금 불러온 빈칸(□) 후보가 없습니다. 체험실에서 문서를 열면 서버가 실시간으로 후보를 계산합니다. 대신 판독문에서 읽기 어려운 글자를 골라 “무엇으로 보이는가 · 무엇을 근거로 그렇게 보는가”를 모둠에서 말해 보게 하세요.', { sz: 16, color: '595959' }), { line: 275 }));
    }

    // 5. 어휘
    b.push(wsec('5. 어휘 풀이 — 원문 구절과 함께', true));
    if (terms.length) {
      var trows = [[hcell('용어'), hcell('한자'), hcell('종류'), hcell('쉬운 풀이'), hcell('원문에 나온 구절')]];
      terms.forEach(function (t) {
        trows.push([
          { text: t.term, b: 1, sz: 15 },
          { text: t.hanja || '', sz: 14, align: 'center' },
          { text: t.kind || '', sz: 13, align: 'center' },
          { text: cut(t.easy, 160), sz: 14 },
          { text: cut(t.where, 60), sz: 13 }
        ]);
      });
      b.push(wtbl(trows, [1200, 1250, 900, 3700, 2588]));
      if (g.summary) b.push(wp(wr(cut(g.summary, 400), { sz: 14, color: '595959' }), { before: 70, line: 255 }));
    } else {
      b.push(wp(wr('이 문서의 어휘 풀이는 준비되지 않았습니다. 판독문에서 모르는 말을 골라 국어사전과 대조해 보세요.', { sz: 16, color: '595959' }), { line: 275 }));
    }

    // 6. 발문
    b.push(wsec('6. 학생 발문과 모범 답안', true));
    var hasQ = e.quiz && e.quiz.question;
    if (hasQ) {
      b.push(wsub('6.1 4지선다 퀴즈 — 정답과 모범 답안'));
      b.push(wp(wr(e.quiz.question, { sz: 18 }), { after: 40, line: 282 }));
      (e.quiz.options || []).forEach(function (op, oi) { b.push(wp(wr(OPT[oi] + ' ' + op, { sz: 16 }), { left: 260, after: 15, line: 262 })); });
      var ans = e.quiz.answer || 0;
      b.push(wp(wr('정답  ' + (OPT[ans - 1] || '') + '  ' + ((e.quiz.options || [])[ans - 1] || ''), { b: 1, sz: 17, color: '1F4E79' }), { before: 40, after: 30, line: 270, shade: 'EAF1F7', left: 100 }));
      if (e.quiz.explanation) b.push(wp(wr('모범 답안  ', { b: 1, sz: 15, color: '7A5420' }) + wr(e.quiz.explanation, { sz: 16 }), { left: 100, after: 40, line: 280 }));
    }
    if (e.teacher_hook && e.teacher_hook.question) {
      b.push(wsub('6.2 수업 도입 발문 — 기대 답안'));
      b.push(wp(wr(e.teacher_hook.question, { sz: 17 }), { after: 30, line: 280, left: 100 }));
      if (e.teacher_hook.context) b.push(wp(wr('문맥·기대 답안  ', { b: 1, sz: 15, color: '7A5420' }) + wr(e.teacher_hook.context, { sz: 15 }), { left: 100, after: 40, line: 272 }));
    }
    if (it.reading || it.original) {
      b.push(wsub('6.3 원문 구절로 답하는 질문'));
      b.push(bullets([
        '이 문서에서 날짜를 적은 자리를 찾아 그대로 읽어 보시오. — 정답: 판독문의 날짜 구절을 그대로 옮기면 된다.',
        '받는 사람과 보내는 사람은 각각 누구인가? — 정답: 판독문·해제에서 확인되는 이름과 관직을 함께 적는다.',
        '이 문서에 도장(관인)이 찍혔다면 그 까닭은 무엇인가? — 정답 예시: 나라나 관청이 확인했다는 표시로, 문서의 효력을 보이기 위해서다.'
      ], { sz: 16, after: 35 }));
    }
    b.push(wp(wr('모범 답안은 하나가 아닙니다. 학생이 원문 구절이나 카드의 정보를 근거로 들면 좋은 답이고, 근거 없이 단정하면 “원문으로 돌아가자”고 되돌립니다.', { sz: 15, color: '404040' }), { before: 60, line: 260, left: 100 }));

    // 7. 평가
    b.push(wsec('7. 평가와 기록', true));
    b.push(wsub('7.1 루브릭 (3수준)'));
    b.push(wtbl([
      [hcell('관점'), hcell('상'), hcell('중'), hcell('하')],
      [{ text: '원문 읽기', b: 1, sz: 15, align: 'center' }, { text: '문서 정보와 날짜 구절을 원문에서 정확히 짚는다.', sz: 14 }, { text: '문서 정보 일부를 짚는다.', sz: 14 }, { text: '카드의 해설만 옮긴다.', sz: 14 }],
      [{ text: '어휘·근거', b: 1, sz: 15, align: 'center' }, { text: '어휘 3개의 뜻을 원문 구절과 연결해 풀이한다.', sz: 14 }, { text: '어휘 2개를 풀이한다.', sz: 14 }, { text: '어휘 1개 이하, 구절 없이 뜻만 쓴다.', sz: 14 }],
      [{ text: '빈칸·태도', b: 1, sz: 15, align: 'center' }, { text: '후보의 근거를 따져 확정과 보류를 구분한다.', sz: 14 }, { text: '후보를 읽고 이유를 한 줄 쓴다.', sz: 14 }, { text: '1순위를 정답으로 받아들인다.', sz: 14 }]
    ], [1400, 3000, 2600, 2638]));

    b.push(wsub('7.2 형성평가 3문항 (정리 10분)'));
    b.push(wp(wr('1. 이 문서의 연대를 쓰고, 그 연대를 어떻게 알았는지 한 줄로 쓰시오.', { sz: 16 }), { before: 70, after: 25, line: 272, left: 60 }));
    b.push(wp(wr('정답 예시 — 카드의 연대와 원문 날짜 구절을 함께 근거로 든다.', { sz: 14, color: '1F4E79' }), { left: 260, after: 35, line: 255 }));
    b.push(wp(wr('2. 판독문에서 어휘 하나를 골라, 원문 구절과 함께 뜻을 쓰시오.', { sz: 16 }), { before: 50, after: 25, line: 272, left: 60 }));
    b.push(wp(wr('정답 예시 — 5장 어휘 표에서 원문 구절이 정확한 것.', { sz: 14, color: '1F4E79' }), { left: 260, after: 35, line: 255 }));
    b.push(wp(wr('3. 빈칸 후보를 ‘확정’으로 쓰면 안 되는 까닭을 쓰시오.', { sz: 16 }), { before: 50, after: 25, line: 272, left: 60 }));
    b.push(wp(wr('정답 예시 — 후보는 근거와 신뢰도를 붙인 가설이고, 원문 이미지·사람 대조 전이므로 확정으로 쓰면 원문을 왜곡한다.', { sz: 14, color: '1F4E79' }), { left: 260, after: 35, line: 255 }));

    b.push(wsub('7.3 수행 과제'));
    b.push(wp(wr('같은 시대의 문서 한 장을 골라, 오늘 만든 카드와 같은 형식으로 카드 1장을 만든다. ① 1분 해설 세 문장 ② 어휘 1개와 원문 구절 ③ 친구에게 던질 질문. 개인정보는 가린다.', { sz: 16 }), { left: 100, line: 280 }));

    b.push(sourceFoot(D, '이 지도안은 ' + id + ' 한 건의 운영 서버 응답과 「고문서 한 장」 큐레이션(어휘 ' + terms.length + '개 · 빈칸 ' + blanks.length + '자리)으로 만들었습니다.'));

    return {
      xml: docXml('교사용 수업 지도안 — ' + cut(name, 50) + ' (' + id + ')', b.join(''), { desc: 'archive-tools 고문서 한 장 교사용 수업 지도안 · ' + D.ko }),
      filename: ('고문서한장_교사용수업지도안_' + id.replace(/[^0-9A-Za-z]/g, '') + '_' + D.ymd + '.doc').replace(/[\\/:*?"<>|]/g, ''),
      title: '교사용 수업 지도안 — ' + cut(name, 50) + ' (' + id + ')',
      cards: 1, terms: terms.length, quizzes: hasQ ? 1 : 0, minutes: 50
    };
  }

  return {
    VERSION: VERSION,
    buildCourse: buildCourse,
    buildItem: buildItem,
    pickCards: pickCards,
    _docXml: docXml,
    _xesc: xesc
  };
});
