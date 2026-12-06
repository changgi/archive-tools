/* research-package.js — 「고문서 한 장」 통합 연구 패키지(.zip) 생성기
 *
 *   한의 클릭으로 다섯 파일을 브라우저 안에서 묶어 내려받습니다.
 *     00-안내.txt            읽는 순서·파일 설명·출처·라이선스 (한/영)
 *     01-고문서-인용목록.csv  UTF-8 BOM · Excel/Sheets에서 바로 열림
 *     02-서지.bib            BibTeX (Zotero·EndNote·JabRef)
 *     03-서지.ris            RIS  (RefWorks·EndNote·Mendeley)
 *     04-체험-연구-요약서.doc UTF-8 BOM · Word/한글에서 열리는 HTML(.doc)
 *
 *   ZIP은 무압축(store, method 0)으로 직접 씁니다 — 외부 라이브러리 없음.
 *   파일 이름은 UTF-8이며 일반 purpose bit flag 0x0800(EFS)을 세웁니다.
 *   CRC-32는 표준 IEEE 802.3 다항식으로 계산하고, 로컬 헤더·중앙 디렉터리
 *   두 곳에 같은 값을 적습니다. 서버로 보내는 바이트는 0입니다.
 *
 *   window.ATPackage
 *     make({ids, docs})        → Promise<{name, bytes, files, blob, rows}>
 *     download({ids, docs})    → Promise<{name, bytes, files}> (파일 저장까지)
 *     zip(files)               → Blob (테스트용)
 *     crc32(bytes|string)      → number
 */
