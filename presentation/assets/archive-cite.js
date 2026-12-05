/* archive-cite.js — 고문서 726건 학술 인용(KCI · BibTeX · RIS)과 연구 메모·발췌록(.doc)
 *
 *   도슨트 전시관(exhibit.html)과 1분 체험실(studio.html)이 함께 씁니다.
 *   바깥 서버로 보내는 것 없음 — 인용 문자열·파일은 이 브라우저 안에서만 만듭니다.
 *   데이터: data/cite_index.json(서지) · data/research/EPxxx-yyy.json(판독·번역·해제·빈칸 근거)
 *          두 파일 모두 같은 저장소의 정적 파일이며, 처음 필요할 때 한 번만 내려받습니다.
 *
 *   window.ArchiveCite
 *     loadIndex()                     → Promise<{meta, docs}>
 *     open(id)                        → 인용 모달
 *     records(ids)                    → Promise<[doc]>  (서지 + 판독·번역·해제·빈칸 근거)
 *     formats(doc)                    → {kci, bib, ris}
 *     memo(docs, opts)                → Promise<{name, bytes}>  (.doc 내려받기)
 *     downloadBib(docs, name) / downloadRis(docs, name)
 *     CANON                           인용에 쓰는 정본 주소
 */
(function () {
  'use strict';

  var CANON = 'https://archive-tools-web.archives.ai.kr/presentation';
  var STUDIO = CANON + '/studio.html?id=';
  var TODAY = (function () {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  })();
  var ENGINE = 'curation_lacuna v1.7.0';
  var AUTHOR = '송창기';
  var SERIES = '고문서 한 장';
  var ACCESSED = TODAY;

  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var nfmt = function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
  var pad = function (n, w) { var s = String(n); while (s.length < w) s = '0' + s; return s; };
  var epNo = function (ep) { var m = String(ep || '').match(/EP\.?(\d{1,3})/); return m ? parseInt(m[1], 10) : 0; };
  var bucketOf = function (id) {
    var m = String(id).match(/^EP\.?(\d{1,3})/);
    if (!m) return '';
    var start = Math.floor((parseInt(m[1], 10) - 1) / 25) * 25 + 1;
    return pad(start, 3) + '-' + pad(start + 24, 3);
  };

  // ── 데이터 ────────────────────────────────────────────────
  var _index = null, _indexReq = null;
  var _shards = {}, _shardReq = {};

  function getJSON(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' — ' + url);
      return r.json();
    });
  }
  function loadIndex() {
    if (_index) return Promise.resolve(_index);
    if (!_indexReq) {
      _indexReq = getJSON('data/cite_index.json?v=20261206').then(function (j) {
        _index = j;
        return j;
      }).catch(function (e) {
        _indexReq = null;
        throw e;
      });
    }
    return _indexReq;
  }
  function loadShard(bucket) {
    if (!bucket) return Promise.resolve(null);
    if (_shards[bucket]) return Promise.resolve(_shards[bucket]);
    if (!_shardReq[bucket]) {
      _shardReq[bucket] = getJSON('data/research/EP' + bucket + '.json?v=20261206').then(function (j) {
        _shards[bucket] = j;
        return j;
      }).catch(function () {
        _shardReq[bucket] = null;
        return null;
      });
    }
    return _shardReq[bucket];
  }
  // 서지 레코드 + (있으면) 판독·번역·해제·빈칸 근거를 합쳐 돌려준다.
  function records(ids) {
    ids = (ids || []).filter(Boolean);
    return loadIndex().then(function (idx) {
      var buckets = {};
      ids.forEach(function (id) { buckets[bucketOf(id)] = 1; });
      var keys = Object.keys(buckets);
      return Promise.all(keys.map(loadShard)).then(function (shards) {
        var byId = {};
        shards.forEach(function (s) { if (s && s.docs) for (var k in s.docs) byId[k] = s.docs[k]; });
        return ids.map(function (id) {
          var base = (idx.docs || {})[id] || {};
          var ex = byId[id] || {};
          return {
            id: id, t: base.t || id, y: base.y || 0, ty: base.ty || '', td: base.td || '',
            h: base.h || '', r: base.r || '', ep: base.ep || '', sl: base.sl || '', et: base.et || '', vw: base.vw || '',
            rd: ex.rd || '', or: ex.or || '', tr: ex.tr || '', nt: ex.nt || '', sm: ex.sm || '',
            lc: ex.lc || []
          };
        });
      });
    });
  }

  // ── 세 형식 ───────────────────────────────────────────────
  var clean = function (s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); };
  function epLabel(doc) {
    var n = epNo(doc.ep || doc.id);
    return n ? '제' + n + '편' : '';
  }
  function originalYear(doc) {
    var m = String(doc.t || '').match(/(\d{4})\s*년/);
    if (m) return parseInt(m[1], 10);
    return doc.y || 0;
  }
  function holderLine(doc) {
    var bits = [];
    if (doc.h) bits.push('소장 ' + doc.h);
    bits.push('디지털 원문 한국학중앙연구원 한국고문서자료관');
    return bits.join(' · ');
  }
  function noteLine(doc) {
    return [originalYear(doc) ? '원문 ' + originalYear(doc) + '년' : '', holderLine(doc),
      '자료ID ' + doc.id, '판독·번역·해제 ' + AUTHOR + ', archive-tools, 2026 (사람 대조 전 초안)']
      .filter(Boolean).join(' · ');
  }
  function urlOf(doc) { return STUDIO + encodeURIComponent(doc.id); }

  function formats(doc) {
    var title = clean(doc.t || doc.id);
    var series = '『' + SERIES + '』' + (epLabel(doc) ? ' ' + epLabel(doc) : '');
    var kciRef = AUTHOR + '. (2026). 「' + title + '」. ' + series + '. archive-tools. ' + urlOf(doc);
    var kciNote = AUTHOR + ', 「' + title + '」, ' + series + ' (archive-tools, 2026), ' + urlOf(doc) + ' (' + ACCESSED + ' 접속).';
    var kci = '[참고문헌]\n' + kciRef + '\n\n[각주]\n' + kciNote
      + '\n\n※ 원문 ' + (originalYear(doc) || '연대 미상') + '년 · ' + holderLine(doc).replace(/ · /g, ', ');

    var key = 'archive-' + String(doc.id).replace(/[^0-9A-Za-z]+/g, '-').replace(/-+$/, '');
    var bibField = function (v) { return '{' + clean(v).replace(/[{}\\]/g, function (c) { return '\\' + c; }) + '}'; };
    var bib = [
      '@misc{' + key + ',',
      '  author       = ' + bibField(AUTHOR) + ',',
      '  title        = ' + bibField(title) + ',',
      '  year         = {2026},',
      '  howpublished = ' + bibField(SERIES + ' (archive-tools)' + (epLabel(doc) ? ', ' + epLabel(doc) : '')) + ',',
      '  origdate     = {' + (originalYear(doc) || 's.d.') + '},',
      '  note         = ' + bibField(noteLine(doc)) + ',',
      '  url          = {' + urlOf(doc) + '},',
      '  urldate      = {' + ACCESSED + '}',
      '}'
    ].join('\n');

    var ris = [
      'TY  - GEN',
      'AU  - ' + AUTHOR,
      'TI  - ' + title,
      'PY  - 2026',
      'T2  - ' + SERIES + ' (archive-tools)',
      epLabel(doc) ? 'VL  - ' + epLabel(doc) : 'VL  - ' + doc.id,
      'PB  - archive-tools',
      'M1  - ' + doc.id,
      'UR  - ' + urlOf(doc),
      'Y2  - ' + ACCESSED,
      'N1  - ' + noteLine(doc),
      'ER  - '
    ].join('\r\n');

    return { kci: kci, bib: bib, ris: ris };
  }

  // ── 복사·내려받기 ──────────────────────────────────────────
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error('copy'));
    });
  }
  function save(name, text, mime, bom) {
    var blob = new Blob([(bom ? '\ufeff' : '') + text], { type: mime + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 8000);
    return blob.size;
  }
  function fname(prefix, label, ext) {
    var s = String(label || '고문서').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 48);
    return prefix + '_' + s + '_' + TODAY.replace(/-/g, '') + '.' + ext;
  }
  function downloadBib(docs, label) {
    var text = '% archive-tools · 「고문서 한 장」 — ' + docs.length + '건 · ' + TODAY + ' 생성\n'
      + '% 출처: ' + CANON + '/ · 판독·번역·해제는 사람 대조 전 초안입니다.\n\n'
      + docs.map(function (d) { return formats(d).bib; }).join('\n\n') + '\n';
    return save(fname('고문서_인용', label, 'bib'), text, 'application/x-bibtex', false);
  }
  function downloadRis(docs, label) {
    var text = docs.map(function (d) { return formats(d).ris; }).join('\r\n\r\n') + '\r\n';
    return save(fname('고문서_인용', label, 'ris'), text, 'application/x-research-info-systems', false);
  }

  // ── 스타일 (두 페이지의 어두운 테마 위에 얹는 자체 팔레트) ──
  var CSS = ''
    + '#acBg{position:fixed;inset:0;z-index:9000;background:rgba(8,7,5,.72);display:none;align-items:center;justify-content:center;padding:16px}'
    + '#acBg.on{display:flex}'
    + '#acDlg{--ac-ink:#0f0d0a;--ac-card:#1b1711;--ac-card2:#241e15;--ac-line:#463a26;--ac-text:#f1e7d2;--ac-dim:#b3a68c;--ac-gold:#d7ab63;'
    + 'width:min(760px,100%);max-height:88vh;overflow:auto;background:var(--ac-card);color:var(--ac-text);border:1px solid var(--ac-line);border-radius:16px;'
    + 'box-shadow:0 24px 70px rgba(0,0,0,.6);font-family:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif}'
    + '#acDlg *{box-sizing:border-box}'
    + '#acDlg .ah{display:flex;gap:10px;align-items:flex-start;padding:16px 18px 10px;border-bottom:1px solid var(--ac-line)}'
    + '#acDlg .ah .k{font-size:12px;letter-spacing:.12em;color:var(--ac-gold);font-weight:700}'
    + '#acDlg .ah h2{font-family:"Noto Serif KR",serif;font-size:19px;line-height:1.45;margin:3px 0 0;font-weight:700}'
    + '#acDlg .ah .x{margin-left:auto;flex:none;min-width:44px;min-height:44px;background:none;border:1px solid var(--ac-line);color:var(--ac-dim);border-radius:22px;font:inherit;font-size:18px;cursor:pointer}'
    + '#acDlg .ah .x:hover{border-color:var(--ac-gold);color:var(--ac-gold)}'
    + '#acDlg .am{font-size:12.5px;color:var(--ac-dim);margin:4px 0 0}'
    + '#acDlg .ab{padding:12px 18px 18px}'
    + '#acDlg .tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}'
    + '#acDlg .tabs button{font:inherit;font-size:13px;min-height:40px;padding:6px 14px;border-radius:18px;border:1px solid var(--ac-line);background:var(--ac-card2);color:var(--ac-text);cursor:pointer}'
    + '#acDlg .tabs button[aria-selected="true"]{background:var(--ac-gold);border-color:var(--ac-gold);color:#221a0d;font-weight:700}'
    + '#acDlg pre{margin:0;padding:14px 15px;background:#100e0a;border:1px solid var(--ac-line);border-radius:11px;color:#f3ead8;'
    + 'font-family:"D2Coding","SFMono-Regular",Consolas,Menlo,monospace;font-size:12.8px;line-height:1.75;white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere}'
    + '#acDlg .prewrap{position:relative}'
    + '#acDlg .acts{display:flex;gap:8px;flex-wrap:wrap;margin:11px 0 0}'
    + '#acDlg .acts button{font:inherit;font-size:13px;min-height:44px;padding:8px 15px;border-radius:22px;border:1px solid var(--ac-line);background:var(--ac-card2);color:var(--ac-text);cursor:pointer}'
    + '#acDlg .acts button.p{background:var(--ac-gold);border-color:var(--ac-gold);color:#221a0d;font-weight:700}'
    + '#acDlg .acts button:hover{border-color:var(--ac-gold)}'
    + '#acDlg .fine{font-size:11.8px;line-height:1.75;color:var(--ac-dim);margin:12px 0 0;border-top:1px dashed var(--ac-line);padding-top:10px}'
    + '#acDlg .fine a{color:#e8c98a}'
    + '#acDlg .ok{font-size:12px;color:#a9d29a;margin-left:4px;min-height:1em}'
    + '@media (max-width:520px){#acDlg .ab{padding:10px 12px 14px}#acDlg .ah{padding:13px 12px 9px}#acDlg pre{font-size:12.2px}}'
    + '@media (prefers-reduced-motion:no-preference){#acDlg .tabs button,#acDlg .acts button,#acDlg .ah .x{transition:border-color .18s,color .18s,background-color .18s}}'
    + '@media print{#acBg{display:none!important}}';

  function injectCSS() {
    if (document.getElementById('acCss')) return;
    var st = document.createElement('style');
    st.id = 'acCss';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  // ── 인용 모달 ─────────────────────────────────────────────
  var dlg = null, lastFocus = null, cur = null;

  function buildDialog() {
    if (dlg) return dlg;
    injectCSS();
    var bg = document.createElement('div');
    bg.id = 'acBg';
    bg.innerHTML = '<div id="acDlg" role="dialog" aria-modal="true" aria-labelledby="acTitle">'
      + '<div class="ah"><div><div class="k">❝ 학술 인용 · KCI · BibTeX · RIS</div><h2 id="acTitle"></h2><p class="am" id="acMeta"></p></div>'
      + '<button type="button" class="x" id="acClose" aria-label="인용 창 닫기">×</button></div>'
      + '<div class="ab"><div class="tabs" role="tablist" aria-label="인용 형식">'
      + '<button type="button" role="tab" id="acTabKci" aria-selected="true" data-f="kci">KCI (한국)</button>'
      + '<button type="button" role="tab" id="acTabBib" aria-selected="false" data-f="bib">BibTeX</button>'
      + '<button type="button" role="tab" id="acTabRis" aria-selected="false" data-f="ris">RIS</button></div>'
      + '<div class="prewrap"><pre id="acPre" tabindex="0"></pre></div>'
      + '<div class="acts"><button type="button" class="p" id="acCopy">이 형식 복사</button>'
      + '<button type="button" id="acBib">.bib 내려받기</button>'
      + '<button type="button" id="acRis">.ris 내려받기</button><span class="ok" id="acOk" role="status"></span></div>'
      + '<p class="fine" id="acFine"></p></div></div>';
    document.body.appendChild(bg);
    dlg = bg;

    bg.addEventListener('click', function (e) { if (e.target === bg) close(); });
    bg.querySelector('#acClose').addEventListener('click', close);
    bg.querySelectorAll('[data-f]').forEach(function (b) {
      b.addEventListener('click', function () { paint(b.getAttribute('data-f')); });
    });
    bg.querySelector('#acCopy').addEventListener('click', function () {
      if (!cur) return;
      var t = cur.f[cur.tab];
      copyText(t).then(function () { flash('복사했습니다 ✓'); }).catch(function () { flash('복사가 막혔습니다 — 글자를 골라 Ctrl+C'); });
    });
    bg.querySelector('#acBib').addEventListener('click', function () { if (cur) { downloadBib([cur.doc], cur.doc.id); flash('.bib 저장 ✓'); } });
    bg.querySelector('#acRis').addEventListener('click', function () { if (cur) { downloadRis([cur.doc], cur.doc.id); flash('.ris 저장 ✓'); } });
    document.addEventListener('keydown', function (e) {
      if (!dlg || !dlg.classList.contains('on')) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'Tab') {
        var f = dlg.querySelectorAll('button, [href], pre[tabindex]');
        var list = Array.prototype.slice.call(f).filter(function (x) { return x.offsetParent !== null; });
        if (!list.length) return;
        var first = list[0], last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    return dlg;
  }
  var _flash = null;
  function flash(msg) {
    var ok = dlg.querySelector('#acOk');
    ok.textContent = msg;
    clearTimeout(_flash);
    _flash = setTimeout(function () { ok.textContent = ''; }, 2600);
  }
  function paint(f) {
    if (!cur) return;
    cur.tab = f;
    dlg.querySelectorAll('[data-f]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-f') === f)); });
    dlg.querySelector('#acPre').textContent = cur.f[f];
    flash('');
  }
  function close() {
    if (!dlg) return;
    dlg.classList.remove('on');
    dlg.querySelector('#acPre').textContent = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function open(id) {
    buildDialog();
    lastFocus = document.activeElement;
    dlg.classList.add('on');
    dlg.querySelector('#acTitle').textContent = '불러오는 중 — ' + id;
    dlg.querySelector('#acMeta').textContent = '';
    dlg.querySelector('#acPre').textContent = '';
    dlg.querySelector('#acDlg').scrollTop = 0;
    dlg.querySelector('#acClose').focus();
    return loadIndex().then(function (idx) {
      var base = (idx.docs || {})[id];
      if (!base) throw new Error('no record');
      var doc = {
        id: id, t: base.t || id, y: base.y || 0, ty: base.ty || '', td: base.td || '',
        h: base.h || '', r: base.r || '', ep: base.ep || '', sl: base.sl || '', et: base.et || '', vw: base.vw || '',
        rd: '', or: '', tr: '', nt: '', sm: '', lc: []
      };
      cur = { doc: doc, f: formats(doc), tab: 'kci' };
      dlg.querySelector('#acTitle').textContent = doc.t || id;
      var metaLine = [doc.id, originalYear(doc) ? originalYear(doc) + '년' : '', doc.ty, doc.h].filter(Boolean).join(' · ');
      dlg.querySelector('#acMeta').innerHTML = esc(metaLine) + (doc.et ? '<br><span style="opacity:.85">' + esc(doc.ep + ' 「' + doc.et + '」') + '</span>' : '');
      var fine = ['복사·저장은 이 브라우저 안에서만 합니다 — 외부 서버로 보내는 것 0B.',
        '판독·번역·해제는 사람 대조 전 초안이므로 인용 전 원문 이미지와 대조하세요.'];
      var links = [];
      if (doc.vw) links.push('<a href="' + esc(doc.vw) + '" target="_blank" rel="noopener">자료관 원본 뷰어</a>');
      links.push('<a href="' + esc(urlOf(doc)) + '" target="_blank" rel="noopener">체험실에서 이 문서 보기</a>');
      dlg.querySelector('#acFine').innerHTML = fine.join(' ') + '<br>' + links.join(' · ') + ' · ' + esc(ENGINE);
      paint('kci');
      return doc;
    }).catch(function () {
      dlg.querySelector('#acTitle').textContent = id;
      dlg.querySelector('#acPre').textContent = '인용 색인(data/cite_index.json)을 불러오지 못했습니다.\n같은 주소에서 다시 시도하거나, 1분 체험실에서 이 문서를 열어 주세요.';
    });
  }

  // ── 연구 메모·발췌록 (.doc · WordprocessingML에 붙는 HTML · UTF-8 BOM · A4) ──
  function nl2br(s) { return esc(s).replace(/\r?\n/g, '<br>'); }
  var memoCSS = ''
    + '@page{size:A4 portrait;margin:18mm 16mm}'
    + 'body{font-family:"맑은 고딕","Malgun Gothic","돋움",Dotum,sans-serif;font-size:10.5pt;color:#221f1a;line-height:1.7;margin:0}'
    + '.hanja{font-family:"새바탕","바탕",Batang,"Noto Serif KR",serif}'
    + '.brand{font-size:8.5pt;letter-spacing:.14em;color:#8a6b3f;margin:0 0 4px}'
    + 'h1{font-size:19pt;line-height:1.35;margin:0 0 2px;font-weight:700}'
    + '.sub{font-size:9.5pt;color:#6b6357;margin:0 0 10px}'
    + '.meta{width:100%;border-collapse:collapse;margin:0 0 12px;font-size:9pt}'
    + '.meta th{background:#f3ede0;border:1px solid #c9c0ac;padding:5px 8px;text-align:left;white-space:nowrap;font-weight:600;width:72px}'
    + '.meta td{border:1px solid #c9c0ac;padding:5px 8px}'
    + 'h2{font-size:11.5pt;margin:14px 0 6px;padding:0 0 4px;border-bottom:1.5px solid #8a6b3f;font-weight:700;page-break-after:avoid}'
    + 'h3{font-size:10pt;margin:9px 0 4px;color:#5c4a2c;font-weight:700;page-break-after:avoid}'
    + 'p{margin:0 0 7px}'
    + '.doc-sec{page-break-inside:auto;margin:0 0 16px;padding:0 0 4px;border-bottom:1px dotted #b9ad95}'
    + '.box{border:1px solid #b9ad95;background:#faf6ec;padding:8px 10px;margin:0 0 8px}'
    + '.orig{font-family:"새바탕","바탕",Batang,"Noto Serif KR",serif;font-size:11.5pt;line-height:1.95;letter-spacing:.02em}'
    + '.src{font-size:8.5pt;color:#6b6357}'
    + 'table.toc,table.lac{width:100%;border-collapse:collapse;font-size:8.6pt;margin:0 0 8px}'
    + 'table.toc th,table.lac th{background:#8a6b3f;color:#fff;border:1px solid #7c5f36;padding:4px 5px;text-align:left;font-weight:600}'
    + 'table.toc td,table.lac td{border:1px solid #c9c0ac;padding:4px 5px;vertical-align:top}'
    + 'table.lac td.slot{width:30%}'
    + 'table.lac td.cand{width:16%;text-align:center}'
    + 'table.lac td.conf{width:10%;text-align:center;white-space:nowrap}'
    + '.none{font-size:8.8pt;color:#6b6357}'
    + '.cite{font-size:8.6pt;color:#4a3c22;background:#f6f1e4;border-left:2px solid #8a6b3f;padding:5px 8px;margin:6px 0 0;word-break:break-all}'
    + '.kbd{font-family:"D2Coding",Consolas,monospace;font-size:8.4pt}'
    + '.note{font-size:8.5pt;color:#6b6357;line-height:1.65}'
    + '.warn{border:1px solid #a08a5e;background:#fdf7e6;padding:8px 10px;font-size:8.8pt;line-height:1.7;margin:0 0 12px}'
    + '.foot{margin-top:14px;padding-top:7px;border-top:1px solid #c9c0ac;font-size:8pt;color:#6b6357;line-height:1.65}'
    + 'a{color:#7a4a12;text-decoration:none}';

  function memoHTML(docs, opts) {
    opts = opts || {};
    var withLac = docs.filter(function (d) { return (d.lc || []).length; });
    var slots = withLac.reduce(function (n, d) { return n + d.lc.length; }, 0);
    var years = docs.map(originalYear).filter(Boolean).sort(function (a, b) { return a - b; });
    var holders = {};
    docs.forEach(function (d) { if (d.h) holders[d.h] = (holders[d.h] || 0) + 1; });
    var types = {};
    docs.forEach(function (d) { if (d.ty) types[d.ty] = (types[d.ty] || 0) + 1; });
    var topHolders = Object.keys(holders).sort(function (a, b) { return holders[b] - holders[a]; });
    var topTypes = Object.keys(types).sort(function (a, b) { return types[b] - types[a]; });

    var H = [];
    H.push('<!DOCTYPE html>');
    H.push('<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40" lang="ko">');
    H.push('<head><meta charset="utf-8"><meta http-equiv="Content-Type" content="text/html; charset=utf-8">');
    H.push('<title>고문서 연구 메모·발췌록 — ' + esc(opts.title || '') + '</title>');
    H.push('<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->');
    H.push('<style>' + memoCSS + '</style></head><body>');

    H.push('<p class="brand">archive-tools · 「고문서 한 장」 — 연구 메모 · 발췌록</p>');
    H.push('<h1>' + esc(opts.title || '고문서 연구 메모') + '</h1>');
    H.push('<p class="sub">' + esc(opts.desc || '') + '</p>');
    H.push('<table class="meta" cellspacing="0" cellpadding="5">');
    H.push('<tr><th>문서</th><td><b>' + nfmt(docs.length) + '</b>건' + (years.length ? ' · ' + years[0] + (years[0] !== years[years.length - 1] ? '–' + years[years.length - 1] : '') + '년' : '')
      + ' · 편 <b>' + nfmt(new Set(docs.map(function (d) { return d.ep || (String(d.id).match(/^EP\.\d+/) || [''])[0]; })).size) + '</b></td>'
      + '<th>만든 날</th><td>' + esc(opts.stamp || TODAY) + '</td></tr>');
    H.push('<tr><th>소장처</th><td>' + nfmt(Object.keys(holders).length) + '곳' + (topHolders.length ? ' — ' + esc(topHolders.slice(0, 3).map(function (h) { return h + ' ' + holders[h]; }).join(' · ')) + (topHolders.length > 3 ? ' 외' : '') : '') + '</td>'
      + '<th>유형</th><td>' + nfmt(Object.keys(types).length) + '종' + (topTypes.length ? ' — ' + esc(topTypes.slice(0, 3).map(function (t) { return t + ' ' + types[t]; }).join(' · ')) + (topTypes.length > 3 ? ' 외' : '') : '') + '</td></tr>');
    H.push('<tr><th>빈칸(□)</th><td>' + nfmt(withLac.length) + '건 · ' + nfmt(slots) + '자리' + (opts.dupeNote === false ? '' : ' <span class="none">(원문·판독문에 같은 자리가 겹치면 한 번만)</span>') + '</td><th>엔진</th><td>' + esc(ENGINE) + (opts.live ? ' (운영 서버 실시간 응답)' : ' (정적 스냅숏)') + '</td></tr>');
    H.push('</table>');

    H.push('<div class="warn"><b>이 메모를 쓰는 법</b> — ① 문서마다 <b>판독문(□ 포함)</b>·<b>번역</b>·<b>해제</b>를 그대로 실었습니다. ② <b>빈칸(□) 추정 근거</b>는 archive-tools의 <b>미확정 가설</b>이며 원문 판독이 아닙니다 — 후보·신뢰도·규칙 근거를 함께 적었으니, 인용·간행 전에는 원문 이미지에서 필획을 확인하세요. '
      + '③ 문서 끝의 <b>인용</b> 한 줄(KCI 참고문헌)과 <b>부록 A</b>의 BibTeX를 논문·보고서에 바로 붙일 수 있습니다. ④ 원문의 □는 지우거나 덮어쓰지 않았습니다.</div>');

    // 목차
    H.push('<h2>수록 문서 — ' + nfmt(docs.length) + '건</h2>');
    H.push('<table class="toc" cellspacing="0" cellpadding="4"><tr><th style="width:34px">번호</th><th style="width:74px">자료ID</th><th>문서명</th><th style="width:54px">연대</th><th style="width:23%">소장처</th><th style="width:38px">□</th></tr>');
    docs.forEach(function (d, i) {
      H.push('<tr><td>' + (i + 1) + '</td><td class="kbd">' + esc(d.id) + '</td><td>' + esc(d.t || '') + '</td><td>' + (originalYear(d) || '—') + '</td><td>' + esc(d.h || '') + '</td><td style="text-align:center">' + ((d.lc || []).length || '') + '</td></tr>');
    });
    H.push('</table>');

    // 본문
    H.push('<h2>발췌 — 문서별 판독·번역·해제·빈칸 근거</h2>');
    docs.forEach(function (d, i) {
      var n = i + 1;
      H.push('<div class="doc-sec">');
      H.push('<h2 style="border-bottom:1px solid #c9c0ac;font-size:10.5pt">' + n + '. ' + esc(d.t || d.id) + ' <span class="kbd" style="font-weight:400;color:#6b6357">' + esc(d.id) + '</span></h2>');
      H.push('<p class="src">' + [originalYear(d) ? originalYear(d) + '년' : '', d.ty, d.h, d.ep ? d.ep + ' 편' : '', d.et ? '「' + d.et + '」' : ''].filter(Boolean).map(esc).join(' · ')
        + (d.vw ? ' · <a href="' + esc(d.vw) + '">원본 뷰어</a>' : '') + '</p>');
      if (d.or) {
        H.push('<h3>원문(판독 전) — □ 그대로</h3>');
        H.push('<div class="box orig">' + nl2br(d.or) + '</div>');
      }
      if (d.rd && d.rd !== d.or) {
        H.push('<h3>판독문</h3><p class="hanja" style="font-size:10.5pt;line-height:1.85">' + nl2br(d.rd) + '</p>');
      }
      if (d.tr) H.push('<h3>번역</h3><p>' + nl2br(d.tr) + '</p>');
      if (d.sm) H.push('<h3>요약</h3><p>' + nl2br(d.sm) + '</p>');
      if (d.nt) H.push('<h3>해제</h3><p>' + nl2br(d.nt) + '</p>');
      if (!d.or && !d.rd && !d.tr && !d.nt) H.push('<p class="none">이 문서의 판독·번역·해제 전문은 이 색인에 없습니다 — 자료관 원본과 체험실에서 확인하세요.</p>');

      H.push('<h3>빈칸(□) 추정 근거</h3>');
      if (!(d.lc || []).length) {
        H.push('<p class="none">본문(원문·판독문)에 □(빈칸)가 없습니다 — 끝까지 읽힌 문서입니다.</p>');
      } else {
        H.push('<table class="lac" cellspacing="0" cellpadding="4"><tr><th class="slot">자리(문맥)</th><th class="cand">후보</th><th class="conf">신뢰도</th><th>근거</th></tr>');
        d.lc.forEach(function (it) {
          var where = '<span class="hanja">' + esc(it.p || '—') + '</span>' + (it.f === 'read' ? ' <span class="none">(판독문)</span>' : '');
          if (!it.c.length) {
            H.push('<tr><td class="slot">' + where + '</td><td class="cand">—</td><td class="conf">—</td><td>'
              + (it.u ? esc(it.u.l) : '근거가 부족해 엔진이 비워 둔 자리입니다.') + (it.w ? ' <span class="none">' + esc(it.w) + '</span>' : '') + '</td></tr>');
            return;
          }
          it.c.forEach(function (c, ci) {
            H.push('<tr>'
              + (ci === 0 ? '<td class="slot" rowspan="' + it.c.length + '">' + where + (it.w ? '<br><span class="none">' + esc(it.w) + '</span>' : '') + '</td>' : '')
              + '<td class="cand"><span class="hanja" style="font-size:11.5pt">' + esc(c.t) + '</span></td>'
              + '<td class="conf">' + esc(c.l || '') + ' ' + (c.s != null ? esc(c.s) : '') + '</td>'
              + '<td>' + (c.b && c.b.length ? esc(c.b[0]) : '—') + '</td></tr>');
          });
        });
        H.push('</table>');
        H.push('<p class="none">신뢰도 <b>높음</b>도 확정이 아닙니다. 원문 이미지의 필획과 대조해 사람이 판정하세요.</p>');
      }
      H.push('<p class="cite"><b>인용(KCI 참고문헌)</b> — ' + esc(formats(d).kci.split('\n')[1] || '') + '</p>');
      H.push('</div>');
    });

    // 부록 A — BibTeX
    H.push('<h2>부록 A — 이 묶음의 BibTeX (' + nfmt(docs.length) + '건)</h2>');
    H.push('<p class="note">아래 블록을 그대로 복사해 <span class="kbd">.bib</span> 파일로 저장하면 Zotero·EndNote·biblatex에서 읽을 수 있습니다. 같은 내용을 파일로도 받을 수 있습니다 — 전시관의 「📚 BibTeX(.bib)」.</p>');
    H.push('<pre style="font-family:\'D2Coding\',Consolas,monospace;font-size:8pt;line-height:1.55;white-space:pre-wrap;border:1px solid #c9c0ac;background:#faf6ec;padding:8px">'
      + esc(docs.map(function (d) { return formats(d).bib; }).join('\n\n')) + '</pre>');

    // 부록 B — 출처·한계
    H.push('<h2>부록 B — 출처 · 라이선스 · 한계</h2>');
    H.push('<p class="note"><b>원문</b> 한국학중앙연구원 한국고문서자료관 소장 자료를 바탕으로 한 「고문서 한 장」 큐레이션입니다. 고문서 이미지의 재사용은 소장처의 동의가 필요합니다. '
      + '<b>텍스트</b> 판독·번역·해제·해설은 CC BY 4.0, 코드는 MIT입니다.<br>'
      + '<b>빈칸 추정</b> ' + esc(ENGINE) + ' — 근거 10채널(① 관용구 ② 날짜·관직·수량 정형 ③ 전거·경전 ④ 코퍼스 교차 ⑤ 원문 이미지 ⑥ 잔획·부수 ⑦ 문서 내부 대조 ⑧ 같은 편·문서 교차 ⑨ 미해결 이유 ⑩ 국역·해제 대조). 후보는 확정 판독이 아닙니다.<br>'
      + '<b>한계</b> 판독·번역·해제는 사람 대조 전 초안입니다. 연대 미상 문서가 있고, □가 몰린 자리는 엔진이 후보를 내지 않습니다(미해결).<br>'
      + '<b>이 파일</b> archive-tools ' + esc(CANON) + ' · ' + esc(opts.stamp || TODAY) + ' 생성 · 브라우저에서만 만들어 서버로 보낸 내용 없음.</p>');
    H.push('<p class="foot">© 2026 ' + esc(AUTHOR) + ' · archive-tools · 「고문서 한 장」 · MIT License · 자료 ' + nfmt(docs.length) + '건 · ' + esc(ENGINE) + '</p>');
    H.push('</body></html>');
    return H.join('\n');
  }

  function memo(docs, opts) {
    return new Promise(function (resolve) {
      var stamp = new Date();
      var o = {};
      for (var k in (opts || {})) o[k] = opts[k];
      o.stamp = o.stamp || TODAY + ' ' + pad(stamp.getHours(), 2) + ':' + pad(stamp.getMinutes(), 2);
      var html = memoHTML(docs, o);
      var name = fname('고문서_연구메모', o.slug || o.title, 'doc');
      var bytes = save(name, html, 'application/msword', true);
      resolve({ name: name, bytes: bytes });
    });
  }

  window.ArchiveCite = {
    CANON: CANON,
    ENGINE: ENGINE,
    TODAY: TODAY,
    loadIndex: loadIndex,
    records: records,
    formats: formats,
    open: open,
    close: close,
    memo: memo,
    memoHTML: memoHTML,
    downloadBib: downloadBib,
    downloadRis: downloadRis,
    _esm: { bucketOf: bucketOf, epNo: epNo }
  };
})();
