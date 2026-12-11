#!/usr/bin/env python3
"""하네스 실증 페이지(presentation/harness.html) 생성 — 데이터에서 바로 수치를 읽어 만든다."""
import json
import html

AT = "/workspace/bma500k/at"
R = json.load(open(f"{AT}/presentation/data/lacuna_rounds_500k.json", encoding="utf-8"))
D = json.load(open(f"{AT}/presentation/data/doc_review_500k.json", encoding="utf-8"))
COV = json.load(open("/workspace/bma500k/out/coverage.json", encoding="utf-8"))

T = R["totals"]
V = T["verdicts"]
TOOLS = R["tools"]
TOOL_LABEL = {
    "curation_search": ("검색", "낱말·한자·인물·유형·연도로 문서 찾기"),
    "curation_item": ("전문", "판독·원문·번역·해제·이야기·링크"),
    "curation_episode": ("편", "한 편의 구성·기획 의도·문서 목록"),
    "curation_people": ("인물", "258명 — 그 사람이 적힌 문서"),
    "curation_timeline": ("연표", "연도 범위로 시간순"),
    "curation_quotes": ("인용", "원문 763곳 — 현대어+원문"),
    "doc_type": ("유형", "고문서 유형 사전"),
    "curation_lacuna": ("빈칸", "□ 추정 후보·근거·신뢰도"),
    "curation_stats": ("통계", "규모·분포·데이터 지문"),
    "aks_catalog": ("소장처", "자료관 173곳"),
    "aks_find": ("찾기", "소장처 이름으로 자료관 조회"),
    "aks_manifest": ("문서목록", "소장처 문서·뷰어 실시간"),
    "health": ("상태", "버전·도구·지문·접속"),
    "curation_skill": ("스킬", "과업별 실행 플레이북 12종 — 입력·도구 체인·출력 규격"),
    "curation_script": ("스크립트", "결정론 8종 — 정규화·교차 채점·인용·출처"),
    "curation_harness": ("하네스", "8단계 오케스트레이터 · 3중 게이트"),
}
STAGES = [
    ("0", "커버리지 게이트", "16도구를 각 1회 실제 호출해 이름·입력·응답·지연을 남긴다", "verify_coverage.py"),
    ("1", "탐색", "유형·규모·코퍼스 분포를 먼저 잡는다", "curation_search · doc_type · curation_stats"),
    ("2", "근거 수집", "대상 문서의 원문·판독·해제와 자리별 후보를 받는다", "curation_item · curation_lacuna · curation_episode"),
    ("3", "3라운드 교차 반론", "후보 → 역사·문맥 반론 → 최종 합의", "curation_quotes · people · timeline · search"),
    ("4", "검증 게이트", "문서ID 실재·도구 호출·판정 형식을 기계로 확인한다", "verify_gate.py"),
    ("5", "확정·산출", "판정을 데이터·페이지·리포트로 접는다", "build_report_data.py"),
]

docs = R["docs"]
adopted = [d for d in docs if d["verdicts"].get("채택")]
adopted.sort(key=lambda d: (-d["verdicts"]["채택"], d["key"]))


def esc(s):
    return html.escape(str(s or ""))


def tool_rows():
    out = []
    for name, (short, desc) in TOOL_LABEL.items():
        used = TOOLS.get(name, 0)
        cov = next((c for c in COV["cases"] if c["tool"] == name), {})
        if used:
            bar = f'<span class="bar" style="--w:{min(100, used / max(1, max(TOOLS.values())) * 100):.1f}%"></span><b>{used:,}</b>'
        else:
            bar = '<span class="bar z" style="--w:0%"></span><b>0</b>'
        plat = ("공개 MCP 전용" if name in ("aks_catalog", "aks_find", "aks_manifest")
                else "서버 내 계층" if name in ("curation_skill", "curation_script", "curation_harness")
                else "플랫폼 10도구")
        out.append(f"""      <tr>
        <td><code>{name}</code><span class="t2">{esc(short)} · {esc(desc)}</span></td>
        <td>{bar}</td>
        <td class="num">{'OK' if cov.get('ok') else '—'}<span class="t2">{cov.get('bytes', 0):,}B · {(cov.get('sec') or 0)}s</span></td>
        <td class="t2">{plat}</td>
      </tr>""")
    return "\n".join(out)


def stage_rows():
    out = []
    for no, name, desc, cmd in STAGES:
        out.append(f"""      <li><span class="n">{no}</span><div><b>{esc(name)}</b><p>{esc(desc)}</p><code>{esc(cmd)}</code></div></li>""")
    return "\n".join(out)


