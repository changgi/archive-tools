/*!
 * student-report.js — 「고문서 탐구 활동 요약서 · 수료증」 · 「즐겨찾기 문헌 묶음 요약서」 (.doc)
 * archive-tools presentation · A4 WordprocessingML 2003 · UTF-8 BOM · 브라우저 로컬 생성(서버 전송 0)
 *
 * 만드는 것
 *   buildQuizReport({results, student, seconds, mode, live, total, link, date})
 *     → 1분 체험실 빈칸 추론 퀴즈를 끝낸 사람의 「탐구 활동 수료증(A4 1쪽) + 활동 요약서(A4 1쪽)」
 *       선택 문헌 8건 · 맞힌 빈칸 수 · 문항별 내 답과 AI 1순위 · 근거 사유 · 다시 볼 문항 · 성찰 칸
 *   buildFavReport({docs, date, link, source})
 *     → 도슨트 전시관에서 ★로 모은 문헌 묶음의 「비교표 + 문헌별 카드 + 같은 점과 다른 점」
 *
 * 두 함수 모두 DOM·네트워크를 쓰지 않는다. 이미 화면에 불러온 값만 받아 문자열을 돌려주므로,
 * 파일 만들기(Blob)와 내려받기는 부르는 쪽이 맡는다(브라우저 window.ArchiveStudentReport,
 * Node require()). BOM은 withBom() 한 곳에서만 붙인다.
 *
 * 개인정보: 성명·소속은 수료증에 인쇄하기 위해 넘겨받은 값만 쓰고, 파일 밖으로 보내지 않는다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ArchiveStudentReport = factory();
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
  function hms(sec) {
    sec = Math.max(1, Math.round(sec || 0));
    var m = Math.floor(sec / 60), r = sec % 60;
    return m ? m + '분 ' + r + '초' : r + '초';
  }
  // 발급번호 꼬리 — 같은 활동이면 같은 값(결정적). 이름·답·문서를 섞어 4자리 36진수로.
  function serial(parts) {
    var h = 7;
    s(parts.join('|')).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) % 1679616; });
    return ('000' + h.toString(36).toUpperCase()).slice(-4);
  }
  function safeName(t) {
    return s(t).replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '').slice(0, 60);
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
    return '<w:r>' + rPr + (text === '' || text == null ? '' : '<w:t xml:space="preserve">' + xesc(text) + '</w:t>') + '</w:r>';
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
    var head = '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' +
      (o.shade ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.shade + '"/>' : '') +
      '<w:vAlign w:val="' + (o.valign || 'center') + '"/></w:tcPr>';
    // 이미 만든 문단 묶음(안쪽에 문단을 담는 칸)은 그대로 넣는다.
    if (o.xml) return head + o.xml + '</w:tc>';
    // 한 문단 안에 크기가 다른 글씨를 섞는 칸(수료증의 이름 칸)
    if (o.runs) {
      var runs = o.runs.map(function (r) { return wr(r.text, r); }).join('');
      return head + wp(runs, { align: o.align || 'center', after: 15, line: 300 }) + '</w:tc>';
    }
    var paras = Object.prototype.toString.call(c) === '[object Array]' ? c : [c];
    var h = head;
    if (!paras.length) paras = [''];
    // 여러 줄은 문단으로 나눈다(워드의 w:t 안 \n은 줄바꿈이 되지 않는다).
    paras.forEach(function (t) {
      String(t == null ? '' : t).split('\n').forEach(function (one) {
        h += wp(wr(one, { b: o.b, sz: o.sz || 17, color: o.color }), { align: o.align, after: 15, line: 250 });
      });
    });
    return h + '</w:tc>';
  }
  function wtbl(rows, widths, o) {
    o = o || {};
    var total = 0;
    widths.forEach(function (w) { total += w; });
    var edge = o.edge || 'single', esz = o.esz || 4, ecol = o.ecol || '595959';
    var h = '<w:tbl><w:tblPr><w:tblW w:w="' + total + '" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>' +
      ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (x) {
        return '<w:' + x + ' w:val="' + edge + '" w:sz="' + esz + '" w:space="0" w:color="' + ecol + '"/>';
      }).join('') +
      '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
      widths.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>';
    rows.forEach(function (r) {
      h += '<w:tr>';
      for (var i = 0; i < widths.length; i++) {
        var c = r[i];
        if (c === undefined || c === null) { h += wcell('', widths[i]); continue; }
        if (typeof c === 'object' && (c.text !== undefined || c.xml !== undefined || c.runs !== undefined || c.shade || c.b)) h += wcell(c.text === undefined ? '' : c.text, widths[i], c);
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
    return wp(wr(text, { b: 1, sz: 23, color: '241D13' }),
      { before: 180, after: 55, line: 290, keep: 1, page: page ? 1 : 0, border: 'bottom', bcolor: 'C4964A', bsz: 8 });
  }
  function wsub(text) {
    return wp(wr(text, { b: 1, sz: 18, color: '5B4622' }), { before: 150, after: 45, line: 275, keep: 1 });
  }
  function blank(after) { return wp(wr('', { sz: 10 }), { line: 240, after: after == null ? 40 : after }); }
  function noteBox(paras, fill) {
    var out = [];
    paras.forEach(function (p, i) {
      out.push(wp(wr(p, { sz: 14, color: '43382A' }), {
        shade: fill || 'F7F3EA', left: 140, after: i === paras.length - 1 ? 90 : 30, line: 250
      }));
    });
    return out.join('');
  }
  function bullets(items, o) {
    o = o || {};
    return items.map(function (t) {
      return wp(wr('·  ', { sz: o.sz || 16, b: 1, color: '7A5420' }) + wr(t, { sz: o.sz || 16 }), {
        left: o.left == null ? 240 : o.left, hanging: 150, after: o.after == null ? 35 : o.after, line: o.line || 265
      });
    }).join('');
  }
  function writingLine(n) {
    var out = [];
    for (var i = 0; i < (n || 1); i++) {
      out.push(wp(wr('', { sz: 17 }), { border: 'bottom', bcolor: 'A6A6A6', left: 120, after: 140, line: 280 }));
    }
    return out.join('');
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
  function withBom(xml) { return '\ufeff' + s(xml); }

  function footNote(dateKo, hm, extra) {
    var out = [];
    out.push(wp(wr('', { sz: 12 }), { border: 'top', bcolor: '808080', before: 200, after: 45 }));
    if (extra) out.push(wp(wr(extra, { sz: 12, color: '595959' }), { line: 220, after: 20 }));
    out.push(wp(wr('출처 · 고문서 원문 이미지: 한국학중앙연구원 한국고문서자료관 소장·제공(이미지 재사용은 소장처 동의 필요). 판독·번역·해제는 「고문서 한 장」 큐레이션, 빈칸 후보는 archive-tools 운영 서버 curation_lacuna(v1.7.0)의 응답입니다. 사람이 원문과 대조하기 전이므로 인용·전시·간행 전에 원문 이미지 검토가 필요하고, 원문의 □는 훼손된 글자로 추정해 채우지 않았습니다.', { sz: 12, color: '595959' }), { line: 215, after: 18 }));
    out.push(wp(wr('이 파일은 브라우저 안에서 만들어졌습니다(서버로 보낸 내용 0B) · archive-tools-web.archives.ai.kr/presentation/ · 엮은이 Song Chang-gi · ' + dateKo + ' ' + hm + ' KST · 요약서 v' + VERSION, { sz: 12, color: '808080' }), { line: 215 }));
    return out.join('');
  }

  // ══════════════════════════════════════════════════════════════════════
  //  1) 빈칸 추론 퀴즈 — 「탐구 활동 수료증」 + 「활동 요약서」 (A4 2쪽)
  // ══════════════════════════════════════════════════════════════════════
  function levelCount(res, lv) {
    return res.filter(function (r) { return s(r.level) === lv; }).length;
  }
  function verdictTxt(v) { return v === 'ok' ? '정답' : v === 'part' ? '부분 정답' : '오답'; }

  function buildQuizReport(o) {
    o = o || {};
    var res = (o.results || []).slice(0, 20);
    var D = dateParts(o.date);
    var st = o.student || {};
    var name = cut(st.name, 24) || '이름 미기재';
    var org = cut(st.org, 36);
    var total = o.total || res.length || 8;
    var ok = 0, part = 0, no = 0;
    res.forEach(function (r) {
      if (r.verdict === 'ok') ok++; else if (r.verdict === 'part') part++; else no++;
    });
    var score = ok * 100 + part * 50, max = total * 100;
    var acc = Math.round((ok + part * 0.5) / (total || 1) * 100);
    var secTxt = hms(o.seconds);
    var live = Math.min(o.live || 0, total);
    var ids = res.map(function (r) { return s(r.id); });
    var years = res.map(function (r) { return parseInt((s(r.meta).match(/(1[4-9]\d\d|20\d\d)/) || [])[0], 10) || 0; }).filter(Boolean);
    var holders = uniq(res.map(function (r) { return s(r.meta).split('·').slice(2).join('·').trim(); }).filter(Boolean));
    var noNum = '고문서한장-탐구-' + D.ymd + '-' + serial([name, ids.join(','), res.map(function (r) { return r.pick; }).join(',')]);
    var msg = ok === total
      ? '문항 전부를 AI 1순위와 같은 결론에 닿게 풀었습니다. 근거의 무게까지 함께 읽었는지 3장의 근거 사유를 다시 보세요.'
      : acc >= 75 ? '탐구를 충실히 마쳤습니다. 틀린 문항의 근거만 다시 보면 충분합니다.'
        : acc >= 50 ? '절반을 넘겼습니다. 3장의 근거 사유에서 “왜 그 글자인지”를 확인해 보세요.'
          : '괜찮습니다. 3장의 근거 사유가 그대로 오늘의 복습입니다. 같은 자리를 다시 풀어 보세요.';
    var b = [];

    // ── 1쪽 · 수료증 ──
    b.push(wp(wr('「고문서 한 장」 · archive-tools · 1분 체험실', { sz: 15, color: '7A6A50' }), { align: 'center', after: 40, line: 230 }));
    b.push(wp(wr('고 문 서 탐 구 활 동  수 료 증', { b: 1, sz: 36, color: '241D13' }), { align: 'center', after: 20, line: 340 }));
    b.push(wp(wr('빈칸(□) 추론 퀴즈 — 내가 먼저 맞혀 보기', { b: 1, sz: 21, color: '7A5420' }), { align: 'center', after: 40, line: 280 }));
    b.push(wp(wr('제 ' + noNum + ' 호', { sz: 13, color: '808080' }), { align: 'center', after: 130, line: 220 }));

    var frames = [];
    frames.push(wp(wr('성명', { b: 1, sz: 15, color: '7A5420' }), { align: 'center', after: 20, line: 260 }));
    frames.push(wp(wr(name, { b: 1, sz: 30, color: '1B1409' }), { align: 'center', after: 6, line: 360 }));
    if (org) frames.push(wp(wr(org, { sz: 15, color: '595959' }), { align: 'center', after: 20, line: 230 }));
    frames.push(wp(wr('', { sz: 10 }), { border: 'bottom', bcolor: 'C4964A', after: 120, line: 200 }));
    b.push(wtbl([
      [{ text: '수 료 증', b: 1, sz: 18, align: 'center', shade: 'EFE6D2', color: '5B4622' }, { text: '고문서 탐구 활동 · 빈칸(□) 추론', b: 1, sz: 14, align: 'center', shade: 'EFE6D2', color: '5B4622' }],
      [hcell('성명', { sz: 15, shade: 'FBF7EE' }), { runs: [{ text: name, sz: 29, b: 1, color: '1B1409' }], shade: 'FBF7EE' }],
      [hcell('소속·학년', { sz: 15, shade: 'FBF7EE' }), { text: org || '(기재하지 않음)', sz: 15, align: 'center', shade: 'FBF7EE' }],
      [hcell('활동', { sz: 15, shade: 'FBF7EE' }), { text: '「고문서 한 장」 빈칸 추론 퀴즈 · 4지선다/직접 입력 ' + total + '문항', sz: 15, shade: 'FBF7EE' }],
      [hcell('탐구 문헌', { sz: 15, shade: 'FBF7EE' }), { text: ids.join(' · ') + (years.length ? '  (' + Math.min.apply(null, years) + '–' + Math.max.apply(null, years) + '년)' : ''), sz: 13, shade: 'FBF7EE' }],
      [hcell('성적', { sz: 15, shade: 'FBF7EE' }), { text: '맞힌 빈칸 ' + ok + ' / ' + total + '  (정답 ' + ok + ' · 부분 정답 ' + part + ' · 오답 ' + no + ')   |   점수 ' + score + ' / ' + max + '점   |   정답률 ' + acc + '%', sz: 15, b: 1, color: '1F4E79', shade: 'FBF7EE' }],
      [hcell('서버 대조', { sz: 15, shade: 'FBF7EE' }), { text: '운영 서버 curation_lacuna v1.7.0 실호출 ' + live + '/' + total + '건의 1순위 후보와 대조', sz: 14, shade: 'FBF7EE' }],
      [hcell('일시', { sz: 15, shade: 'FBF7EE' }), { text: D.ko + ' ' + D.hm + ' KST  ·  소요 ' + secTxt, sz: 14, align: 'center', shade: 'FBF7EE' }]
    ], [1350, 7888], { edge: 'double', esz: 12, ecol: 'C4964A' }));
    b.push(blank(70));
    b.push(wp(wr('위 사람은 「고문서 한 장」 1분 체험실에서 고문서 ' + total + '건의 빈칸(□)을 먼저 맞혀 보고, 자기 답을 AI의 후보·근거·신뢰도와 대조하는 탐구 활동을 마쳤으므로 이 수료증을 드립니다.', { sz: 16 }), { align: 'center', left: 200, after: 100, line: 300 }));
    b.push(wp(wr(D.ko, { b: 1, sz: 18 }), { align: 'center', after: 24, line: 280 }));
    b.push(wp(wr('고문서 한 장 · archive-tools   엮은이  송창기', { b: 1, sz: 16, color: '5B4622' }), { align: 'center', after: 40, line: 260 }));
    b.push(blank(80));
    b.push(noteBox([
      '이 수료증은 학습 활동의 기록입니다. 정답은 사람이 미리 정한 값이 아니라, 그 자리에서 운영 서버가 계산한 1순위 후보이며, 2순위 이하는 “부분 정답(50점)”으로 셌습니다.',
      '빈칸 후보는 근거·신뢰도를 붙인 가설입니다. 원문 이미지와 사람의 대조 전에는 확정으로 인용·전시·간행하지 않습니다. 원문의 □는 지우거나 덮어쓰지 않았습니다.',
      '성명·소속은 이 수료증에 인쇄하려고 입력한 값이며, 이 기기의 브라우저(localStorage)에만 남습니다 — 서버로 보내지 않습니다.'
    ], 'F4EFE4'));

    // ── 2쪽 · 활동 요약서 ──
    b.push(wsec('1. 활동 요약'));
    b.push(wtbl([
      [hcell('문항'), { text: total + '문항 (4지선다 · 직접 입력)', sz: 15, align: 'center' }, hcell('점수'), { text: score + ' / ' + max + '점', sz: 15, align: 'center', b: 1 }],
      [hcell('정답'), { text: ok + ' (100점)', sz: 15, align: 'center' }, hcell('정답률'), { text: acc + '%', sz: 15, align: 'center', b: 1 }],
      [hcell('부분 정답'), { text: part + ' (50점)', sz: 15, align: 'center' }, hcell('오답'), { text: no + '', sz: 15, align: 'center' }],
      [hcell('소요 시간'), { text: secTxt, sz: 15, align: 'center' }, hcell('서버 대조'), { text: 'LIVE ' + live + '/' + total, sz: 15, align: 'center' }],
      [hcell('신뢰도'), { text: '높음 ' + levelCount(res, '높음') + ' · 중간 ' + levelCount(res, '중간') + ' · 낮음 ' + levelCount(res, '낮음'), sz: 15, align: 'center' }, hcell('연대'), { text: years.length ? Math.min.apply(null, years) + '–' + Math.max.apply(null, years) + '년' : '연대 미상', sz: 15, align: 'center' }],
      [hcell('소장처'), { text: holders.length + '곳', sz: 15, align: 'center' }, hcell('발급번호'), { text: noNum, sz: 13, align: 'center' }]
    ], [1150, 3669, 1150, 3669]));
    b.push(wp(wr(msg, { sz: 16, color: '241D13' }), { before: 90, after: 40, line: 280, left: 100 }));

    b.push(wsec('2. 탐구 문헌과 문항별 결과', true));
    b.push(wp(wr('맞힌 빈칸 수는 “정답”으로 센 문항입니다. 부분 정답은 AI가 2순위 이하로 둔 후보를 고른 경우이며, 틀린 답은 아니지만 근거의 무게가 1순위보다 가볍습니다.', { sz: 13, color: '595959' }), { after: 55, line: 235 }));
    var rows = [[hcell('#', { sz: 14 }), hcell('탐구 문헌 (자료ID · 연대 · 유형)', { sz: 14 }), hcell('내 답', { sz: 14 }), hcell('AI 1순위', { sz: 14 }), hcell('판정 · 신뢰도', { sz: 14 }), hcell('근거 사유 (요약)', { sz: 14 })]];
    res.forEach(function (r, i) {
      var why = (r.why && r.why.length ? r.why.join(' · ') : '') || (r.verdict === 'ok' ? 'AI 1순위와 같은 결론' : '근거 확인 필요');
      var vd = verdictTxt(r.verdict);
      rows.push([
        { text: String(i + 1), sz: 13, align: 'center' },
        { text: cut(r.title, 26) + '\n' + s(r.id) + (r.meta ? ' · ' + cut(r.meta, 24) : ''), sz: 14 },
        { text: cut(r.pick, 8), sz: 16, align: 'center', b: 1 },
        { text: cut(r.ans, 8), sz: 16, align: 'center', b: 1, color: '1F4E79' },
        { text: vd + '\n' + s(r.level) + ' ' + s(r.score), sz: 12, align: 'center', b: 1, color: r.verdict === 'ok' ? '1F6B3A' : r.verdict === 'part' ? '8A5A00' : '8A2020' },
        { text: cut(why, 72), sz: 13 }
      ]);
    });
    b.push(wtbl(rows, [380, 3180, 580, 640, 1000, 3558]));

    b.push(wsec('3. 다시 볼 문항 — 근거 사유'));
    var back = res.filter(function (r) { return r.verdict !== 'ok'; }).slice(0, 2);
    if (back.length) {
      b.push(wp(wr('아래 문항은 1순위와 다른 글자를 골랐거나 2순위를 골랐습니다. 원문 이미지에서 필획을 보고 같은 자리를 다시 풀어 보세요.' + (no + part > back.length ? ' 나머지 문항의 근거는 2장 표에 있습니다.' : ''), { sz: 13, color: '595959' }), { after: 40, line: 230 }));
      back.forEach(function (r) {
        b.push(wp(wr(r.id + '  ' + cut(r.title, 40) + '  ', { b: 1, sz: 14, color: '5B4622' }) + wr('내 답 ', { sz: 13 }) + wr(cut(r.pick, 10), { sz: 13, b: 1, color: '8A2020' }) + wr(' → AI 1순위 ', { sz: 13 }) + wr(s(r.ans), { sz: 14, b: 1, color: '1F4E79' }) + wr('  (' + verdictTxt(r.verdict) + ' · 신뢰도 ' + s(r.level) + ' ' + s(r.score) + ')', { sz: 12, color: '595959' }), { before: 55, after: 18, line: 250, keep: 1 }));
        var why = (r.why && r.why.length ? r.why.join(' ') : '');
        if (why) b.push(wp(wr('근거  ', { b: 1, sz: 12, color: '7A5420' }) + wr(cut(why, 210), { sz: 12 }), { left: 130, after: 18, line: 235 }));
      });
      b.push(wp(wr('다시 풀기  archive-tools-web.archives.ai.kr/presentation/studio.html?quiz=1   ·   근거 채널 ② 날짜·관직 정형 · ④ 코퍼스 교차 · ⑦ 문서 내부 대조 · ⑩ 국역·해제 대조', { sz: 12, color: '808080' }), { left: 130, before: 30, after: 30, line: 225 }));
    } else {
      b.push(wp(wr('문항 전부를 AI 1순위와 같은 결론에 닿게 풀었습니다. 이제 근거를 읽는 연습으로 넘어가세요 — 2장 표의 “근거 사유”를 소리 내어 읽고, 그 근거가 원문 어디에 있는지 짚어 보면 됩니다.', { sz: 14 }), { left: 100, after: 40, line: 265 }));
    }
    b.push(wp(wr('내가 고른 근거 · 배운 점', { b: 1, sz: 16, color: '5B4622' }), { before: 130, after: 40, line: 270, keep: 1 }));
    b.push(writingLine(3));
    b.push(wp(wr('다음에 읽어 볼 문헌과 까닭', { b: 1, sz: 16, color: '5B4622' }), { before: 90, after: 40, line: 270, keep: 1 }));
    b.push(writingLine(2));
    b.push(footNote(D.ko, D.hm, '이 요약서는 1분 체험실 빈칸 추론 퀴즈 ' + total + '문항(탐구 문헌 ' + res.length + '건)의 응답으로 만들었습니다. 점수는 정답 100점 · 부분 정답 50점으로 계산했습니다.'));

    return {
      xml: docXml('고문서 탐구 활동 수료증 · 요약서 — ' + name, b.join(''), { desc: 'archive-tools 빈칸 추론 퀴즈 탐구 활동 수료증·요약서 · ' + D.ko }),
      filename: safeName('고문서한장_탐구활동요약서_수료증_' + (st.name ? cut(st.name, 12) : '학생') + '_' + D.ymd + '.doc'),
      title: '고문서 탐구 활동 수료증 — ' + name,
      ok: ok, part: part, no: no, total: total, score: score, max: max, acc: acc, seconds: secTxt, live: live, serial: noNum, docs: res.length
    };
  }

  // ══════════════════════════════════════════════════════════════════════
  //  2) 도슨트 전시관 ★ 즐겨찾기 — 「문헌 묶음 비교 요약서」
  // ══════════════════════════════════════════════════════════════════════
  function docMeta(d) {
    var m = d.dist || {};
    return {
      year: m.year || d.y || 0,
      type: m.type || d.ty || '유형 미상',
      holder: m.holder || d.holder || '소장처 미상'
    };
  }
  function buildFavReport(o) {
    o = o || {};
    var list = (o.docs || []).slice(0, 40);
    var D = dateParts(o.date);
    var b = [];
    var metas = list.map(docMeta);
    var years = metas.map(function (m) { return m.year; }).filter(Boolean);
    var holders = uniq(metas.map(function (m) { return m.holder; }));
    var types = uniq(metas.map(function (m) { return m.type; }));
    var eps = uniq(list.map(function (d) { return s(d.ep || (s(d.id).split('#')[0])); }));
    var terms = list.reduce(function (n, d) { return n + ((d.terms || []).length); }, 0);
    var span = years.length ? (Math.min.apply(null, years) + '–' + Math.max.apply(null, years) + '년') : '연대 미상';
    var epTxt = eps.join(' · ');

    b.push(wp(wr('「고문서 한 장」 · archive-tools · 도슨트 전시관', { sz: 15, color: '7A6A50' }), { align: 'center', after: 30, line: 230 }));
    b.push(wp(wr('고문서 즐겨찾기 문헌 묶음 요약서', { b: 1, sz: 30, color: '241D13' }), { align: 'center', after: 16, line: 320 }));
    b.push(wp(wr('★ 로 모은 문헌 ' + list.length + '건 — 한눈에 비교하고, 문헌별 해설을 그대로 인쇄합니다', { sz: 16, color: '7A5420' }), { align: 'center', after: 110, line: 260 }));

    b.push(wtbl([
      [hcell('문서번호'), { text: '고문서한장-즐겨찾기-' + D.ymd + '-' + serial(list.map(function (d) { return d.id; })), sz: 14 }, hcell('만든 날'), { text: D.ko + ' ' + D.hm + ' KST', sz: 14 }],
      [hcell('수록 문헌'), { text: list.length + '건 · 편 ' + eps.length + '건 · 어휘 ' + terms + '개', sz: 14 }, hcell('연대'), { text: span, sz: 14 }],
      [hcell('소장처'), { text: holders.length + '곳  (' + cut(holders.join(' · '), 60) + ')', sz: 14 }, hcell('문서유형'), { text: types.length + '종  (' + cut(types.join(' · '), 56) + ')', sz: 14 }],
      [hcell('묶음 출처'), { text: '도슨트 전시관 즐겨찾기(localStorage) — 이 브라우저에만 저장된 목록', sz: 13 }, hcell('발급'), { text: '고문서 한 장 · archive-tools · 엮은이 송창기', sz: 13 }]
    ], [1200, 3638, 1200, 3600]));

    // 1. 한눈에 비교
    b.push(wsec('1. 즐겨찾기 문헌 한눈에 — 비교표'));
    b.push(wp(wr('같은 줄에서 연대·유형·소장처를 견주어 보세요. 소장처가 같으면 같은 집안이 간직해 온 문서이고, 연대가 가까우면 같은 시대의 생활을 보여 줍니다.', { sz: 14, color: '595959' }), { after: 70, line: 240 }));
    var rows = [[hcell('#', { sz: 14 }), hcell('문헌', { sz: 14 }), hcell('연대', { sz: 14 }), hcell('유형', { sz: 14 }), hcell('소장처', { sz: 14 }), hcell('편', { sz: 14 }), hcell('어휘', { sz: 14 })]];
    list.forEach(function (d, i) {
      var m = metas[i];
      rows.push([
        { text: String(i + 1), sz: 13, align: 'center' },
        { text: cut(d.t || d.id, 34) + '\n' + s(d.id), sz: 12 },
        { text: m.year ? m.year + '년' : '미상', sz: 12, align: 'center' },
        { text: cut(m.type, 10), sz: 12, align: 'center' },
        { text: cut(m.holder, 20), sz: 12 },
        { text: cut(d.ep || '', 10), sz: 12, align: 'center' },
        { text: String((d.terms || []).length), sz: 12, align: 'center' }
      ]);
    });
    b.push(wtbl(rows, [420, 2960, 700, 900, 2360, 800, 1498]));

    // 2. 문헌별 카드
    b.push(wsec('2. 문헌별 카드 — 세 문장 해설 · 관람 포인트 · 질문', true));
    list.forEach(function (d, i) {
      var m = metas[i];
      if (i > 0 && i % 3 === 0) b.push(wp(wr('', { sz: 8 }), { page: 1, after: 0 }));
      b.push(wp(wr('카드 ' + (i + 1) + '  ' + cut(d.t || d.id, 60), { b: 1, sz: 17, color: '241D13' }), { before: 120, after: 20, line: 275, keep: 1 }));
      b.push(wp(wr([m.year ? m.year + '년' : '연대 미상', m.type, m.holder, d.ep ? '편 ' + d.ep : '', d.id].filter(Boolean).join(' · '), { sz: 12, color: '595959' }), { after: 40, line: 230 }));
      var e = (d.e || []).slice(0, 3);
      if (e.length) b.push(wp(wr('1분 해설  ', { b: 1, sz: 13, color: '7A5420' }) + wr(cut(e.join(' '), 460), { sz: 16 }), { left: 110, after: 35, line: 275 }));
      if (d.p) b.push(wp(wr('관람 포인트  ', { b: 1, sz: 13, color: '7A5420' }) + wr(cut(d.p, 280), { sz: 15 }), { left: 110, after: 30, line: 265 }));
      if (d.q) b.push(wp(wr('질문  ', { b: 1, sz: 13, color: '7A5420' }) + wr(cut(d.q, 220), { sz: 15 }), { left: 110, after: 30, line: 265 }));
      var tm = (d.terms || []).slice(0, 3);
      if (tm.length) {
        b.push(wp(wr('어휘  ', { b: 1, sz: 13, color: '7A5420' }) + wr(tm.map(function (t) {
          return t.term + (t.hanja ? '(' + t.hanja + ')' : '') + (t.easy ? ' — ' + cut(t.easy, 40) : '');
        }).join('  ·  '), { sz: 13 }), { left: 110, after: 30, line: 250 }));
      }
      b.push(wp(wr('바로 보기  ', { b: 1, sz: 12, color: '808080' }) + wr('archive-tools-web.archives.ai.kr/presentation/studio.html?id=' + encodeURIComponent(s(d.id)), { sz: 12, color: '808080' }), { left: 110, after: 60, line: 230 }));
    });

    // 3. 같은 점과 다른 점
    b.push(wsec('3. 같은 점과 다른 점 — 스스로 정리', true));
    var sameHolder = holders.length < list.length;
    var lines = [];
    lines.push('연대 — ' + (years.length ? span + '에 걸쳐 ' + years.length + '건의 연대가 확인됩니다. 가장 이른 문헌은 ' +
      cut((list[years.indexOf(Math.min.apply(null, years))] || {}).t || '', 30) + ', 가장 늦은 문헌은 ' +
      cut((list[years.indexOf(Math.max.apply(null, years))] || {}).t || '', 30) + '입니다.' : '연대가 확인된 문헌이 없습니다.'));
    lines.push('소장처 — ' + holders.length + '곳입니다.' + (sameHolder ? ' 같은 소장처의 문헌이 함께 있으니, 한 집안이 어떤 문서를 남겼는지 견주어 보세요.' : ' 서로 다른 집안·기관의 문서이므로, 같은 시대라도 남긴 기록이 어떻게 다른지 견주어 보세요.'));
    lines.push('유형 — ' + types.length + '가지(' + cut(types.join(' · '), 80) + ')입니다. 임명·청원·계약처럼 문서의 목적이 다르면 남는 정보도 다릅니다.');
    lines.push('편 — ' + eps.length + '편에 걸쳐 있습니다. 같은 편의 문헌은 한 사람·한 집안의 이야기로 이어집니다.');
    b.push(bullets(lines, { sz: 15, after: 45 }));
    b.push(wp(wr('내가 찾은 공통점과 차이점', { b: 1, sz: 16, color: '5B4622' }), { before: 120, after: 40, line: 270, keep: 1 }));
    b.push(writingLine(3));
    b.push(wp(wr('이 묶음으로 더 알아보고 싶은 것', { b: 1, sz: 16, color: '5B4622' }), { before: 80, after: 40, line: 270, keep: 1 }));
    b.push(writingLine(2));
    b.push(footNote(D.ko, D.hm, '이 요약서는 도슨트 전시관에서 ★로 모은 문헌 ' + list.length + '건(편 ' + eps.length + '건)의 해설·관람 포인트·질문·어휘와 분포 데이터로 만들었습니다.'));

    return {
      xml: docXml('고문서 즐겨찾기 문헌 묶음 요약서 — ' + list.length + '건', b.join(''), { desc: 'archive-tools 도슨트 전시관 즐겨찾기 문헌 요약서 · ' + D.ko }),
      filename: safeName('고문서한장_즐겨찾기문헌요약서_' + list.length + '건_' + D.ymd + '.doc'),
      title: '고문서 즐겨찾기 문헌 묶음 요약서 — ' + list.length + '건',
      docs: list.length, episodes: eps.length, holders: holders.length, types: types.length, terms: terms
    };
  }

  // ── 브라우저에서 바로 내려받기 (페이지가 쓰는 작은 도우미) ──────────────
  function saveDoc(res, win) {
    win = win || (typeof window !== 'undefined' ? window : null);
    if (!win || !res) return false;
    var doc = win.document;
    var blob = new win.Blob([withBom(res.xml)], { type: 'application/msword;charset=utf-8' });
    var url = win.URL.createObjectURL(blob);
    var a = doc.createElement('a');
    a.href = url; a.download = res.filename;
    doc.body.appendChild(a); a.click();
    win.setTimeout(function () { try { win.URL.revokeObjectURL(url); } catch (e) {} if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
    return true;
  }

  return {
    VERSION: VERSION,
    buildQuizReport: buildQuizReport,
    buildFavReport: buildFavReport,
    saveDoc: saveDoc,
    withBom: withBom,
    _docXml: docXml,
    _xesc: xesc
  };
});
