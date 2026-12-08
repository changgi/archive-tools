# 가상 전시관(examples/museum.html) 표준 마감 — h1≥h2≥h3 · 바닥글(허브·출처) · 44px · 모션 감소
#
#   SERIES_REPO=<저장소> python3 tools/series/museum_standards.py          # 적용
#   SERIES_REPO=<저장소> python3 tools/series/museum_standards.py --check
#
# museum.html은 museum_build.py가 만들지만, 그 뒤 presentation P1 작업에서 공유 카드·파비콘·도슨트 패널이
# 손으로 더해졌다. 그래서 생성기를 다시 돌리면 그 부분이 사라진다 — 여기서는 화면 파일과 생성기 템플릿
# **양쪽**에 같은 머리말·바닥글·터치 규칙을 넣어, 어느 쪽으로 다시 만들어도 결과가 같게 만든다.
# 문서 데이터(방·편·문서·릴스·빈칸)는 건드리지 않는다.
import _paths as P
import os, sys

REPO = P.REPO
TARGETS = [os.path.join(REPO, 'examples', 'museum.html'),
           os.path.join(REPO, 'tools', 'series', 'museum_build.py')]

OLD_HUD = ('<div class="hud"><span class="t">고문서 한 장 — <span id="hallName">문서관</span><em id="room">로비</em></span>')
NEW_HUD = ('<div class="hud"><div class="t"><h1>고문서 한 장 <span>— 가상 전시관</span></h1>'
           '<h2 id="hallName">문서관</h2><h3 id="room">로비</h3></div>')

OLD_CSS = ".hud .t{font-weight:700;font-size:15px;margin-right:auto;pointer-events:none}.hud .t em{color:var(--gold);font-style:normal;font-weight:400;margin-left:8px;font-size:13px}"
NEW_CSS = (".hud .t{display:flex;align-items:baseline;gap:10px;margin-right:auto;pointer-events:none;min-width:0}"
           ".hud .t h1{margin:0;font-family:'Noto Serif KR',serif;font-weight:700;font-size:clamp(20px,1.7vw,30px);line-height:1.1;white-space:nowrap;color:var(--ink)}"
           ".hud .t h1 span{font-size:.52em;font-weight:400;color:var(--dim)}"
           ".hud .t h2{margin:0;font-size:15px;font-weight:600;color:var(--gold);white-space:nowrap}"
           ".hud .t h3{margin:0;font-size:13px;font-weight:400;color:var(--dim);white-space:nowrap}"
           ".hud a,.hud button{min-height:44px;display:inline-flex;align-items:center}"
           "#ls input,#ls header button,#help .hx{min-height:44px;min-width:44px}"
           "#mfoot{position:fixed;left:0;right:0;bottom:0;z-index:7;display:flex;gap:16px;align-items:center;justify-content:space-between;"
           "padding:2px 14px calc(2px + env(safe-area-inset-bottom));background:#16130fee;border-top:1px solid var(--line);font-size:12.5px;color:var(--dim)}"
           "#mfoot nav{display:flex;gap:16px;align-items:center;min-width:0}"
           "#mfoot a{color:#cfc3aa;text-decoration:none;display:inline-flex;align-items:center;min-height:44px;padding:0 2px;white-space:nowrap}"
           "#mfoot a:hover{color:var(--gold)}"
           "#mfoot span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"
           "@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}"
           "@media (max-width:820px){#mfoot{gap:8px;padding:0 10px env(safe-area-inset-bottom)}#mfoot span{display:none}}")

OLD_MOB = (".hud a,.hud button{padding:6px 10px;font-size:12.5px;min-height:32px}")
NEW_MOB = (".hud a,.hud button{padding:6px 10px;font-size:12.5px;min-height:44px}"
           ".hud .t{flex-direction:column;gap:2px;align-items:flex-start}"
           ".hud .t h1{font-size:15px}.hud .t h2{font-size:11.5px}.hud .t h3{display:none}")

OLD_PAD = ".pad{position:fixed;bottom:calc(16px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;gap:8px;z-index:5}"
NEW_PAD = ".pad{position:fixed;bottom:calc(58px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;gap:8px;z-index:5}"
OLD_TIP = ".tip{position:fixed;bottom:calc(74px + env(safe-area-inset-bottom));left:50%"
NEW_TIP = ".tip{position:fixed;bottom:calc(116px + env(safe-area-inset-bottom));left:50%"
OLD_LS = "#ls .l{overflow:auto;padding:6px 10px 30px}"
NEW_LS = "#ls .l{overflow:auto;padding:6px 10px calc(70px + env(safe-area-inset-bottom))}"

FOOT = ('<footer id="mfoot"><nav aria-label="사이트 바로가기">'
        '<a href="../presentation/">발표 허브</a><a href="index.html">갤러리 200편</a>'
        '<a href="viewer.html">연속 보기</a><a href="https://github.com/changgi/archive-tools">소스 · GitHub</a></nav>'
        '<span>© 2026 Song Chang-gi · 고문서 이미지: 한국학중앙연구원 한국고문서자료관 소장·제공(각 소장처) · '
        '텍스트 CC BY 4.0 · 문의 chgsong@naver.com</span></footer>')
FOOT_ANCHOR = '<script>window.MUSEUM='

# 생성기 템플릿에서는 HUD 제목의 em이 모바일 규칙에서 숨겨진다 — 같은 규칙을 h3로 옮긴다.
GEN_ONLY = [('.hud .t em{display:none}', '.hud .t h3{display:none}')]


def patch(path):
    s = open(path, encoding='utf-8').read()
    before = s
    applied, skipped = [], []
    for old, new in [(OLD_HUD, NEW_HUD), (OLD_CSS, NEW_CSS), (OLD_MOB, NEW_MOB), (OLD_PAD, NEW_PAD),
                     (OLD_TIP, NEW_TIP), (OLD_LS, NEW_LS)] + (GEN_ONLY if path.endswith('.py') else []):
        if new in s:
            skipped.append(new[:40]); continue
        if old not in s:
            print('  ! 찾지 못함:', old[:70]); continue
        s = s.replace(old, new, 1 if path.endswith('.py') else -1)
        applied.append(old[:40])
    if FOOT not in s and FOOT_ANCHOR in s:
        s = s.replace(FOOT_ANCHOR, FOOT + '\n' + FOOT_ANCHOR, 1)
        applied.append('footer')
    if s != before and '--check' not in sys.argv:
        open(path, 'w', encoding='utf-8').write(s)
    return len(applied), len(skipped)


if __name__ == '__main__':
    total = 0
    for t in TARGETS:
        if not os.path.exists(t):
            print('  · 없음', os.path.relpath(t, REPO)); continue
        a, k = patch(t)
        total += a
        print(f'  {os.path.relpath(t, REPO)}: 적용 {a} · 이미 있음 {k}')
    print('museum standards — 바뀐 자리', total)