(function () {
  'use strict';

  var CANON = 'https://archive-tools-web.archives.ai.kr/presentation';
  var AUTHOR = '송창기';
  var SERIES = '고문서 한 장';
  var MAX_DOCS = 120;

  // ── UTF-8 · CRC-32 ─────────────────────────────────────────────
  function utf8(str) {
    var s = String(str == null ? '' : str);
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        var c2 = s.charCodeAt(++i);
        var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var b = (typeof bytes === 'string') ? utf8(bytes) : bytes;
    var c = 0xFFFFFFFF;
    for (var i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  // ── ZIP (store) ────────────────────────────────────────────────
  function dosTime(d) {
    var time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | (Math.floor(d.getSeconds() / 2) & 31);
    var date = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
    return { time: time, date: date };
  }

  function u16(v) { return [v & 0xFF, (v >>> 8) & 0xFF]; }
  function u32(v) { return [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF]; }

  function zip(files, when) {
    var dt = dosTime(when || new Date());
    var chunks = [], central = [], offset = 0;
    files.forEach(function (f) {
      var nameBytes = utf8(f.name);
      var data = (f.data instanceof Uint8Array) ? f.data : utf8(f.data);
      var crc = crc32(data);
      var head = [].concat(
        u32(0x04034b50),
        u16(20),
        u16(0x0800),
        u16(0),
        u16(dt.time), u16(dt.date),
        u32(crc), u32(data.length), u32(data.length),
        u16(nameBytes.length), u16(0)
      );
      chunks.push(new Uint8Array(head), nameBytes, data);
      central.push({ name: nameBytes, crc: crc, size: data.length, offset: offset });
      offset += head.length + nameBytes.length + data.length;
    });
    var cdStart = offset, cdLen = 0;
    central.forEach(function (c) {
      var rec = [].concat(
        u32(0x02014b50),
        u16(20), u16(20),
        u16(0x0800), u16(0),
        u16(dt.time), u16(dt.date),
        u32(c.crc), u32(c.size), u32(c.size),
        u16(c.name.length), u16(0), u16(0),
        u16(0), u16(0), u32(0),
        u32(c.offset)
      );
      chunks.push(new Uint8Array(rec), c.name);
      cdLen += rec.length + c.name.length;
    });
    var eocd = [].concat(
      u32(0x06054b50), u16(0), u16(0),
      u16(central.length), u16(central.length),
      u32(cdLen), u32(cdStart), u16(0)
    );
    chunks.push(new Uint8Array(eocd));
    return new Blob(chunks, { type: 'application/zip' });
  }

  // ── 텍스트 도우미 ───────────────────────────────────────────────
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function stamp(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
      pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' KST';
  }
  function ymd(d) {
    d = d || new Date();
    return '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
  }
  function clean(s) { return String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').trim(); }
  function oneLine(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function csvCell(v) { return '"' + oneLine(v).replace(/"/g, '""') + '"'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function slug(s) {
    return String(s || '고문서').replace(/[\\/:*?"<>|#\s]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || '고문서';
  }
  function urlOf(id) { return CANON + '/studio.html?id=' + encodeURIComponent(id); }
  function firstCandidate(lc) {
    if (!lc || !lc.length) return { text: '', score: '', basis: 0 };
    var c = (lc[0].c || [])[0];
    if (!c) return { text: '', score: '', basis: 0 };
    return {
      text: c.t || '',
      score: (c.s != null ? c.s : ''),
      level: c.l || '',
      basis: (c.b || []).length
    };
  }

  // ── 레코드 정규화 ──────────────────────────────────────────────
  function normalize(rec, bibRec) {
    var b = bibRec || {};
    var lc = rec.lc || [];
    var lacSlots = 0;
    lc.forEach(function (x) { lacSlots += (x.n || 1); });
    return {
      id: rec.id || b.id || '',
      ep: rec.ep || b.ep || '',
      title: rec.t || b.t || '',
      year: rec.y || b.y || '',
      type: rec.ty || b.ty || '',
      holder: rec.h || b.h || '',
      region: rec.r || b.r || '',
      typeDesc: b.td || '',
      episodeTitle: b.et || '',
      original: clean(rec.or || ''),
      reading: clean(rec.rd || ''),
      translation: clean(rec.tr || ''),
      note: clean(rec.nt || ''),
      summary: clean(rec.sm || ''),
      lacSlots: lacSlots,
      lac: lc,
      lacuna: firstCandidate(lc),
      viewer: b.vw || '',
      formats: (window.ArchiveCite && window.ArchiveCite.formats) ? window.ArchiveCite.formats(b) : null
    };
  }

  // ── 00-안내.txt ───────────────────────────────────────────────
  function guide(rows, meta) {
    var ko = [];
    ko.push('고문서 한 장 — 통합 연구 패키지');
    ko.push('=====================================');
    ko.push('만든 시각 : ' + meta.stamp);
    ko.push('문서      : ' + rows.length + '건' + (meta.truncated ? ' (표시 문서가 많아 앞 ' + rows.length + '건만 담았습니다)' : ''));
    ko.push('출처      : 한국학중앙연구원 한국고문서자료관 소장 고문서 · 판독·번역·해제 ' + AUTHOR + ', archive-tools, 2026 (사람 대조 전 초안)');
    ko.push('정본 주소 : ' + CANON + '/');
    ko.push('만든 곳   : 이 브라우저 (서버로 보낸 내용 0바이트 · 외부 전송 0B)');
    ko.push('');
    ko.push('[담긴 파일]');
    ko.push('  00-안내.txt              이 파일 — 읽는 순서와 출처');
    ko.push('  01-고문서-인용목록.csv    문서별 메타·원문·번역·해제 요약·빈칸 후보 (UTF-8 BOM, Excel에서 바로 열림)');
    ko.push('  02-서지.bib              BibTeX 서지 (Zotero · EndNote · JabRef에 끌어다 놓기)');
    ko.push('  03-서지.ris              RIS 서지 (EndNote · Mendeley · RefWorks)');
    ko.push('  04-체험-연구-요약서.doc   A4 요약서 (UTF-8 BOM HTML · Word/한글에서 열어 고칠 수 있음)');
    ko.push('');
    ko.push('[읽는 순서]');
    ko.push('  1) 이 안내로 담긴 범위를 확인합니다.');
    ko.push('  2) 01 CSV를 Excel·Google Sheets에서 열어 문서를 고릅니다. 앞 세 열(ID·편·제목)로 정렬하면 편 순서가 됩니다.');
    ko.push('  3) 02·03 서지를 참고문헌 관리 도구에 넣습니다. 두 파일은 같은 문서를 담고 있으니 쓰는 도구의 형식 하나만 고르면 됩니다.');
    ko.push('  4) 04 요약서를 인쇄하거나 워드·한글에서 고쳐 수업·전시 자료로 씁니다.');
    ko.push('');
    ko.push('[주의]');
    ko.push('  · 원문의 훼손 글자(□)는 지우지 않았습니다. 빈칸 후보는 확정이 아니라 근거를 붙인 가설입니다.');
    ko.push('  · 원문 이미지는 소장처 동의가 필요해 이 패키지에 넣지 않았습니다. 각 문서의 정본 주소에서 확인하세요.');
    ko.push('  · 판독·번역·해제는 사람이 원문과 대조하기 전 초안입니다. 인용·간행 전에 원문 이미지와 대조해 주세요.');
    ko.push('');
    ko.push('[이 패키지에 담긴 문서]');
    rows.forEach(function (r, i) {
      ko.push('  ' + pad(i + 1) + '. ' + r.id + '  ' + r.title + (r.year ? ' · ' + r.year : '') + (r.holder ? ' · ' + r.holder : ''));
    });
    ko.push('');
    ko.push('');
    ko.push('Integrated Research Package — 「A Sheet of Old Documents」');
    ko.push('===========================================================');
    ko.push('Created  : ' + meta.stamp);
    ko.push('Documents: ' + rows.length);
    ko.push('Source   : Old Korean documents held by the Jangseogak Archives (Academy of Korean Studies);');
    ko.push('           reading, translation and commentary by ' + AUTHOR + ', archive-tools, 2026 (pre-review draft).');
    ko.push('Built in : your browser. Nothing was uploaded (0 bytes sent).');
    ko.push('');
    ko.push('[Files]');
    ko.push('  00-안내.txt              This guide (Korean first, English below).');
    ko.push('  01-고문서-인용목록.csv    One row per document: metadata, original text, translation, commentary, lacuna candidates (UTF-8 BOM).');
    ko.push('  02-서지.bib              BibTeX records — drop into Zotero, EndNote or JabRef.');
    ko.push('  03-서지.ris              RIS records — EndNote, Mendeley, RefWorks.');
    ko.push('  04-체험-연구-요약서.doc   A4 summary sheet (UTF-8 BOM HTML; opens in Word or Hangul).');
    ko.push('');
    ko.push('[How to use]');
    ko.push('  1) Open the CSV in Excel or Google Sheets and pick the documents you need.');
    ko.push('  2) Import either the .bib or the .ris file into your reference manager (both hold the same records).');
    ko.push('  3) Print the .doc summary, or edit it in Word/Hangul for a class or an exhibition.');
    ko.push('');
    ko.push('[Notes]');
    ko.push('  · Damaged characters (□) are left untouched. Lacuna candidates are hypotheses with evidence, not conclusions.');
    ko.push('  · Document images are not included: reuse needs the holding institution\'s permission.');
    ko.push('  · Readings and translations are unreviewed drafts. Compare with the original image before citing.');
    return ko.join('\n') + '\n';
  }

  // ── 01 CSV ────────────────────────────────────────────────────
  function csv(rows) {
    var head = ['자료ID', '편', '제목', '연대', '유형', '소장처', '지역', '원문(판독)', '번역', '해제 요약',
      '빈칸 자리', '1순위 후보', '신뢰도', '인용(KCI)', '정본 URL'];
    var out = [head.map(csvCell).join(',')];
    rows.forEach(function (r) {
      var kci = r.formats && r.formats.kci ? oneLine(r.formats.kci.split('[각주]')[0].replace('[참고문헌]', '')) : '';
      out.push([
        r.id, r.ep, r.title, r.year, r.type, r.holder, r.region,
        r.original, r.translation, r.note || r.summary,
        r.lacSlots ? String(r.lacSlots) : '0',
        r.lacuna.text || '', (r.lacuna.score !== '' && r.lacuna.score != null) ? String(r.lacuna.score) : '',
        kci, urlOf(r.id)
      ].map(csvCell).join(','));
    });
    return '\ufeff' + out.join('\r\n') + '\r\n';
  }

  // ── 02·03 서지 ────────────────────────────────────────────────
  function bib(rows, meta) {
    var head = '% archive-tools · 「' + SERIES + '」 통합 연구 패키지 — ' + rows.length + '건 · ' + meta.stamp + ' 생성\n'
      + '% 출처: ' + CANON + '/ · 판독·번역·해제는 사람 대조 전 초안입니다.\n'
      + '% 이 파일은 브라우저 안에서만 만들어졌습니다 (서버 전송 0B).\n';
    return head + '\n' + rows.map(function (r) {
      return r.formats ? r.formats.bib : '';
    }).filter(Boolean).join('\n\n') + '\n';
  }

  function ris(rows) {
    return rows.map(function (r) { return r.formats ? r.formats.ris : ''; }).filter(Boolean).join('\r\n\r\n') + '\r\n';
  }

  // ── 04 요약서(.doc) ───────────────────────────────────────────
  function doc(rows, meta) {
    var h = [];
    h.push('<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">');
    h.push('<title>' + esc(SERIES) + ' — 체험·연구 요약서</title>');
    h.push('<style>'
      + '@page{size:A4;margin:18mm 16mm}'
      + 'body{font-family:"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif;font-size:10.5pt;line-height:1.65;color:#1a1a1a;margin:0}'
      + 'h1{font-family:"Batang","Noto Serif KR",serif;font-size:19pt;margin:0 0 4pt}'
      + 'h2{font-size:12.5pt;border-bottom:1.2pt solid #8a6a3a;padding:0 0 3pt;margin:16pt 0 6pt}'
      + 'h3{font-size:11pt;margin:10pt 0 3pt}'
      + '.kicker{font-size:9pt;letter-spacing:.18em;color:#8a6a3a;margin:0 0 6pt}'
      + '.meta{border:1pt solid #cfc3ac;background:#faf6ec;padding:7pt 9pt;margin:8pt 0 4pt;font-size:9.5pt}'
      + 'table{border-collapse:collapse;width:100%;font-size:9pt;margin:4pt 0 6pt}'
      + 'th,td{border:.6pt solid #b9ab92;padding:3pt 5pt;vertical-align:top}'
      + 'th{background:#f3ecdd;text-align:left;font-weight:700}'
      + '.orig{font-family:"Batang","Noto Serif KR",serif;background:#fbf8f1;border:.6pt solid #d8ccb4;padding:6pt 8pt;white-space:pre-wrap;font-size:10pt}'
      + '.tr{border-left:2.4pt solid #c8b18a;padding:2pt 0 2pt 8pt;margin:4pt 0}'
      + '.fine{font-size:8.5pt;color:#6b6357;border-top:.6pt dashed #b9ab92;padding-top:5pt;margin-top:10pt}'
      + '.pg{page-break-before:always}'
      + '</style></head><body>');
    h.push('<p class="kicker">ARCHIVE-TOOLS · 「' + esc(SERIES) + '」 · 체험·연구 요약서</p>');
    h.push('<h1>고문서 ' + rows.length + '건 — 체험·연구 요약서</h1>');
    h.push('<div class="meta"><b>만든 시각</b> ' + esc(meta.stamp) + ' · <b>만든 곳</b> 이 브라우저(외부 전송 0B) · <b>정본</b> '
      + esc(CANON) + '/ · <b>출처</b> 한국학중앙연구원 한국고문서자료관 소장 · 판독·번역·해제 ' + esc(AUTHOR) + ', archive-tools, 2026(사람 대조 전 초안)</div>');
    h.push('<p style="font-size:9.5pt;margin:6pt 0 0">이 요약서는 통합 연구 패키지의 04번 파일입니다. 같은 ZIP에 든 '
      + '<b>01-고문서-인용목록.csv</b>(표 데이터), <b>02-서지.bib</b>·<b>03-서지.ris</b>(참고문헌 관리), '
      + '<b>00-안내.txt</b>(읽는 순서)와 함께 씁니다. 원문의 훼손 글자(□)는 그대로 두었고, 빈칸 후보는 확정이 아니라 근거를 붙인 가설입니다.</p>');

    h.push('<h2>한눈에 보기</h2>');
    h.push('<table><tr><th style="width:26%">자료ID</th><th>제목</th><th style="width:12%">연대</th><th style="width:16%">유형</th><th style="width:22%">소장처</th></tr>');
    rows.forEach(function (r) {
      h.push('<tr><td>' + esc(r.id) + '</td><td>' + esc(r.title) + '</td><td>' + esc(r.year) + '</td><td>' + esc(r.type) + '</td><td>' + esc(r.holder) + '</td></tr>');
    });
    h.push('</table>');

    rows.forEach(function (r, i) {
      h.push('<h2 class="' + (i ? 'pg' : '') + '">' + (i + 1) + '. ' + esc(r.title) + ' <span style="font-weight:400;font-size:9.5pt;color:#6b6357">(' + esc(r.id) + ')</span></h2>');
      h.push('<table><tr><th style="width:16%">연대</th><td style="width:34%">' + esc(r.year) + '</td><th style="width:16%">유형</th><td>' + esc(r.type + (r.typeDesc ? ' — ' + r.typeDesc : '')) + '</td></tr>'
        + '<tr><th>소장처</th><td>' + esc(r.holder) + '</td><th>지역</th><td>' + esc(r.region) + '</td></tr></table>');
      if (r.episodeTitle) h.push('<p style="margin:4pt 0;font-size:9.5pt"><b>해당 편</b> ' + esc(r.ep) + ' · ' + esc(r.episodeTitle) + '</p>');
      if (r.summary) h.push('<p style="margin:5pt 0"><b>한 줄 요약</b> ' + esc(r.summary) + '</p>');
      if (r.original) {
        h.push('<h3>원문 (판독 · □ 포함)</h3>');
        h.push('<div class="orig">' + esc(r.original) + '</div>');
      }
      if (r.translation) {
        h.push('<h3>현대어 번역</h3>');
        h.push('<div class="tr">' + esc(r.translation) + '</div>');
      }
      if (r.note) {
        h.push('<h3>해제 — 어떤 문서인가</h3>');
        h.push('<p style="margin:4pt 0">' + esc(r.note) + '</p>');
      }
      if (r.lacSlots) {
        h.push('<h3>빈칸(□) 후보 — 미확정 가설</h3>');
        h.push('<table><tr><th style="width:30%">자리</th><th style="width:10%">빈칸</th><th style="width:14%">1순위 후보</th><th style="width:10%">신뢰도</th><th>근거</th></tr>');
        (r.lac || []).forEach(function (x) {
          var c = (x.c || [])[0] || {};
          h.push('<tr><td>' + esc(oneLine(x.p).slice(0, 90)) + '</td><td>' + esc(x.n || '') + '</td><td>' + esc(c.t || '—')
            + '</td><td>' + esc(c.s != null ? c.s : '') + '</td><td>' + esc((c.b && c.b.length ? c.b.join(', ') : (x.w || ''))) + '</td></tr>');
        });
        h.push('</table>');
      }
      if (r.formats) {
        h.push('<h3>인용 (KCI)</h3>');
        h.push('<p style="margin:4pt 0;font-size:9pt;white-space:pre-wrap">' + esc(r.formats.kci) + '</p>');
      }
      h.push('<p style="font-size:9pt;color:#5a4326;margin:5pt 0 0"><b>정본 주소</b> ' + esc(urlOf(r.id)) + '</p>');
    });

    h.push('<p class="fine">판독·번역·해제는 사람이 원문과 대조하기 전 초안입니다. 인용·간행 전에 원문 이미지를 확인하고, '
      + '이미지 재사용은 소장처의 동의를 받아 주세요. 코드는 MIT License, 해설 텍스트는 CC BY 4.0입니다. '
      + '이 파일은 브라우저 안에서만 만들어졌습니다 — 서버로 보낸 내용 0바이트.</p>');
    h.push('</body></html>');
    return '\ufeff' + h.join('\n') + '\n';
  }

  // ── 조립 ──────────────────────────────────────────────────────
  function withRecords(ids) {
    if (!window.ArchiveCite) return Promise.reject(new Error('archive-cite.js가 없습니다.'));
    var uniq = [];
    (ids || []).forEach(function (id) { if (id && uniq.indexOf(id) < 0) uniq.push(id); });
    return Promise.all([window.ArchiveCite.records(uniq), window.ArchiveCite.loadIndex()]).then(function (r) {
      var recs = r[0] || [];
      var idx = (r[1] && r[1].docs) || {};
      return recs.map(function (rec) {
        var b = idx[rec.id] || {};
        if (!b.id) b = Object.assign({}, b, { id: rec.id });
        return normalize(rec, b);
      });
    });
  }

  function make(opts) {
    opts = opts || {};
    var when = new Date();
    var meta = { stamp: stamp(when) };
    var rowsP;
    if (opts.docs && opts.docs.length) {
      rowsP = Promise.resolve(opts.docs.map(function (d) {
        return (d.original !== undefined) ? d : normalize(d, d);
      }));
    } else {
      rowsP = withRecords(opts.ids || []);
    }
    return rowsP.then(function (all) {
      var truncated = !!opts.truncated || all.length > MAX_DOCS;
      var rows = all.slice(0, MAX_DOCS);
      if (!rows.length) throw new Error('문서를 먼저 고르세요.');
      var m = { stamp: meta.stamp, truncated: truncated };
      var files = [
        { name: '00-안내.txt', data: guide(rows, m) },
        { name: '01-고문서-인용목록.csv', data: csv(rows) },
        { name: '02-서지.bib', data: bib(rows, m) },
        { name: '03-서지.ris', data: ris(rows) },
        { name: '04-체험-연구-요약서.doc', data: doc(rows, m) }
      ];
      var blob = zip(files, when);
      var label = rows.length === 1 ? rows[0].id : (rows.length + '건');
      var name = '고문서한장_통합연구패키지_' + slug(label) + '_' + ymd(when) + '.zip';
      return {
        name: name, bytes: blob.size, blob: blob, rows: rows,
        files: files.map(function (f) { return { name: f.name, chars: f.data.length }; })
      };
    });
  }

  function save(name, blob) {
    if (window.navigator && window.navigator.msSaveOrOpenBlob) {
      window.navigator.msSaveOrOpenBlob(blob, name);
      return blob.size;
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 10000);
    return blob.size;
  }

  function download(opts) {
    return make(opts).then(function (out) {
      save(out.name, out.blob);
      return out;
    });
  }

  window.ATPackage = {
    make: make,
    download: download,
    zip: zip,
    crc32: crc32,
    utf8: utf8,
    normalize: normalize,
    buildGuide: guide,
    buildCsv: csv,
    buildBib: bib,
    buildRis: ris,
    buildDoc: doc,
    MAX_DOCS: MAX_DOCS
  };
})();