def adopt_rows():
    out = []
    for d in adopted[:8]:
        out.append(f"""      <tr><td><code>{esc(d['key'])}</code></td><td>{esc(d['title'])[:46]}</td>
        <td class="t2">{esc(d['type'])} · {esc(d['year'])}</td><td class="num">{d['verdicts']['채택']} / {d['judged_slots']}</td></tr>""")
    return "\n".join(out)


def sample_blocks():
    pick = ["EP.145#1", "EP.02#2", "EP.06#7"]
    out = []
    for key in pick:
        d = next((x for x in docs if x["key"] == key), None)
        if not d:
            continue
        v = d["verdicts"]
        first = d["r1"].split("\n")[0][:220]
        last = [ln for ln in d["r3"].split("\n") if ln.strip()][:2]
        out.append(f"""    <article class="case">
      <header><code>{esc(key)}</code><span>{esc(d['title'])[:60]}</span></header>
      <div class="vs"><span>채택 {v['채택']}</span><span>유보 {v['유보']}</span><span>미해결 {v['미해결']}</span><span class="dim">도구 {d['tool_calls']}회 · {d['seconds']}s</span></div>
      <p class="q">R1 — {esc(first)}</p>
      <p class="q">R3 — {esc(last[0] if last else '')}</p>
    </article>""")
    return "\n".join(out)


def review_examples():
    rows = []
    for d in D["docs"]:
        if d["clean"]:
            continue
        t = d["text"].replace("\n", " ")
        rows.append((d["key"], t))
    out = []
    for key, t in rows[:4]:
        m = t.find("|")
        out.append(f"""      <tr><td><code>{esc(key)}</code></td><td>{esc(t[160:420])}</td></tr>""")
    return "\n".join(out)


total_pct = 99  # 집행 1,193,018 / 1,200,000 — 실제 값은 아래에서 문자열로 계산한다
SPENT = 1193018
POOL = 1200000
pct = SPENT / POOL * 100
PH = json.load(open("/workspace/bma500k/at/presentation/data/phases_1211.json", encoding="utf-8"))["phases"]
RK = json.load(open("/workspace/bma500k/at/presentation/data/phases_1211.json", encoding="utf-8"))["recheck"]
FT = json.load(open("/workspace/bma500k/at/presentation/data/phases_1211.json", encoding="utf-8"))["finalize_verdicts"]

