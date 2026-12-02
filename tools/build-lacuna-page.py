#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""presentation/lacuna.html 생성 — 「읽지 못한 글자(□) 추정 체험관」.

문서 목록(□가 있는 191건)을 페이지에 심고, 라이브 MCP 엔드포인트의 curation_lacuna 를
브라우저 fetch(JSON-RPC)로 직접 부른다. 오프라인·CORS 차단이면 대체 안내와 정적 예시를 보여 준다.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CURATION = os.path.join(ROOT, 'mcp', 'data', 'curation.json')
OUT = os.path.join(ROOT, 'presentation', 'lacuna.html')


def doc_list():
    """□가 있는 문서 목록 — curation.json에서 바로 센다(빌드 때마다 데이터와 함께 움직이게)."""
    import re
    payload = json.load(open(CURATION, encoding='utf-8'))
    rows = []
    for d in payload.get('docs') or []:
        text = (d.get('read') or '') + '\n' + (d.get('original') or '')
        runs = re.findall(r'[\u25a1\u25a2]+', text)
        if not runs:
            continue
        ref = f"{d['ep']}#{d['o']}" if d.get('ep') not in (None, '', 'None') else f"{d['slug']}#{d['o']}"
        rows.append({'r': ref, 't': (d.get('title') or '')[:44], 'y': d.get('type') or '', 'n': len(runs)})
    rows.sort(key=lambda x: (-x['n'], x['r']))
    return rows


DOCS = doc_list()

# 정적 대체 예시 — 라이브 호출이 막힐 때 보여 주는 최소 결과(EP.02#2 실측값)
SAMPLE = {
    "ref": "EP.02#2",
    "title": "1901년 유원성(柳顯聲) 차첩",
    "meta": "차첩 · 1901 · EP.02 · 빈칸 2자리(field=all)",
    "items": [
        {
            "meta": "1번째 줄 7번째 글자 · 연속 1자",
            "context": "陰曆八月二十⟦□⟧行",
            "note": "경효전은 1895년 세상을 떠난 명성황후의 신위를 모신 혼전이고, 날짜 '二十' 다음 글자는 먹 얼룩에 가렸으나 명성황후의 기일인 음력 8월 20일로 보입니다.",
            "best": {"ch": "日", "conf": "높음", "score": "0.62",
                     "ev": "② 날짜·간지·관직·수량 day-haeng(날짜(일) + 거행): …日行은 '그날 거행'의 정형"},
            "alts": [("一", "낮음", "0.26"), ("二", "낮음", "0.232")],
            "img": "https://changgi.github.io/archive-tools-next/iiif/gyeongseongdang-chajeong/02.jpg",
        },
    ],
    "warn": "미확정 참고용 가설이며 원문 판독이 아닙니다 — 원문 이미지 대조와 사람 검토 없이 인용·전시·간행에 쓰지 않는다.",
}

HTML = r"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>읽지 못한 글자(□) 추정 체험관 — 「고문서 한 장」</title>
<meta name="description" content="훼손된 조선시대 고문서의 빈칸(□)에 후보 글자·신뢰도·근거·원문 이미지를 붙여 보는 실시간 체험관. 원격 MCP 도구 curation_lacuna를 브라우저에서 직접 부릅니다.">
<meta name="theme-color" content="#07080B">
<meta property="og:title" content="읽지 못한 글자(□) 추정 체험관 — 「고문서 한 장」">
<meta property="og:description" content="756자리 빈칸 가운데 339자리에 근거 붙은 후보 — 규칙 64종 · 잔획·부수 단서 · 신뢰도 · 원문 IIIF 이미지">
<meta property="og:type" content="website">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%2307080B'/%3E%3Crect x='13' y='9' width='38' height='46' rx='2' fill='%23EFE3C8'/%3E%3Cpath d='M20 19h24M20 27h24M20 35h17' stroke='%23C08B4C' stroke-width='3.4' stroke-linecap='round'/%3E%3C/svg%3E">
<style>
:root{
  color-scheme:dark;
  --ink:#07080B; --ink-2:#0C0E13; --paper:#F3EBDB; --paper-2:rgba(243,235,219,.78);
  --muted:rgba(243,235,219,.66); --gold:#E6BC82; --gold-l:#F7DDB1; --gold-d:#A87C46;
  --jade:#9AD6C6; --line:rgba(224,180,120,.22); --glass:rgba(24,21,17,.5);
  --serif:'Noto Serif KR','Nanum Myeongjo','Apple SD Gothic Neo','Malgun Gothic',serif;
  --sans:'Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',system-ui,sans-serif;
  --mono:ui-monospace,SFMono-Regular,Menlo,'Plex Mono',monospace;
}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;color:var(--paper);background:var(--ink);font-family:var(--sans);line-height:1.75;
  -webkit-font-smoothing:antialiased;word-break:keep-all;overflow-wrap:break-word}