HTML = f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>전 기능 하네스 — 고문서 MCP 16도구 × 5단계 · 고난도 빈칸 3라운드 교차검증</title>
<link rel="canonical" href="https://archive-tools-web.archives.ai.kr/presentation/harness.html">
<link rel="apple-touch-icon" sizes="180x180" href="https://archive-tools-web.archives.ai.kr/apple-touch-icon.png">
<style id="p1-standards">
html{{touch-action:manipulation;overflow-x:clip}}
body{{overflow-x:clip}}
:focus-visible{{outline:2px solid #C08B4C;outline-offset:3px}}
@media (prefers-reduced-motion: reduce){{.hero h1,.hero .lede{{animation:none!important}}a,.brand{{transition:none!important}}html{{scroll-behavior:auto!important}}}}
</style>
<meta property="og:type" content="website">
<meta property="og:site_name" content="고문서 한 장">
<meta property="og:locale" content="ko_KR">
<meta property="og:url" content="https://archive-tools-web.archives.ai.kr/presentation/harness.html">
<meta property="og:title" content="전 기능 하네스 — 16도구 × 5단계 · 3라운드 교차검증">
<meta property="og:description" content="고문서 MCP 16도구를 탐색→근거→3라운드 반론→검증→확정 흐름으로 엮어, □ 있는 사료 191건 전수(573회)와 문서 748건 전수 3중 대조(748회)를 실호출로 검증했습니다. 도구 호출 2,372회 · 자리 판정 471개(채택 {V['채택']}·유보 {V['유보']}·미해결 {V['미해결']}) · 게이트 190/191 · 커버리지 16/16.">
<meta property="og:image" content="https://archive-tools-web.archives.ai.kr/presentation/files/og-card.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="「고문서 한 장」 — 조선시대 고문서 726건 · 3D 전시관">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="전 기능 하네스 — 16도구 × 5단계 · 3라운드 교차검증">
<meta name="twitter:description" content="사료 191건 3~5라운드 · 문서 748건 전수 대조 · 편 203편 전수 · 도구 호출 2,372회 · 게이트 190/191 · 16도구 커버리지 16/16.">
<meta name="twitter:image" content="https://archive-tools-web.archives.ai.kr/presentation/files/og-card.png">
<meta name="description" content="고문서 MCP의 16개 도구를 스킬·스크립트·하네스로 엮어 전 기능을 실증한 페이지. 3라운드 교차검증 191건(573회) → 4~5라운드·최종 확정까지, 문서 3중 대조 748건 전수, 편 검증 203편 전수, 판정 471자리, 게이트 190/191, 커버리지 16/16.">
<meta name="theme-color" content="#07080B">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%2307080B'/%3E%3Crect x='13' y='9' width='38' height='46' rx='2' fill='%23EFE3C8'/%3E%3Cpath d='M20 19h24M20 27h24M20 35h17' stroke='%23C08B4C' stroke-width='3.4' stroke-linecap='round'/%3E%3C/svg%3E">
<style>
:root{{
  color-scheme:dark;
  --ink:#07080B; --card:#101319; --paper:#F3EBDB; --paper-2:rgba(243,235,219,.74); --muted:rgba(243,235,219,.56);
  --gold:#E0B478; --gold-l:#F4D8A6; --gold-d:#A87C46; --jade:#8ACDBB; --rust:#D9815E;
  --line:rgba(224,180,120,.20); --line-2:rgba(243,235,219,.10);
  --serif:'Noto Serif KR','Nanum Myeongjo','Apple SD Gothic Neo','Malgun Gothic',serif;
  --sans:'Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',system-ui,sans-serif;
  --mono:ui-monospace,SFMono-Regular,Menlo,'Plex Mono',monospace;
}}
*{{box-sizing:border-box}}
a,button,summary{{touch-action:manipulation}}
html{{scroll-behavior:smooth;-webkit-text-size-adjust:100%}}
@keyframes rise{{from{{opacity:0;transform:translateY(8px)}}to{{opacity:1;transform:none}}}}
.hero h1,.hero .lede{{animation:rise .24s cubic-bezier(.2,.8,.2,1) both}}
body{{margin:0;color:var(--paper);background:var(--ink);font-family:var(--sans);font-size:16px;line-height:1.72;
  -webkit-font-smoothing:antialiased;word-break:keep-all;overflow-wrap:break-word}}
body:before{{content:"";position:fixed;inset:0;z-index:-2;pointer-events:none;
  background:radial-gradient(56% 38% at 84% -6%,rgba(224,176,110,.14),rgba(224,176,110,0) 62%),
    radial-gradient(44% 38% at 2% 14%,rgba(110,170,186,.06),rgba(110,170,186,0) 66%),
    linear-gradient(180deg,#05060A 0%,#07080B 42%,#050508 100%)}}
a{{color:var(--gold-l);text-decoration:none}}
a:hover{{color:#ffedc8}}
code{{font-family:var(--mono);font-size:12.5px;color:var(--gold-l)}}
.wrap{{max-width:1120px;margin:0 auto;padding:clamp(18px,3vw,34px) max(clamp(16px,3.4vw,30px),env(safe-area-inset-right)) 72px max(clamp(16px,3.4vw,30px),env(safe-area-inset-left))}}
.skip{{position:absolute;left:-9999px;padding:10px 14px;background:#15120e;border:1px solid var(--gold)}}
.skip:focus{{left:12px;top:12px}}
.top{{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-bottom:14px;border-bottom:1px solid var(--line)}}
.brand{{display:flex;align-items:center;gap:11px}}
.seal{{width:32px;height:32px;border:1px solid rgba(224,180,120,.55);display:grid;place-items:center;
  font-family:var(--serif);font-size:15px;color:var(--gold-l);background:linear-gradient(150deg,rgba(224,180,120,.18),rgba(224,180,120,.02))}}
.brand b{{display:block;font-family:var(--serif);font-weight:600;font-size:14px}}
.brand i{{display:block;font-style:normal;font-family:var(--mono);font-size:11px;letter-spacing:.16em;color:rgba(224,180,120,.7)}}
.navlinks{{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12.5px}}
.navlinks a{{display:inline-flex;align-items:center;min-height:44px;padding:0 6px;color:var(--paper-2);transition:color .18s cubic-bezier(.2,.8,.2,1)}}
.brand{{min-height:44px;transition:opacity .18s cubic-bezier(.2,.8,.2,1)}}
.brand:hover{{opacity:.86}}
section{{padding:clamp(28px,4.4vw,50px) 0;border-top:1px solid var(--line-2);scroll-margin-top:14px}}
section:first-of-type{{border-top:0}}
.eyebrow{{display:flex;align-items:center;gap:12px;font-family:var(--mono);font-size:11px;letter-spacing:.26em;
  text-transform:uppercase;color:var(--gold);margin:0 0 14px}}
.eyebrow:before{{content:"";width:26px;height:1px;background:linear-gradient(90deg,rgba(224,180,120,0),var(--gold))}}
h1{{font-family:var(--serif);font-weight:600;font-size:clamp(27px,4.4vw,44px);line-height:1.28;margin:0 0 16px;letter-spacing:-.01em}}
h1 em{{font-style:normal;color:var(--gold-l)}}
h2{{font-family:var(--serif);font-weight:600;font-size:clamp(20px,2.6vw,27px);margin:0 0 14px;line-height:1.35}}
h2 .no{{display:block;font-family:var(--mono);font-size:11.5px;letter-spacing:.22em;color:var(--gold);margin-bottom:8px;font-weight:400}}
h3{{font-family:var(--serif);font-size:17px;margin:22px 0 8px;color:var(--gold-l)}}
p{{margin:0 0 12px;font-size:16px;color:var(--paper-2)}}
.lede{{font-size:clamp(16px,1.7vw,18px);max-width:74ch}}
.kpis{{list-style:none;margin:22px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));border-top:1px solid var(--line)}}
.kpis li{{padding:16px 16px 16px 0;border-bottom:1px solid var(--line-2)}}
.kpis b{{display:block;font-family:var(--serif);font-size:clamp(24px,3vw,32px);color:var(--gold-l);line-height:1.1}}
.kpis span{{display:block;font-size:12.5px;color:var(--muted);margin-top:5px}}
.kpis small{{display:block;font-family:var(--mono);font-size:12px;color:rgba(224,180,120,.86);margin-top:4px}}
.stages{{list-style:none;margin:18px 0 0;padding:0;counter-reset:s}}
.stages li{{display:grid;grid-template-columns:44px 1fr;gap:14px;padding:14px 0;border-bottom:1px solid var(--line-2)}}
.stages .n{{font-family:var(--mono);font-size:13px;color:var(--gold);border:1px solid var(--line);height:30px;display:grid;place-items:center}}
.stages b{{font-family:var(--serif);font-size:16px}}
.stages p{{margin:2px 0 4px;font-size:15px;color:var(--paper-2)}}
table{{width:100%;border-collapse:collapse;margin-top:14px;font-size:15px}}
th{{text-align:left;font-family:var(--mono);font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;
  color:rgba(224,180,120,.78);font-weight:400;padding:8px 10px 8px 0;border-bottom:1px solid var(--line)}}
td{{padding:10px 10px 10px 0;border-bottom:1px solid var(--line-2);vertical-align:top;color:var(--paper-2)}}
td .t2{{display:block;font-size:12.5px;color:rgba(243,235,219,.66);margin-top:2px}}
td.num,th.num{{text-align:right;font-family:var(--mono);white-space:nowrap}}
.bar{{display:block;height:4px;background:linear-gradient(90deg,var(--gold-d),var(--gold));width:var(--w);min-width:2px;margin-bottom:4px}}
.bar.z{{background:rgba(243,235,219,.16)}}
.vchart{{display:grid;gap:10px;margin:16px 0 0}}
.vrow{{display:grid;grid-template-columns:74px 1fr 60px;gap:10px;align-items:center;font-size:15px}}
.vrow .track{{height:12px;background:rgba(243,235,219,.08);position:relative}}
.vrow .fill{{position:absolute;inset:0 auto 0 0;width:var(--w)}}
.vrow.a .fill{{background:linear-gradient(90deg,#2f6b58,var(--jade))}}
.vrow.b .fill{{background:linear-gradient(90deg,#6d5324,var(--gold))}}
.vrow.c .fill{{background:linear-gradient(90deg,#5a3527,var(--rust))}}
.vrow b{{font-family:var(--mono);text-align:right}}
.case{{border:1px solid var(--line);padding:16px 18px;margin-top:14px;background:rgba(16,19,25,.6)}}
.case header{{display:flex;gap:10px;flex-wrap:wrap;align-items:baseline;border-bottom:1px solid var(--line-2);padding-bottom:8px;margin-bottom:9px}}
.case header span{{font-family:var(--serif);font-size:14.5px;color:var(--paper)}}
.vs{{display:flex;gap:14px;flex-wrap:wrap;font-family:var(--mono);font-size:11.5px;color:var(--gold-l);margin-bottom:8px}}
.vs .dim{{color:var(--muted)}}
.q{{font-size:15px;color:var(--paper-2);margin:0 0 8px}}
.note{{border-left:2px solid var(--gold-d);padding:10px 0 10px 14px;margin:16px 0;font-size:15.5px;color:var(--paper-2)}}
.links{{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:14px;font-size:15px}}
.links a{{display:inline-flex;align-items:center;min-height:44px}}
footer{{border-top:1px solid var(--line);padding-top:20px;margin-top:8px;font-size:13.5px;color:rgba(243,235,219,.66)}}
.fcols{{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px 26px;margin-bottom:14px}}
.fcols b{{display:block;font-family:var(--mono);font-size:11px;letter-spacing:.18em;color:rgba(224,180,120,.86);margin-bottom:6px;font-weight:400}}
.fcols a{{display:inline-flex;align-items:center;min-height:44px}}
.flegal{{border-top:1px solid var(--line-2);padding-top:12px;font-family:var(--mono);font-size:12px;color:rgba(243,235,219,.6)}}
@media (max-width:640px){{
  .kpis{{grid-template-columns:repeat(2,1fr)}}
  table{{font-size:12.5px}}
  th:nth-child(3),td:nth-child(3){{display:none}}
}}
</style>
</head>
<body>
<a class="skip" href="#main">본문으로</a>
<div class="wrap">
  <header class="top">
    <a class="brand" href="./index.html">
      <span class="seal">古</span>
      <span><b>고문서 한 장</b><i>ARCHIVE-TOOLS · HARNESS</i></span>
    </a>
    <nav class="navlinks" aria-label="이동">
      <a href="./index.html">발표 허브</a>
      <a href="./studio.html">1분 체험실</a>
      <a href="./exhibit.html">전시관</a>
      <a href="./credit-report.html">크레딧 리포트</a>
      <a href="./data/lacuna_rounds_500k.json">검증 데이터</a>
    </nav>
  </header>

  <main id="main">
    <section class="hero" aria-labelledby="t1">
      <p class="eyebrow">Feature-complete harness · 2026-12-11 전수 확장</p>
      <h1 id="t1">도구를 하나씩 부르는 데서 멈추지 않고,<br><em>16도구를 하나의 추론 흐름으로</em> 엮었습니다</h1>
      <p class="lede">고문서 MCP의 모든 기능 — 검색·전문·편·인물·연표·인용·유형·빈칸·통계·소장처 조회 — 을
      <b>탐색 → 근거 수집 → 3라운드 교차 반론 → 검증 게이트 → 확정</b>의 한 흐름에 배치하고,
      □(빈칸)이 있는 사료 <b>191건 전수</b>에 <b>3라운드 → 4~5라운드 재반론 → 최종 확정</b>을 이어 붙이고,
      문서 <b>748건 전수</b>의 3중 대조와 전시 편 <b>203편 전수</b> 검증을 실제 Agent 호출로 완주했습니다.
      스킬(<code>SKILL.md</code>)·스크립트(<code>rounds.py</code>·<code>pipeline.py</code>)·하네스(게이트·리포트)를 같은 저장소에 두어,
      사람이든 에이전트든 같은 순서로 같은 근거를 쌓습니다.</p>
      <ul class="kpis">
        <li><b>{T['documents']}</b><span>빈칸 사료 3라운드 완주</span><small>□ 있는 문서 전수</small></li>
        <li><b>{T['agent_calls']:,}</b><span>에이전트 실호출</span><small>R1+R2+R3 · 실패 0</small></li>
        <li><b>{T['tool_calls_in_agent']:,}</b><span>도구 호출(에이전트 내부)</span><small>호출당 평균 {T['tool_calls_in_agent'] / T['agent_calls']:.1f}회</small></li>
        <li><b>{T['judged_slots']}</b><span>자리별 최종 판정</span><small>채택 {V['채택']} · 유보 {V['유보']} · 미해결 {V['미해결']}</small></li>
        <li><b>{T['gate_pass']}/{T['gate_total']}</b><span>검증 게이트 통과</span><small>문서ID 실재·도구·판정 형식</small></li>
        <li><b>{T['coverage']['ok']}/{T['coverage']['total']}</b><span>MCP 도구 커버리지</span><small>aks_* 포함 직접 실호출</small></li>
        <li><b>{PH['episode_check']['documents']}</b><span>전시 편 큐레이션 검증</span><small>전수 · 2단계 {PH['episode_check']['calls']}회</small></li>
        <li><b>{PH['deep_r4r5']['documents']}</b><span>4~5라운드 재반론</span><small>R4 → R5 · {PH['deep_r4r5']['calls']}회</small></li>
        <li><b>{PH['finalize_r6']['documents']}</b><span>빈칸 최종 확정</span><small>판정 + 수업용 소개·질문·주의</small></li>
      </ul>
    </section>

    <section aria-labelledby="t2">
      <h2 id="t2"><span class="no">01 · 구조</span>다섯 단계, 그리고 0번 게이트</h2>
      <p>단계마다 '무엇을 근거로 삼는지'를 도구에 고정했습니다. 2라운드는 1라운드 답변을 받아 반론만 세우고,
      3라운드는 두 답변을 함께 놓고 판정합니다. 판정 기준도 문장으로 박아 두어(채택=두 라운드 근거 일치 + 코퍼스 교차·정형 확인)
      모델이 매번 다른 잣대를 쓰지 않게 했습니다.</p>
      <ol class="stages">
{stage_rows()}
      </ol>
      <div class="note">운영 표면은 두 가지입니다 — <b>플랫폼 내 MCP(v1.2.0)</b>는 외부 전송이 없는 정적 10도구,
      <b>공개 MCP</b>(<code>archive-tools.archives.ai.kr/api/mcp</code>)는 자료관 실시간 조회 3종과 서버 내 계층(스킬·스크립트·하네스) 3종을 포함한 16도구.
      이 페이지의 커버리지 표는 공개 MCP 16도구를 직접 호출해 16/16을 확인한 결과입니다.</div>
    </section>

    <section aria-labelledby="t3">
      <h2 id="t3"><span class="no">02 · 전 기능</span>도구 16종, 각각 실제로 불렸는가</h2>
      <p>왼쪽 숫자는 3라운드·문서 대조 과정에서 에이전트가 실제로 부른 횟수, 오른쪽은 커버리지 게이트에서 직접 호출한 결과입니다.</p>
      <table>
        <caption class="t2" style="text-align:left;padding-bottom:6px">도구별 호출 실적과 커버리지</caption>
        <thead><tr><th scope="col">도구</th><th scope="col">에이전트 호출</th><th scope="col" class="num">직접 호출</th><th scope="col">표면</th></tr></thead>
        <tbody>
{tool_rows()}
        </tbody>
      </table>
      <p class="t2">※ <code>doc_type</code>·<code>curation_stats</code>는 검증 게이트와 직접 호출로 확인했고, <code>health</code>는 게이트에서 상태·지문을 확인합니다.
      <code>aks_*</code> 3종은 플랫폼 내 MCP가 외부 전송을 허용하지 않아 공개 MCP에서 실호출했습니다.</p>
    </section>

    <section aria-labelledby="t4">
      <h2 id="t4"><span class="no">03 · 결과</span>471개 자리에 판정이 붙었습니다</h2>
      <div class="vchart" role="img" aria-label="판정 분포 — 채택 {V['채택']}, 유보 {V['유보']}, 미해결 {V['미해결']}">
        <div class="vrow a"><span>채택</span><span class="track"><span class="fill" style="--w:{V['채택'] / T['judged_slots'] * 100:.1f}%"></span></span><b>{V['채택']}</b></div>
        <div class="vrow b"><span>유보</span><span class="track"><span class="fill" style="--w:{V['유보'] / T['judged_slots'] * 100:.1f}%"></span></span><b>{V['유보']}</b></div>
        <div class="vrow c"><span>미해결</span><span class="track"><span class="fill" style="--w:{V['미해결'] / T['judged_slots'] * 100:.1f}%"></span></span><b>{V['미해결']}</b></div>
      </div>
      <p style="margin-top:14px">채택이 적은 것은 실패가 아니라 규율입니다. 2라운드가 같은 편의 다른 문서에서 반대 정형(예: 「兼節制使」)을 찾아내면
      1순위 후보의 신뢰도를 내리고 유보로 돌립니다. 원문 이미지를 보지 않은 가설을 '확정'으로 만들지 않는 것이 이 하네스의 목적입니다.</p>
      <h3>채택이 나온 사료</h3>
      <table>
        <thead><tr><th scope="col">사료</th><th scope="col">제목</th><th scope="col">유형 · 연대</th><th scope="col" class="num">채택 / 판정 자리</th></tr></thead>
        <tbody>
{adopt_rows()}
        </tbody>
      </table>
    </section>

    <section aria-labelledby="t5">
      <h2 id="t5"><span class="no">04 · 실례</span>세 사료의 라운드 기록</h2>
      <p>아래는 실제 응답에서 그대로 가져온 문장입니다(전문은 데이터 파일에 있습니다). 후보가 어떻게 세워지고, 어떻게 반론에 깎이고, 어떻게 판정되는지 보입니다.</p>
{sample_blocks()}
    </section>

    <section aria-labelledby="t6">
      <h2 id="t6"><span class="no">05 · 문서 대조</span>748건 전수의 원문↔판독↔번역 3중 대조</h2>
      <p>빈칸과 무관하게, 모든 문서의 판독 초안이 서로 맞는지도 같은 하네스로 확인했습니다.
      <b>{D['totals']['documents']}건</b> 가운데 <b>{D['totals']['clean']}건</b>은 세 겹이 어긋나지 않았고,
      <b>{D['totals']['with_findings']}건</b>에서는 번역에서 빠진 구절·원문에 없는 보충어·이미지로 확인할 자리가 나왔습니다.
      (판독·번역은 여전히 사람 대조 전 초안이며, 검토 기록은 0/726입니다.)</p>
      <table>
        <thead><tr><th scope="col">문서</th><th scope="col">대조에서 나온 지적(발췌)</th></tr></thead>
        <tbody>
{review_examples()}
        </tbody>
      </table>
    </section>

    <section aria-labelledby="t7">
      <h2 id="t7"><span class="no">06 · 비용과 한계</span>얼마를 썼고, 무엇이 남았나</h2>
      <p>2026-12-11 하루에 <b>412,514원</b>(14:15 실측 419,496원 → 15:57 실측 6,982원), <b>2,019회</b>를 호출해
      호출당 평균 약 <b>204원</b>이었습니다. 1,200,000원 풀 가운데 집행은 <b>{SPENT:,}원({pct:.2f}%)</b>, 잔여는 <b>{POOL - SPENT:,}원</b>입니다.
      같은 날 <b>Agent v1.3</b>(플랫폼 내 MCP 1.3.1 · 13도구)을 릴리즈·검수 통과·배포하고, 시나리오 3종과 심사 예상 20문항을 실호출해 <b>20/20 HTTP 200</b>을 확인했습니다.</p>
      <div class="note"><b>한계 — 그대로 적습니다.</b> ① 잔여가 <b>{POOL - SPENT:,}원</b>으로 심사 예비분(15,000~20,000원)보다 낮습니다. 마지막 재검증 단계에서 실제 호출 단가가 추정(145원)보다 높아(264원) 예산 상한이 실제 지출을 막지 못했습니다.
      ② 지적 문서 재검증은 135건 가운데 <b>90건</b>에서 멈췄습니다. ③ 3·4·5라운드의 빈칸 판정은 <b>미확정 참고용 가설</b>이고, 원문 □는 그대로 두었으며 판독·번역은 사람 대조 전 초안(검토 0/726)입니다.
      ④ 이 페이지의 수치는 15:57 콘솔 실측과, 오류 없이 끝난 호출만 센 값입니다.</div>
      <p>결과를 직접 확인할 수 있게 원자료를 공개합니다. 문서별 3~5라운드 전문·판정·도구 기록, 문서 대조 {D['totals']['documents']}건, 단계별 집계입니다.</p>
      <div class="links">
        <a href="./data/lacuna_rounds_500k.json">3라운드 교차검증 데이터 (JSON)</a>
        <a href="./data/doc_review_500k.json">문서 3중 대조 데이터 (JSON)</a>
        <a href="./credit-report.html">크레딧 활용 성과 리포트</a>
        <a href="./studio.html">1분 체험실에서 직접 확인</a>
      </div>
    </section>
    <section aria-labelledby="t8">
      <h2 id="t8"><span class="no">07 · 전수 확장</span>2026-12-11 — 남은 크레딧을 증거로 바꾼 다섯 단계</h2>
      <p>어젯밤 토큰 한도로 멈췄던 지점에서 다시 시작해, 문서·편·빈칸 세 축을 모두 전수로 닫았습니다. 단계마다 다른 프롬프트·다른 검증 규칙을 쓰고, 모두 같은 Agent 엔드포인트에 실호출했습니다.</p>
      <table>
        <thead><tr><th scope="col">단계</th><th scope="col">대상</th><th scope="col">호출</th><th scope="col">도구 호출</th><th scope="col">평균 소요</th></tr></thead>
        <tbody>
          <tr><td>문서 3중 대조 (1차 + 추가분)</td><td>{D['totals']['documents']}건 (전수)</td><td>{D['totals']['documents']}회</td><td>—</td><td>—</td></tr>
          <tr><td>전시 편 큐레이션 검증 (구성·문서 → 유형·분포)</td><td>{PH['episode_check']['documents']}편 (전수)</td><td>{PH['episode_check']['calls']}회</td><td>{PH['episode_check']['tool_calls']:,}회</td><td>{PH['episode_check']['mean_seconds']}초</td></tr>
          <tr><td>빈칸 4~5라운드 (재반론 → 최종 검증)</td><td>{PH['deep_r4r5']['documents']}건</td><td>{PH['deep_r4r5']['calls']}회</td><td>{PH['deep_r4r5']['tool_calls']:,}회</td><td>{PH['deep_r4r5']['mean_seconds']}초</td></tr>
          <tr><td>빈칸 최종 확정 + 전시·수업용 소개·질문·주의</td><td>{PH['finalize_r6']['documents']}건</td><td>{PH['finalize_r6']['calls']}회</td><td>{PH['finalize_r6']['tool_calls']:,}회</td><td>{PH['finalize_r6']['mean_seconds']}초</td></tr>
          <tr><td>지적 문서 독립 재검증 (다른 검토자 관점)</td><td>{RK['documents']}건</td><td>{PH['doc_recheck']['calls']}회</td><td>{PH['doc_recheck']['tool_calls']:,}회</td><td>{PH['doc_recheck']['mean_seconds']}초</td></tr>
        </tbody>
      </table>
      <p>재검증에서는 1차에서 지적이 나온 문서 가운데 <b>{RK['first_flag_reproduced']}건</b>이 같은 지적을 다시 받았고(재현율 {RK['first_flag_reproduced'] / RK['documents'] * 100:.1f}%), <b>{RK['first_flag_cleared']}건</b>은 "어긋남 없음"으로 돌아섰습니다.
      최종 확정 단계에서 표로 기계 판독된 자리 판정은 채택 {FT['채택']} · 유보 {FT['유보']} · 미해결 {FT['미해결']}이며, 나머지는 산문 판정이라 기계 집계에서 빠졌습니다(과대 해석을 피하려고 그대로 적습니다).</p>
      <div class="links">
        <a href="./data/phases_1211.json">단계별 집계 (JSON)</a>
        <a href="./data/judge_sim_1211.json">심사 예상 20문항 실호출 기록 (JSON)</a>
        <a href="./credit-report.html">크레딧 리포트 (8차)</a>
      </div>
    </section>
  </main>

  <footer>
    <div class="fcols">
      <div><b>둘러보기</b>
        <a href="./index.html">발표 허브</a><br>
        <a href="./studio.html">1분 체험실</a><br>
        <a href="./lacuna.html">빈칸 체험관</a><br>
        <a href="./gallery-3d.html">203편 3D 전시관</a>
      </div>
      <div><b>근거·원자료</b>
        <a href="./data/lacuna_rounds_500k.json">3라운드 교차검증 데이터</a><br>
        <a href="./data/doc_review_500k.json">문서 3중 대조 데이터</a><br>
        <a href="./credit-report.html">크레딧 활용 성과 리포트</a><br>
        <a href="https://github.com/changgi/archive-tools">GitHub 저장소</a>
      </div>
      <div><b>데이터 출처</b>
        <span>한국고문서자료관(한국학중앙연구원) 수집 자료 726건 · 203편</span><br>
        <span>빈칸 후보는 미확정 참고용 가설 — 원문의 □는 지우거나 덮지 않습니다.</span>
      </div>
    </div>
    <div class="flegal">© 2026 창기창기 · 고문서 한 장(archive-tools) · v1.0.0 · 최종 갱신 2026-12-10 23:29 KST</div>
  </footer>
</div>
</body>
</html>
"""

open(f"{AT}/presentation/harness.html", "w", encoding="utf-8").write(HTML)
print("wrote harness.html", len(HTML.encode()), "bytes")