body:before{content:"";position:fixed;inset:0;z-index:-2;pointer-events:none;
  background:
    radial-gradient(58% 40% at 80% -8%, rgba(224,176,110,.14), rgba(224,176,110,0) 62%),
    radial-gradient(46% 40% at 4% 14%, rgba(110,170,186,.07), rgba(110,170,186,0) 66%),
    radial-gradient(90% 70% at 50% 108%, rgba(160,110,60,.11), rgba(160,110,60,0) 60%),
    linear-gradient(180deg,#05060A 0%,#07080B 42%,#050508 100%)}
body:after{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:.05;
  background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3'/></filter><rect width='140' height='140' filter='url(%23n)' opacity='0.5'/></svg>")}
a{color:var(--gold-l);text-decoration:none}
a:hover{color:#ffedc8}
a:focus-visible,button:focus-visible,select:focus-visible,summary:focus-visible,textarea:focus-visible,input:focus-visible{outline:2px solid var(--gold);outline-offset:3px}
.wrap{max-width:960px;margin:0 auto;padding:clamp(20px,4vw,44px) max(clamp(16px,4vw,36px),env(safe-area-inset-right)) 64px max(clamp(16px,4vw,36px),env(safe-area-inset-left))}
.skip{position:absolute;left:-9999px;top:0;padding:10px 14px;background:#15120e;color:var(--paper);border:1px solid var(--gold);border-radius:3px;z-index:9}
.skip:focus{left:12px;top:12px}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:clamp(18px,3vw,30px)}
.brand{display:flex;align-items:center;gap:11px}
.brand .seal{width:32px;height:32px;display:grid;place-items:center;border:1px solid rgba(224,180,120,.6);
  border-radius:2px;color:var(--gold-l);font-family:var(--serif);font-size:16px;background:rgba(224,180,120,.08)}
.brand b{display:block;font-family:var(--serif);font-size:15px;letter-spacing:.02em}
.brand i{display:block;font-style:normal;font-size:11.5px;letter-spacing:.18em;color:var(--muted)}
.top .back{font-size:12px;letter-spacing:.12em;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:8px 13px;min-height:36px;display:inline-flex;align-items:center}
.top .back:hover{color:var(--gold-l);border-color:rgba(224,180,120,.5)}
.eyebrow{margin:0 0 8px;font-size:12px;letter-spacing:.2em;color:var(--gold);text-transform:uppercase}
h1{margin:0 0 10px;font-family:var(--serif);font-weight:600;font-size:clamp(25px,5.2vw,38px);line-height:1.32;letter-spacing:-.01em}
h1 small{display:block;margin-top:8px;font-family:var(--sans);font-size:clamp(13px,2.6vw,15px);font-weight:400;color:var(--muted);letter-spacing:.01em;line-height:1.6}
.lede{margin:10px 0 18px;font-size:clamp(14.5px,2.6vw,16px);color:var(--paper-2);max-width:64ch}
.facts{list-style:none;display:flex;flex-wrap:wrap;gap:8px;margin:0 0 26px;padding:0}
.facts li{font-size:12.5px;color:var(--paper-2);border:1px solid var(--line);border-radius:999px;
  padding:7px 12px;background:rgba(255,255,255,.02);min-height:32px;display:inline-flex;align-items:center;gap:5px}
.facts b{color:var(--gold-l);font-variant-numeric:tabular-nums}

.panel{border:1px solid var(--line);border-radius:12px;background:
  linear-gradient(180deg,rgba(28,24,19,.72),rgba(12,11,9,.72));padding:clamp(14px,3vw,22px);
  box-shadow:0 30px 60px -50px rgba(0,0,0,.9)}
.panel + .panel{margin-top:18px}
.panel h2{margin:0 0 4px;font-family:var(--serif);font-size:clamp(17px,3vw,20px);font-weight:600}
.panel .sub{margin:0 0 14px;font-size:13px;color:var(--muted)}

.chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px;padding:0;list-style:none}
.chip{appearance:none;cursor:pointer;font:inherit;font-size:13px;color:var(--paper);background:rgba(224,180,120,.07);
  border:1px solid rgba(224,180,120,.34);border-radius:999px;padding:9px 14px;min-height:40px;
  display:inline-flex;align-items:center;gap:7px;transition:background .18s,border-color .18s,transform .18s}
.chip:hover{background:rgba(224,180,120,.16);border-color:rgba(224,180,120,.6)}
.chip b{font-family:var(--serif);color:var(--gold-l);font-weight:600}
.chip[aria-pressed="true"]{background:rgba(224,180,120,.24);border-color:var(--gold);color:#fff}

.picker{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:end}
.modes{display:flex;gap:6px;margin:0 0 14px;padding:5px;border:1px solid var(--line);border-radius:999px;background:rgba(255,255,255,.02)}
.modes button{appearance:none;flex:1 1 0;min-height:44px;cursor:pointer;font:inherit;font-size:13.5px;color:var(--paper-2);
  background:none;border:1px solid transparent;border-radius:999px;padding:8px 12px;transition:background .18s,border-color .18s}
.modes button:hover{color:var(--gold-l)}
.modes button[aria-selected="true"]{background:rgba(224,180,120,.2);border-color:rgba(224,180,120,.6);color:#fff;font-weight:600}
.row{display:grid;grid-template-columns:minmax(0,1fr);gap:4px;margin:0 0 12px}
fieldset.cluebox{border:0;padding:0;margin:0 0 14px;min-width:0}
fieldset.cluebox legend{padding:0;margin-bottom:8px}
fieldset.cluebox .chips{margin-bottom:10px}
textarea{width:100%;font:inherit;font-size:16px;line-height:1.7;color:var(--paper);background:#100E0B;
  border:1px solid rgba(224,180,120,.32);border-radius:8px;padding:12px;min-height:96px;resize:vertical;
  font-family:var(--serif);letter-spacing:.02em}
textarea::placeholder{color:rgba(243,235,219,.46)}
.count{margin:6px 0 12px;font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
.docrow{display:block;width:100%;text-align:left;font:inherit;font-size:14px;color:var(--paper);
  background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.08);border-radius:8px;
  padding:10px 12px;margin:0 0 8px;min-height:46px;cursor:pointer}
.docrow:hover{background:rgba(224,180,120,.1);border-color:rgba(224,180,120,.4)}
.docrow b{color:var(--gold-l);font-family:var(--mono);font-size:12.5px;margin-right:6px}
.docrow .best{display:block;margin-top:4px;font-size:12.5px;color:var(--paper-2)}
.inputline{margin:0 0 12px;padding:10px 12px;border-radius:8px;background:rgba(243,235,219,.05);border:1px solid rgba(243,235,219,.08);
  font-family:var(--serif);font-size:15px;line-height:1.8;color:var(--paper-2);word-break:break-all}
label.field{display:block;font-size:12.5px;color:var(--muted);margin-bottom:6px;letter-spacing:.02em}
select,input[type=text]{width:100%;font:inherit;font-size:14px;color:var(--paper);background:#100E0B;
  border:1px solid rgba(224,180,120,.32);border-radius:8px;padding:11px 12px;min-height:46px}
select{appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8'%3E%3Cpath d='M1 1l5 5 5-5' fill='none' stroke='%23E6BC82' stroke-width='1.6'/%3E%3C/svg%3E");
  background-repeat:no-repeat;background-position:right 14px center;padding-right:38px}
.go{appearance:none;cursor:pointer;font:inherit;font-size:14px;font-weight:600;color:#1b1409;
  background:linear-gradient(180deg,#F0CE97,#D8A869);border:1px solid #E6BC82;border-radius:8px;
  padding:11px 20px;min-height:46px;white-space:nowrap;transition:filter .18s,transform .18s}
.go:hover{filter:brightness(1.06)}
.go:active{transform:translateY(1px)}
.go[disabled]{opacity:.55;cursor:progress}

.status{display:flex;align-items:center;gap:8px;margin:14px 0 0;font-size:12.5px;color:var(--muted);flex-wrap:wrap}
.dot{width:8px;height:8px;border-radius:50%;background:var(--muted);box-shadow:0 0 0 3px rgba(255,255,255,.04)}
.dot.live{background:#7FD8A8;box-shadow:0 0 0 3px rgba(127,216,168,.16)}
.dot.fallback{background:#E6BC82;box-shadow:0 0 0 3px rgba(230,188,130,.16)}
code{font-family:var(--mono);font-size:.92em;color:var(--gold-l);background:rgba(224,180,120,.09);
  padding:1px 5px;border-radius:4px}

.result{margin-top:20px}
.doc-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px 12px;padding-bottom:12px;border-bottom:1px solid var(--line);margin-bottom:14px}
.doc-head .ref{font-family:var(--mono);font-size:13px;color:var(--gold-l);border:1px solid rgba(224,180,120,.35);
  border-radius:5px;padding:3px 8px;background:rgba(224,180,120,.08)}
.doc-head h3{margin:0;font-family:var(--serif);font-size:clamp(16px,3vw,19px);font-weight:600;line-height:1.45}
.doc-head .meta{font-size:12.5px;color:var(--muted)}

.item{border:1px solid rgba(224,180,120,.16);border-radius:10px;padding:14px;background:rgba(255,255,255,.015)}
.item + .item{margin-top:12px}
.item .where{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--muted);margin-bottom:8px}
.ctx{font-family:var(--serif);font-size:clamp(17px,4vw,22px);line-height:1.9;letter-spacing:.02em;
  padding:10px 12px;border-radius:8px;background:rgba(243,235,219,.05);border:1px solid rgba(243,235,219,.08);
  word-break:break-all;overflow-wrap:anywhere}
.ctx mark{background:rgba(224,180,120,.24);color:#fff;border:1px dashed rgba(224,180,120,.7);border-radius:4px;
  padding:0 4px;font-weight:600}
.note{margin:10px 0 0;font-size:13px;color:var(--paper-2);border-left:2px solid rgba(224,180,120,.45);padding-left:10px}
.cands{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:8px}
.cand{display:grid;grid-template-columns:auto auto 1fr;gap:10px 12px;align-items:start;
  padding:10px 12px;border-radius:8px;background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.05)}
.cand.best{background:rgba(224,180,120,.10);border-color:rgba(224,180,120,.42)}
.cand .ch{font-family:var(--serif);font-size:26px;line-height:1.2;color:#fff;min-width:1.4em;text-align:center}
.cand .conf{font-size:11.5px;letter-spacing:.04em;border-radius:999px;padding:4px 9px;white-space:nowrap;
  border:1px solid currentColor;align-self:center}
.conf.high{color:#8FE0B4}.conf.mid{color:#9AD6C6}.conf.low{color:rgba(243,235,219,.72)}
.conf.none{color:rgba(243,235,219,.5)}
.cand .body{min-width:0}
.cand .score{font-family:var(--mono);font-size:11.5px;color:var(--muted);margin-left:6px}
.cand .ev{margin:2px 0 0;font-size:12.5px;color:var(--paper-2);line-height:1.65}
.altline{margin:10px 0 0;font-size:12.5px;color:var(--muted)}
.altline b{color:var(--paper-2);font-weight:600}
.links{margin:10px 0 0;display:flex;flex-wrap:wrap;gap:8px}
.links a{font-size:12px;border:1px solid var(--line);border-radius:6px;padding:6px 10px;min-height:30px;display:inline-flex;align-items:center}
.links a:hover{border-color:rgba(224,180,120,.55);background:rgba(224,180,120,.08)}

.warnbox{margin:14px 0 0;padding:12px 14px;border-radius:8px;border:1px solid rgba(224,180,120,.3);
  background:rgba(224,180,120,.06);font-size:13px;color:var(--paper-2)}
.warnbox b{color:var(--gold-l)}
details.raw{margin-top:14px;border-top:1px solid var(--line);padding-top:12px}
details.raw summary{cursor:pointer;font-size:12.5px;color:var(--muted);min-height:24px;display:flex;align-items:center}
details.raw pre{margin:10px 0 0;white-space:pre-wrap;word-break:break-all;font-family:var(--mono);font-size:12px;
  line-height:1.7;color:var(--paper-2);background:#0B0A08;border:1px solid var(--line);border-radius:8px;padding:12px;max-height:340px;overflow:auto}
.empty{padding:22px;text-align:center;color:var(--muted);font-size:13.5px;border:1px dashed var(--line);border-radius:10px}
.spin{display:inline-block;width:13px;height:13px;border:2px solid rgba(27,20,9,.3);border-top-color:#1b1409;border-radius:50%;animation:sp .8s linear infinite;margin-right:7px}
@keyframes sp{to{transform:rotate(360deg)}}
.principle{margin-top:22px;display:grid;gap:10px}
.principle li{font-size:13px;color:var(--paper-2)}
.principle b{color:var(--gold-l)}
footer{margin-top:30px;padding-top:16px;border-top:1px solid var(--line);font-size:12px;color:var(--muted);
  display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;line-height:1.9}
@media (max-width:560px){
  .top .back{display:none}
  h1 small{font-size:13px}
  .picker{grid-template-columns:1fr}
  .go{width:100%}
  .cand{grid-template-columns:auto 1fr;gap:6px 10px}
  .cand .conf{grid-column:2;justify-self:start;margin-top:-2px}
  .cand .body{grid-column:1 / -1}
  .ctx{font-size:18px;line-height:1.95;padding:10px}
  footer{line-height:2}
}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto}}
</style>
</head>
<body>
<a class="skip" href="#main">본문으로 건너뛰기</a>
<div class="wrap">

  <div class="top">
    <div class="brand">
      <div class="seal" aria-hidden="true">闕</div>
      <div><b>고문서 한 장</b><i>READ THE MISSING GLYPH</i></div>
    </div>
    <a class="back" href="./index.html">← 발표 허브로</a>
  </div>

  <header>
    <p class="eyebrow">실시간 체험 · curation_lacuna</p>
    <h1>읽지 못한 글자(□) 추정 체험관
      <small>먹 얼룩·마모로 비어 버린 자리에 — 근거와 신뢰도를 붙인 후보를 붙여 봅니다</small>
    </h1>
    <p class="lede">
      200편 726건의 조선시대 고문서에는 훼손으로 읽지 못한 자리(<code>□</code>)가 <b>756</b>곳 있습니다.
      13번째 도구 <code>curation_lacuna</code>는 그 자리의 앞뒤 문맥·문서 유형·같은 코퍼스의 다른 구절을 대조해
      후보 글자와 근거·신뢰도·원문 이미지 주소를 냅니다. 원문의 <code>□</code>는 한 글자도 고치지 않습니다.
      아래에서 바로 불러 보세요 — 이 페이지는 운영 중인 MCP 서버를 브라우저에서 직접 호출합니다.
      코퍼스에 없는 한문도 <b>「직접 한문 입력 테스트」</b>에 넣으면 같은 엔진이 규칙 64종과 코퍼스 748건을 대조해 즉시 추론합니다.
      흐릿하게 남은 부수·필획(<code>氵</code>·<code>亻</code>·<code>艹</code>)이나 총획(<code>10획</code>)을 알려 주면
      <b>⑥ 잔획·부수 단서</b>로 후보를 좁혀, 보이는 흔적과 어긋나는 후보를 뒤로 보냅니다.
    </p>
    <ul class="facts">
      <li>빈칸 <b>756</b>자리</li>
      <li>자동 후보 <b>339</b>자리</li>
      <li>신뢰도 높음 <b>12</b></li>
      <li>규칙 <b>64</b>종</li>
      <li>잔획 단서 <b>⑥</b></li>
      <li>임의 텍스트 <b>즉시</b></li>
      <li>원문 변경 <b>0</b>건</li>
      <li>라이브 <b>MCP</b></li>
    </ul>
  </header>

  <main id="main">
    <div class="modes" role="tablist" aria-label="보는 방식">
      <button type="button" role="tab" id="tabDoc" aria-selected="true" aria-controls="panelDoc">문서에서 찾기</button>
      <button type="button" role="tab" id="tabText" aria-selected="false" aria-controls="panelText">직접 한문 입력 테스트</button>
    </div>

    <section class="panel" id="panelDoc" role="tabpanel" aria-labelledby="tabDoc">
      <h2 id="pick">어느 빈칸을 볼까요</h2>
      <p class="sub">대표 사례를 누르거나, <code>□</code>가 있는 문서 191건 가운데 하나를 고르세요. 주소에 <code>?id=EP.145#1</code>·<code>?ep=2</code>를 붙이면 그 문서·편이 바로 열립니다.</p>

      <ul class="chips" id="chips">
        <li><button class="chip" type="button" data-ref="EP.02#2" aria-pressed="false"><b>EP.02#2</b> 기일 날짜 · 日行</button></li>
        <li><button class="chip" type="button" data-ref="EP.145#1" aria-pressed="false"><b>EP.145#1</b> 겸임 관직 · 防禦使</button></li>
        <li><button class="chip" type="button" data-ref="EP.130#2" aria-pressed="false"><b>EP.130#2</b> 연호 · 康熙</button></li>
        <li><button class="chip" type="button" data-ref="EP.08#7" aria-pressed="false"><b>EP.08#7</b> 날짜 · 二十一日</button></li>
      </ul>

      <div class="picker">
        <div>
          <label class="field" for="doc">문서 고르기 — □가 있는 191건</label>
          <select id="doc"></select>
        </div>
        <button class="go" id="go" type="button">빈칸 추정하기</button>
      </div>
    </section>

    <section class="panel" id="panelText" role="tabpanel" aria-labelledby="tabText" hidden>
      <h2>직접 한문 입력 테스트</h2>
      <p class="sub">코퍼스에 없는 문서도 됩니다 — <code>□</code>를 넣은 한문을 넣으면 규칙 64종과 코퍼스 748건의 문맥을 대조해 즉시 후보를 냅니다(최대 2,000자 · <code>□</code> 필수). 원문은 고치지 않습니다.</p>

      <ul class="chips" id="presets">
        <li><button class="chip" type="button" data-text="兼□□使爲差定事" data-type="전령"><b>관직</b> 兼□□使 → 防禦</button></li>
        <li><button class="chip" type="button" data-text="伏□ 尊照 上狀" data-type="간찰"><b>간찰</b> 伏□ → 惟</button></li>
        <li><button class="chip" type="button" data-text="贈嘉善大夫 □曹參判兼同知經筵" data-type="추증교지"><b>육조</b> □曹 → 吏</button></li>
        <li><button class="chip" type="button" data-text="陰曆八月二十□行 景孝殿忌辰祭" data-type="차첩"><b>날짜</b> 二十□行 → 日</button></li>
        <li><button class="chip" type="button" data-text="崇禎紀元後四乙卯三月□日" data-type="" data-clue="1획"><b>잔획</b> 1획 → 一</button></li>
      </ul>

      <div class="row">
        <label class="field" for="ta">한문 입력 — 읽지 못한 자리를 □로</label>
        <textarea id="ta" rows="3" maxlength="2000" spellcheck="false" lang="zh" placeholder="예: 兼□□使爲差定事"></textarea>
        <p class="count"><span id="cnt">0</span> / 2,000자 · <kbd>Ctrl</kbd>+<kbd>Enter</kbd>로 바로 추정</p>
        <label class="field" for="ty">문서 유형(선택 — 규칙을 좁힐 때)</label>
        <input id="ty" type="text" maxlength="20" placeholder="예: 전령 · 간찰 · 차첩 · 소지">
      </div>

      <fieldset class="cluebox">
        <legend class="field">⑥ 잔획·부수 단서(선택) — 흐릿하게 보이는 부수·변방·총획</legend>
        <ul class="chips" id="clues" role="group" aria-label="잔획·부수 단서">
          <li><button class="chip" type="button" data-clue="" aria-pressed="true">없음</button></li>
          <li><button class="chip" type="button" data-clue="氵" aria-pressed="false"><b>氵</b> 물수변</button></li>
          <li><button class="chip" type="button" data-clue="亻" aria-pressed="false"><b>亻</b> 사람인변</button></li>
          <li><button class="chip" type="button" data-clue="訁" aria-pressed="false"><b>訁</b> 말씀언</button></li>
          <li><button class="chip" type="button" data-clue="辶" aria-pressed="false"><b>辶</b> 책받침</button></li>
          <li><button class="chip" type="button" data-clue="日" aria-pressed="false"><b>日</b> 날일</button></li>
          <li><button class="chip" type="button" data-clue="木" aria-pressed="false"><b>木</b> 나무목</button></li>
          <li><button class="chip" type="button" data-clue="艹" aria-pressed="false"><b>艹</b> 초두머리</button></li>
          <li><button class="chip" type="button" data-clue="忄" aria-pressed="false"><b>忄</b> 마음심</button></li>
        </ul>
        <label class="field" for="clueCustom">직접 입력 — 부수 글자·이름·총획 (예: 石 · 삼수변 · 8획)</label>
        <input id="clueCustom" type="text" maxlength="20" placeholder="예: 氵 10획" autocomplete="off">
        <p class="count">단서에 맞는 후보를 앞에 놓습니다. 맞는 후보가 없으면 억지로 끼워 맞추지 않고 그대로 알립니다.</p>
      </fieldset>

      <button class="go" id="goText" type="button">임의 텍스트로 추정하기</button>
    </section>

    <section class="panel result" id="resultPanel" aria-live="polite" aria-labelledby="resTitle">
      <h2 id="resTitle">추정 결과</h2>
      <p class="sub" id="resSub">도구가 돌려준 응답을 그대로 풀어서 보여 줍니다. 모든 후보는 <b>미확정 가설</b>입니다.</p>
      <p class="status" id="status">
        <span class="dot" id="dot" aria-hidden="true"></span>
        <span id="statusText">아직 호출하지 않았습니다 — 사례를 누르면 운영 서버에 바로 묻습니다.</span>
      </p>
      <div id="result">
        <div class="empty">문서를 고르거나 임의의 한문을 넣으면 이 자리에 문맥 ⟦□⟧ · 후보 · 근거 · 원문 이미지가 나타납니다.</div>
      </div>
    </section>

    <section class="panel">
      <h2>이 도구가 지키는 것</h2>
      <ul class="principle">
        <li><b>원문 불변</b> — <code>□</code>를 지우거나 덮어쓰지 않습니다. 도구에는 원문을 되쓰는 옵션이 아예 없습니다.</li>
        <li><b>같은 엔진</b> — 문서로 찾든 임의 텍스트를 넣든 같은 엔진이 같은 규칙·같은 점수로 답합니다(파이썬·자바스크립트 대조 불일치 0건).</li>
        <li><b>잔획 단서</b> — 흐릿하게 남은 부수(氵·亻·艹)나 총획(10획)을 주면 ⑥ 근거로 맞는 글자를 앞에 놓습니다. 맞는 후보가 없으면 끼워 맞추지 않고 그대로 알립니다.</li>
        <li><b>근거 우선</b> — 연호·간지·육조·품계·단위 같은 폐쇄집합, 간찰·소지의 투식, 같은 코퍼스의 다른 구절, 문서 유형을 함께 봅니다.</li>
        <li><b>신뢰도 표시</b> — 높음도 확정이 아닙니다. 일치한 문맥의 길이와 지지 문서 수로 등급만 나눕니다(높음 0.62 · 중간 0.38 이상).</li>
        <li><b>이미지 연결</b> — 모든 후보에 원문 IIIF 이미지·캔버스·자료관 뷰어 주소를 붙여, 사람이 필획을 확인하게 합니다.</li>
        <li><b>같은 답</b> — 파이썬 판(<code>plugins/lacuna-inference</code>)과 자바스크립트 판(이 서버)이 748건 전 문서에서 같은 결과를 냅니다(불일치 0건).</li>
      </ul>
    </section>
  </main>

  <footer>
    <span>운영 엔드포인트 <code>archive-tools-mcp.vercel.app/api/mcp</code></span>
    <span class="sep">·</span>
    <a href="./index.html">발표 허브</a>
    <span class="sep">·</span>
    <a href="https://github.com/changgi/archive-tools">github.com/changgi/archive-tools</a>
    <span class="sep">·</span>
    <span>MIT License · 참가 송창기</span>
  </footer>
</div>

<script id="docData" type="application/json">__DOCS__</script>
<script id="sampleData" type="application/json">__SAMPLE__</script>
<script>
(function () {
  'use strict';
  var ENDPOINT = 'https://archive-tools-mcp.vercel.app/api/mcp';
  var DOCS = JSON.parse(document.getElementById('docData').textContent);
  var SAMPLE = JSON.parse(document.getElementById('sampleData').textContent);
  var MAXLEN = 2000;
  var $ = function (id) { return document.getElementById(id); };
  var sel = $('doc'), chips = $('chips'), result = $('result'), dot = $('dot'), statusText = $('statusText'), go = $('go');
  var ta = $('ta'), ty = $('ty'), goText = $('goText'), cnt = $('cnt'), presets = $('presets');
  var clues = $('clues'), clueCustom = $('clueCustom');
  var tabDoc = $('tabDoc'), tabText = $('tabText'), panelDoc = $('panelDoc'), panelText = $('panelText');
  var resTitle = $('resTitle'), resSub = $('resSub');
  var mode = 'doc', busy = false, current = null, clueSel = '';

  // ── 문서 목록 채우기 ──────────────────────────────────────────────
  DOCS.sort(function (a, b) { return (b.n || 0) - (a.n || 0) || (a.r < b.r ? -1 : 1); });
  sel.innerHTML = DOCS.map(function (d) {
    var label = d.r + ' · ' + (d.t || '') + ' — □ ' + d.n + '자리';
    return '<option value="' + d.r.replace(/"/g, '&quot;') + '">' + escapeHtml(label) + '</option>';
  }).join('');

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function setStatus(kind, text) {
    dot.className = 'dot' + (kind ? ' ' + kind : '');
    statusText.innerHTML = text;
  }

  function setBusy(b) {
    busy = b;
    go.disabled = b;
    goText.disabled = b;
  }

  // ⑥ 잔획·부수 단서 — 칩과 직접 입력을 한 값으로 모은다(직접 입력이 이긴다).
  function clueValue() {
    var custom = (clueCustom.value || '').trim();
    return custom || clueSel || '';
  }

  function applyClue(value) {
    var v = (value || '').trim();
    var hit = null;
    Array.prototype.forEach.call(clues.querySelectorAll('.chip'), function (b) {
      if (b.getAttribute('data-clue') === v) hit = b;
    });
    clueSel = hit ? v : '';
    Array.prototype.forEach.call(clues.querySelectorAll('.chip'), function (b) {
      b.setAttribute('aria-pressed', b === hit ? 'true' : 'false');
    });
    clueCustom.value = hit ? '' : v;
  }

  // ── MCP 호출 — JSON-RPC tools/call, Streamable HTTP(SSE 또는 JSON) ──
  function parseRpc(text) {
    var s = String(text || '').trim();
    if (!s) throw new Error('빈 응답');
    if (s.charAt(0) === '{' || s.charAt(0) === '[') return JSON.parse(s);
    var last = null;
    s.split(/\n\n/).forEach(function (block) {
      block.split('\n').forEach(function (line) {
        if (line.indexOf('data:') === 0) {
          try { last = JSON.parse(line.slice(5).trim()); } catch (e) {}
        }
      });
    });
    if (!last) throw new Error('SSE 응답을 읽지 못했습니다');
    return last;
  }

  function callLacuna(args) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 25000);
    return fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'MCP-Protocol-Version': '2025-06-18'
      },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 1, method: 'tools/call',
        params: { name: 'curation_lacuna', arguments: args }
      }),
      signal: ctrl.signal
    }).then(function (res) {
      return res.text().then(function (t) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        var msg = parseRpc(t);
        if (msg.error) throw new Error(msg.error.message || 'JSON-RPC 오류');
        var content = (msg.result && msg.result.content) || [];
        var txt = content.filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.text; }).join('\n');
        if (!txt) throw new Error('응답 본문이 비었습니다');
        return txt;
      });
    }).finally(function () { clearTimeout(timer); });
  }

  // ── 응답(사람이 읽는 보고) 파서 ───────────────────────────────────
  function parseReport(text) {
    var lines = String(text).split('\n');
    var out = { ref: '', title: '', meta: '', items: [], links: [], warn: [], notes: [], raw: text };
    var item = null, mode = 'best';
    var addLinks = function (arr, ln) {
      (ln.match(/https?:\/\/[^\s·]+/g) || []).forEach(function (u) { if (arr.indexOf(u) < 0) arr.push(u); });
    };
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i], m;
      if (/^\[[^\]]+\]\s/.test(ln) && !out.title) {
        m = ln.match(/^\[([^\]]+)\]\s*(.*)$/);
        out.ref = m[1]; out.title = m[2]; continue;
      }
      if (!out.meta && !item && ln.indexOf('·') > 0 && /빈칸|□/.test(ln)) { out.meta = ln; continue; }
      if ((m = ln.match(/^\s*(\d+)\)\s*(.*)$/))) {
        item = { where: m[2], context: '', note: '', clueNote: '', best: null, alts: [], links: [] };
        out.items.push(item); mode = 'best'; continue;
      }
      if (!item) {
        if (/^⑤/.test(ln.trim())) addLinks(out.links, ln);
        if (/^⑥/.test(ln.trim())) { out.clueLine = ln.trim(); continue; }
        if (/^미확정 추정 가설 — 원문 □ 불변/.test(ln)) { out.notes.push(ln.trim()); continue; }
        if (/^※/.test(ln.trim())) {
          if (/직접 입력한 텍스트라|미확정 추정 가설/.test(ln)) out.notes.push(ln.trim());
          else out.warn.push(ln.trim());
        }
        continue;
      }
      if ((m = ln.match(/^\s*문맥:\s*(.*)$/))) { item.context = m[1]; continue; }
      if ((m = ln.match(/^\s*⑥\s*(?:잔획·부수 단서)?\s*(.*)$/))) { item.clueNote = m[1]; continue; }
      if ((m = ln.match(/^\s*해제 단서:\s*(.*)$/))) { item.note = m[1]; continue; }
      if ((m = ln.match(/^\s*후보:\s*(\S+)\s*—\s*신뢰도\s*(\S+)\s*\(([^)]*)\)\s*$/))) {
        item.best = { ch: m[1], conf: m[2], score: m[3], ev: [] };
        mode = 'best'; continue;
      }
      if ((m = ln.match(/^\s*후보:\s*없음/))) { item.best = null; continue; }
      if ((m = ln.match(/^\s*근거\s+(.+)$/))) {
        if (mode === 'alt' && item.alts.length) item.alts[item.alts.length - 1].ev.push(m[1]);
        else if (item.best) item.best.ev.push(m[1]);
        continue;
      }
      if ((m = ln.match(/^\s*대안:\s*(.*)$/))) {
        m[1].split(/,\s*/).forEach(function (p) {
          var mm = p.match(/^(\S+)\s*—\s*신뢰도\s*(\S+)\s*\(?([^)]*)\)?/);
          if (mm) item.alts.push({ ch: mm[1], conf: mm[2], score: mm[3], ev: [] });
        });
        mode = 'alt'; continue;
      }
      if (/^⑤/.test(ln.trim())) { addLinks(item.links, ln); continue; }
      if (/^미확정 추정 가설 — 원문 □ 불변/.test(ln)) { out.notes.push(ln.trim()); continue; }
      if (/^※/.test(ln.trim())) {
        if (/직접 입력한 텍스트라|미확정 추정 가설/.test(ln)) out.notes.push(ln.trim());
        else out.warn.push(ln.trim());
      }
    }
    return out;
  }

  function confClass(c) { return c === '높음' ? 'high' : c === '중간' ? 'mid' : c === '낮음' ? 'low' : 'none'; }

  function linkLabel(u) {
    if (/viewer\.do/.test(u)) return '자료관 뷰어';
    if (/\/canvas\//.test(u)) return 'IIIF 캔버스';
    if (/\.(jpg|jpeg|png|tif)$/i.test(u)) return '원문 이미지';
    return '원문 링크';
  }

  function linkRow(urls) {
    var seen = {};
    var list = urls.filter(function (u) { if (seen[u]) return false; seen[u] = 1; return true; }).slice(0, 4);
    if (!list.length) return '';
    return '<div class="links">' + list.map(function (u) {
      return '<a href="' + escapeHtml(u) + '" target="_blank" rel="noopener">' + linkLabel(u) + ' ↗</a>';
    }).join('') + '</div>';
  }

  function renderParsed(d, inputText) {
    var html = '';
    html += '<div class="doc-head"><span class="ref">' + escapeHtml(d.ref || '—') + '</span>';
    html += '<h3>' + escapeHtml(d.title || '문서') + '</h3>';
    if (d.meta) html += '<span class="meta">' + escapeHtml(d.meta) + '</span>';
    html += '</div>';
    if (inputText) html += '<div class="inputline" lang="zh">' + escapeHtml(inputText) + '</div>';
    if (d.clueLine) html += '<p class="note">' + escapeHtml(d.clueLine) + '</p>';
    html += linkRow(d.links);
    d.items.forEach(function (it) {
      html += '<article class="item">';
      html += '<div class="where"><span>' + escapeHtml(it.where) + '</span></div>';
      if (it.context) {
        var ctx = escapeHtml(it.context).replace(/⟦([^⟧]*)⟧/g, '<mark>$1</mark>');
        html += '<div class="ctx" lang="ko">' + ctx + '</div>';
      }
      if (it.note) html += '<p class="note">' + escapeHtml(it.note) + '</p>';
      if (it.clueNote) html += '<p class="note">⑥ ' + escapeHtml(it.clueNote) + '</p>';
      html += '<ul class="cands">';
      if (it.best) {
        html += '<li class="cand best"><span class="ch">' + escapeHtml(it.best.ch) + '</span>';
        html += '<span class="conf ' + confClass(it.best.conf) + '">' + escapeHtml(it.best.conf) + '</span>';
        html += '<div class="body"><span class="score">신뢰도 점수 ' + escapeHtml(it.best.score) + '</span>';
        (it.best.ev || []).slice(0, 3).forEach(function (e) { html += '<p class="ev">' + escapeHtml(e) + '</p>'; });
        html += '</div></li>';
      } else {
        html += '<li class="cand"><span class="ch">?</span><span class="conf none">후보 없음</span>';
        html += '<div class="body"><p class="ev">자동 후보가 없습니다 — 원문 이미지를 보고 사람이 판독해야 하는 자리입니다.</p></div></li>';
      }
      html += '</ul>';
      if (it.alts.length) {
        html += '<p class="altline">대안 — ' + it.alts.map(function (a) {
          return '<b>' + escapeHtml(a.ch) + '</b>(' + escapeHtml(a.conf) + ')';
        }).join(' · ') + '</p>';
      }
      html += linkRow(it.links);
      html += '</article>';
    });
    if (!d.items.length) {
      html += '<div class="empty">' + escapeHtml(d.raw.split('\n').slice(0, 6).join(' ')) + '</div>';
    }
    if (d.notes.length) {
      html += '<p class="note">' + d.notes.slice(0, 2).map(escapeHtml).join(' ') + '</p>';
    }
    var warn = d.warn.filter(function (w) { return w.indexOf('※') === 0; }).slice(-2);
    if (warn.length) {
      html += '<div class="warnbox"><b>미확정 경고</b> · ' + warn.map(escapeHtml).join(' ') + '</div>';
    }
    html += '<details class="raw"><summary>도구 응답 원문 보기 (그대로)</summary><pre>' + escapeHtml(d.raw) + '</pre></details>';
    return html;
  }

  // 편 단위 응답 — □ 있는 문서 목록(누르면 그 문서로)
  function renderEpisode(text, ep) {
    var lines = String(text).split('\n');
    var head = null, meta = '', rows = [];
    lines.forEach(function (ln) {
      var m;
      if (!head && (m = ln.match(/^\[([^\]]+)\]\s*(.*)$/))) { head = { ref: m[1], title: m[2] }; return; }
      if (!meta && /□\(빈칸\)가 있는 문서/.test(ln)) { meta = ln; return; }
      if ((m = ln.match(/^(\d+)\.\s+\[([^\]]+)\]\s*(.*)$/))) { rows.push({ ref: m[2], rest: m[3], best: '' }); return; }
      if ((m = ln.match(/^\s*최우선 후보:\s*(.*)$/)) && rows.length) { rows[rows.length - 1].best = m[1]; }
    });
    var html = '<div class="doc-head"><span class="ref">' + escapeHtml(head ? head.ref : ('EP.' + ep)) + '</span>'
      + '<h3>' + escapeHtml(head ? head.title : ('EP.' + ep)) + '</h3>'
      + (meta ? '<span class="meta">' + escapeHtml(meta) + '</span>' : '') + '</div>';
    if (!rows.length) {
      html += '<div class="empty">' + escapeHtml(lines.slice(0, 6).join(' ')) + '</div>';
    } else {
      html += rows.map(function (r) {
        return '<button type="button" class="docrow" data-ref="' + escapeHtml(r.ref) + '"><b>' + escapeHtml(r.ref) + '</b>'
          + escapeHtml(r.rest) + (r.best ? '<span class="best">최우선 후보 — ' + escapeHtml(r.best) + '</span>' : '') + '</button>';
      }).join('');
      html += '<p class="note">문서를 누르면 그 문서의 □ 자리별 후보·근거·원문 이미지로 넘어갑니다.</p>';
    }
    html += '<details class="raw"><summary>도구 응답 원문 보기 (그대로)</summary><pre>' + escapeHtml(text) + '</pre></details>';
    return html;
  }

  function renderFallback(ref) {
    var d = SAMPLE;
    var html = '<div class="warnbox"><b>라이브 호출이 막혔습니다</b> · 네트워크가 끊겼거나 브라우저가 교차 출처 요청을 막았습니다(CORS·추적 방지 확장). ' +
      '서버는 정상이며, <code>' + escapeHtml(ENDPOINT) + '</code> 로 같은 도구를 부를 수 있습니다. 아래는 실측 예시(' + escapeHtml(d.ref) + ')입니다.</div>';
    html += '<div class="doc-head"><span class="ref">' + escapeHtml(d.ref) + '</span><h3>' + escapeHtml(d.title) + '</h3>' +
      '<span class="meta">' + escapeHtml(d.meta) + '</span></div>';
    d.items.forEach(function (it) {
      html += '<article class="item"><div class="where"><span>' + escapeHtml(it.meta) + '</span></div>';
      html += '<div class="ctx">' + escapeHtml(it.context).replace(/⟦([^⟧]*)⟧/g, '<mark>$1</mark>') + '</div>';
      if (it.note) html += '<p class="note">' + escapeHtml(it.note) + '</p>';
      html += '<ul class="cands"><li class="cand best"><span class="ch">' + it.best.ch + '</span>' +
        '<span class="conf ' + confClass(it.best.conf) + '">' + it.best.conf + '</span>' +
        '<div class="body"><span class="score">신뢰도 점수 ' + it.best.score + '</span><p class="ev">' + escapeHtml(it.best.ev) + '</p></div></li></ul>';
      html += '<p class="altline">대안 — ' + it.alts.map(function (a) { return '<b>' + a[0] + '</b>(' + a[1] + ')'; }).join(' · ') + '</p>';
      html += '</article>';
    });
    html += '<div class="warnbox"><b>미확정 경고</b> · ' + escapeHtml(d.warn) + '</div>';
    return html;
  }

  // ── 모드 (문서 · 임의 텍스트) ────────────────────────────────────
  function setMode(m) {
    mode = m;
    var isText = m === 'text';
    tabDoc.setAttribute('aria-selected', isText ? 'false' : 'true');
    tabText.setAttribute('aria-selected', isText ? 'true' : 'false');
    panelDoc.hidden = isText;
    panelText.hidden = !isText;
    resTitle.textContent = isText ? '임의 텍스트 추정 결과' : '추정 결과';
    resSub.innerHTML = isText
      ? '넣으신 한문의 □ 자리마다 후보 · 신뢰도 · 근거를 붙였습니다. 모든 후보는 <b>미확정 가설</b>입니다.'
      : '도구가 돌려준 응답을 그대로 풀어서 보여 줍니다. 모든 후보는 <b>미확정 가설</b>입니다.';
  }

  // 주소에 결과를 남긴다 — ?id=EP.145#1 · ?ep=2
  function syncUrl(kind, value) {
    try {
      var u = new URL(location.href);
      u.search = '';
      u.hash = '';
      if (kind === 'id' && value) {
        var parts = String(value).split('#');
        u.searchParams.set('id', parts[0]);
        if (parts[1]) u.hash = '#' + parts[1];
      } else if (kind === 'ep' && value) {
        u.searchParams.set('ep', value);
      } else if (kind === 'text') {
        var tx = (ta.value || '').trim();
        if (tx) u.searchParams.set('text', tx);
        var tyv = (ty.value || '').trim();
        if (tyv) u.searchParams.set('type', tyv);
        var cl = clueValue();
        if (cl) u.searchParams.set('clue', cl);
      }
      history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (e) { /* 주소를 못 바꿔도 결과는 그대로 */ }
  }

  function runDoc(ref) {
    if (busy || !ref) return;
    setMode('doc');
    current = ref;
    setBusy(true);
    var label = go.textContent;
    go.innerHTML = '<span class="spin" aria-hidden="true"></span>묻는 중';
    setStatus('', '운영 서버에 <code>' + escapeHtml(ref) + '</code>를 묻는 중입니다…');
    result.innerHTML = '<div class="empty">응답을 기다리고 있습니다 — 첫 호출은 서버가 잠들어 2~3초 걸릴 수 있습니다.</div>';
    Array.prototype.forEach.call(chips.querySelectorAll('.chip'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-ref') === ref ? 'true' : 'false');
    });
    if (sel.querySelector('option[value="' + ref.replace(/"/g, '\\"') + '"]')) sel.value = ref;

    callLacuna({ id: ref, field: 'all', max_candidates: 3 }).then(function (txt) {
      result.innerHTML = renderParsed(parseReport(txt), '');
      setStatus('live', '지금 운영 서버(<code>archive-tools-mcp.vercel.app</code>)의 응답입니다 · ' + new Date().toLocaleTimeString('ko-KR'));
      syncUrl('id', ref);
    }).catch(function (err) {
      result.innerHTML = renderFallback(ref);
      setStatus('fallback', '라이브 호출 실패(' + escapeHtml(err && err.message ? err.message : '알 수 없음') + ') — 실측 예시로 대신했습니다.');
    }).finally(function () {
      setBusy(false); go.textContent = label;
    });
  }

  function runEp(ep) {
    if (busy || !ep) return;
    setMode('doc');
    current = ep;
    setBusy(true);
    setStatus('', '운영 서버에 <code>EP.' + escapeHtml(String(ep).replace(/^EP\.?/i, '')) + '</code> 편을 묻는 중입니다…');
    result.innerHTML = '<div class="empty">그 편에서 □가 있는 문서를 찾고 있습니다…</div>';
    callLacuna({ ep: ep }).then(function (txt) {
      result.innerHTML = renderEpisode(txt, ep);
      setStatus('live', '지금 운영 서버의 응답입니다 · ' + new Date().toLocaleTimeString('ko-KR'));
      syncUrl('ep', String(ep).replace(/^EP\.?/i, ''));
    }).catch(function (err) {
      result.innerHTML = renderFallback(ep);
      setStatus('fallback', '라이브 호출 실패(' + escapeHtml(err && err.message ? err.message : '알 수 없음') + ') — 실측 예시로 대신했습니다.');
    }).finally(function () { setBusy(false); });
  }

  function runText() {
    if (busy) return;
    var value = ta.value.trim();
    if (!value) {
      setStatus('', '한문을 먼저 넣어 주세요 — 읽지 못한 자리를 <code>□</code>로 표시합니다.');
      ta.focus();
      return;
    }
    if (!/[□▢]/.test(value)) {
      setStatus('', '<code>□</code>(빈칸)가 없습니다 — 추정할 자리를 <code>□</code>로 바꿔 주세요.');
      ta.focus();
      return;
    }
    current = null;
    setMode('text');
    setBusy(true);
    var label = goText.textContent;
    goText.innerHTML = '<span class="spin" aria-hidden="true"></span>묻는 중';
    setStatus('', '임의 텍스트 ' + value.length + '자를 운영 서버에 보내는 중입니다…');
    result.innerHTML = '<div class="empty">규칙 64종과 코퍼스 748건을 대조하고 있습니다…</div>';
    var args = { text: value, max_candidates: 3 };
    var t = ty.value.trim();
    if (t) args.doc_type = t;
    var cl = clueValue();
    if (cl) args.partial_clue = cl;
    callLacuna(args).then(function (txt) {
      result.innerHTML = renderParsed(parseReport(txt), value);
      setStatus('live', '지금 운영 서버의 응답입니다 · ' + new Date().toLocaleTimeString('ko-KR'));
      syncUrl('text');
    }).catch(function (err) {
      result.innerHTML = renderFallback('TEXT');
      setStatus('fallback', '라이브 호출 실패(' + escapeHtml(err && err.message ? err.message : '알 수 없음') + ') — 실측 예시로 대신했습니다.');
    }).finally(function () {
      setBusy(false); goText.textContent = label;
    });
  }

  // ── 이벤트 ──────────────────────────────────────────────────────
  chips.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.chip') : null;
    if (!b) return;
    runDoc(b.getAttribute('data-ref'));
  });
  go.addEventListener('click', function () { runDoc(sel.value); });
  sel.addEventListener('change', function () {
    Array.prototype.forEach.call(chips.querySelectorAll('.chip'), function (b) { b.setAttribute('aria-pressed', 'false'); });
  });

  presets.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.chip') : null;
    if (!b) return;
    ta.value = b.getAttribute('data-text') || '';
    ty.value = b.getAttribute('data-type') || '';
    applyClue(b.getAttribute('data-clue') || '');
    cnt.textContent = String(ta.value.length);
    setMode('text');
    runText();
  });
  clues.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.chip') : null;
    if (!b) return;
    applyClue(b.getAttribute('data-clue') || '');
    setMode('text');
  });
  clueCustom.addEventListener('input', function () {
    clueSel = '';
    Array.prototype.forEach.call(clues.querySelectorAll('.chip'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-clue') === '' ? 'true' : 'false');
    });
  });
  goText.addEventListener('click', runText);
  ta.addEventListener('input', function () { cnt.textContent = String(ta.value.length); });
  ta.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runText(); }
  });

  tabDoc.addEventListener('click', function () { setMode('doc'); });
  tabText.addEventListener('click', function () { setMode('text'); ta.focus(); });

  result.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.docrow') : null;
    if (b) runDoc(b.getAttribute('data-ref'));
  });

  // ── 첫 화면 — 주소의 딥링크(?id= · ?ep= · ?text=)를 먼저 본다 ──────
  function deepLink() {
    var q = new URLSearchParams(location.search);
    var id = q.get('id') || '', ep = q.get('ep') || '', tx = q.get('text') || '', tyv = q.get('type') || '',
      cl = q.get('clue') || '';
    var h = location.hash.replace(/^#/, '');
    if (id && id.indexOf('#') < 0 && /^\d+$/.test(h)) id = id + '#' + h;
    return { id: id, ep: ep, text: tx, type: tyv, clue: cl };
  }

  var dl = deepLink();
  if (dl.text) {
    setMode('text');
    ta.value = dl.text.slice(0, MAXLEN);
    if (dl.type) ty.value = dl.type;
    applyClue(dl.clue || '');
    cnt.textContent = String(ta.value.length);
    runText();
  } else if (dl.id) {
    runDoc(dl.id);
  } else if (dl.ep) {
    runEp(dl.ep);
  } else if (DOCS.length) {
    sel.value = 'EP.02#2';
    runDoc('EP.02#2');
  }
})();
</script>
</body>
</html>
"""


def main():
    docs_json = json.dumps(DOCS, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    sample_json = json.dumps(SAMPLE, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    html = HTML.replace('__DOCS__', docs_json).replace('__SAMPLE__', sample_json)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(html)
    print(f'→ {os.path.relpath(OUT, ROOT)} ({len(html) / 1024:.1f} KB)')


if __name__ == '__main__':
    main()
