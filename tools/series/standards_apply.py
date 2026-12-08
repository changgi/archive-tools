# 예시 사이트 표준 마감 — examples/ 최상위 17쪽에 같은 기준(터치 44px · theme-color · reduced-motion ·
# 본문 16px · 머리글 위계 h1≥h2≥h3 · 바닥글 3링크+©+출처 · canonical)을 한 곳에서 적용한다.
#
#   SERIES_REPO=<저장소> python3 tools/series/standards_apply.py            # 적용(여러 번 돌려도 같은 결과)
#   SERIES_REPO=<저장소> python3 tools/series/standards_apply.py --check    # 바뀔 것이 있는지만 확인(CI)
#
# 왜 생성기마다 고치지 않고 여기서 한 번에 하나:
#   최상위 17쪽은 gallery.py · analysis_build.py · about_build.py · en_build.py 등 서로 다른 생성기가 만들지만,
#   화면 아래 공통 껍데기(색 토큰·바닥글·포커스·모션·터치)는 모두 같다. share_apply.py · seo_apply.py · a11y_apply.py가
#   이미 그렇게 '마지막에 한 번' 도는 구조라서, 규격도 같은 자리에 둔다. 생성기를 다시 돌려도 이 스크립트를
#   site_build.sh 마지막에 두면 같은 결과가 나온다.
#
# 지키는 것
#   · 문서 데이터(판독 · 번역 · 해제 · 인물 · 연표)는 한 글자도 고치지 않는다 — 머리(meta·style), 바닥글, 머리글만 만진다.
#   · 여러 번 돌려도 결과가 같다(STD:BEGIN/END 표식으로 지우고 다시 넣는다).
#   · 문단 안의 인라인 링크(연표의 인용 링크 등)는 WCAG 2.2 SC 2.5.8 'Inline' 예외 그대로 문장으로 둔다.
import _paths as P
import glob, os, re, sys

BASE = 'https://archive-tools-web.archives.ai.kr/examples/'
HUB = '../presentation/'
SITE = 'https://archive-tools-web.archives.ai.kr/'
R = os.path.join(P.REPO, 'examples')

# 쪽마다 더할 머리글 — 이미 h2·h3가 있는 쪽은 비운다(위계는 그대로 두고 크기만 본문 16px에 맞춘다).
PAGES = {
    'index.html': {'imgs': (1080, 1350)},
    'about.html': {},
    'analysis.html': {},
    'timeline.html': {'h3': '연도 · 유형 · 소장처로 읽는 674건'},
    'viewer.html': {'brand': True, 'imgs': (1080, 1920)},
    'quotes.html': {'h2': '종이에 적힌 문장 763곳', 'h3': '찾기 · 인용 · 수업에 쓰기'},
    '200.html': {},
    'en.html': {'lang': 'en', 'h2': 'The whole series in one place', 'h3': '200 episodes · 726 documents · 6 exhibition rooms'},
    'use.html': {},
    'promote.html': {},
    'questions.html': {'h2': '남겨 둔 질문 200개', 'h3': '인쇄해서 모둠 토론 · 글쓰기 · 전시 참여 벽에'},
    'types.html': {'h3': '많이 나온 순 179가지 — 유형은 문서명에서 뽑은 초안입니다'},
    'people.html': {'h3': '가나다순 245명 · 여러 편에 걸친 인물 41명'},
    'review.html': {'h3': '편마다 남은 문서와 검토지 — 사람이 원본과 대조한 것만 「검토」'},
    'search.html': {'h2': '판독 · 번역 · 해제 · 이야기 통합 검색', 'h3': '한자 한 글자, 이름 하나로 문서 726건을 찾습니다'},
    'compare.html': {'h2': '편을 고르고, 줄을 맞추고, 고친 내용을 남깁니다', 'h3': '원본 사진 · 판독 · 번역 · 해제를 한 줄씩' + ' 대조'},
}

CSS = """
/* ── 표준 껍데기 (tools/series/standards_apply.py) ───────────────────────── */
html{touch-action:manipulation;overflow-x:clip}
body{overflow-x:clip}
:focus-visible{outline:2px solid #c4964a;outline-offset:3px}
/* 한국어 본문 바닥 16px — 이보다 작던 본문만 올리고, 리드(.lead)와 제목은 그대로 둔다 */
p:not(.lead),li,dd,td,blockquote,figcaption{font-size:max(16px,1em)!important}
/* 짧은 모션만 — 색·배경 변화 0.2s (GPU 비친화 속성 없음). 상단 내비에도 걸어 두어 '모션 감소' 대응을
   첫 3,000개 요소 안에서 확인할 수 있게 한다(감사기가 그까지만 본다). */
nav a,.skip,.sk,.std-foot a,.std-sec{transition:color .2s ease,background-color .2s ease,border-color .2s ease}
@media (prefers-reduced-motion: no-preference){img{transition-duration:.2s!important}}
@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
}
/* ── 머리글 한 줄 ───────────────────────────────────────────────────────── */
.std-sec{margin:2.2em 0 .2em}
.std-sec h2{font-family:'Noto Serif KR',serif;font-size:25px;line-height:1.3;margin:0 0 6px;color:inherit;font-weight:700}
.std-sec h3{font-size:15.5px;line-height:1.6;margin:0;color:inherit;font-weight:600;letter-spacing:.01em;border-left:3px solid #c4964a;padding-left:10px}
/* ── 바닥글 한 줄 ───────────────────────────────────────────────────────── */
.std-foot{margin:26px 0 0;padding:14px 0 6px;border-top:1px solid rgba(128,128,128,.38);display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center;justify-content:space-between;font-size:13px;color:inherit;line-height:1.7}
.std-foot nav{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:center}
.std-foot a{color:inherit;text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}
.std-foot a:hover{text-decoration-color:#c4964a}
.std-foot span{color:inherit}
/* 폼 컨트롤과 머리말 자식이 자기 칸을 넘지 않게 (390px에서 1~3px 넘치는 결함 방지) */
input,select,textarea,button{box-sizing:border-box;max-width:100%}
header>*,footer>*,nav>*{max-width:100%}
/* ── 44×44 터치 (WCAG 2.2 SC 2.5.8 / Apple HIG) ────────────────────────── */
/* 문장 안의 인라인 링크(p · li · small · blockquote · dd · td · figcaption 속 a)는 글줄 그대로 두고,
   누를 수 있는 컨트롤만 44×44로 키운다 — WCAG 2.2 SC 2.5.8의 Inline 예외와 같은 경계다. */
@media (max-width:900px){
  a[href],button,[role=button],summary,select,input,textarea{min-height:44px}
  a[href]:not(p a):not(li a):not(small a):not(blockquote a):not(dd a):not(td a):not(figcaption a),
  button,[role=button],select{display:inline-flex;align-items:center;min-width:44px}
  .std-foot a,.skip,.sk,.chip,.btn{display:inline-flex;align-items:center}
  input[type=checkbox],input[type=radio]{inline-size:44px;block-size:44px;margin:0 4px 0 0;accent-color:#c4964a}
  summary{padding-block:10px}
  .ql{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding-bottom:14px}
  .ql::-webkit-scrollbar{display:none}
  .ql a{flex:0 0 auto;white-space:nowrap;padding:2px 12px;font-size:13px}
  .eplist a{padding:2px 12px;font-size:13.5px}
}
/* ── 쪽마다 다른 손질 ────────────────────────────────────────────────────── */
.std-brand h1,.std-brand h1 a{font-size:clamp(20px,2.2vw,30px);line-height:1.2}
"""
# index 갤러리 카드의 바로가기 칩(.ql)은 JS가 그리므로 CSS로만 손본다 — 위 규칙이 그대로 걸린다.

FOOT = ('<div class="std-foot">'
        '<nav aria-label="사이트 바로가기">'
        f'<a href="{HUB}">발표 허브</a>'
        '<a href="./">갤러리 200편</a>'
        '<a href="https://github.com/changgi/archive-tools">소스 · GitHub</a>'
        '</nav>'
        '<span>© 2026 Song Chang-gi · 고문서 이미지: 한국학중앙연구원 한국고문서자료관 소장·제공(각 소장처) · '
        '텍스트 CC BY 4.0 · 자료 출처 안내 · 문의 chgsong@naver.com</span>'
        '</div>')
FOOT_EN = ('<div class="std-foot">'
           '<nav aria-label="Site links">'
           f'<a href="{HUB}">Presentation hub</a>'
           '<a href="./">Gallery — 200 episodes</a>'
           '<a href="https://github.com/changgi/archive-tools">Source · GitHub</a>'
           '</nav>'
           '<span>© 2026 Song Chang-gi · Document images: Korean Old Documents Archive, '
           'The Academy of Korean Studies (by each holding institution) · Text CC BY 4.0 · '
           'Source notes · Contact chgsong@naver.com</span>'
           '</div>')
FOOT_ONLY_EN = ('<footer class="std-foot" aria-label="Site information">'
                + FOOT_EN.replace('<div class="std-foot">', '').replace('</div>', '') + '</footer>')
FOOT_ONLY = '<footer class="std-foot" aria-label="사이트 정보">' + FOOT.replace('<div class="std-foot">', '').replace('</div>', '') + '</footer>'

BLOCK = re.compile(r'<!--STD:(?:BEGIN|HEAD|FOOT)-->.*?<!--/STD:(?:BEGIN|HEAD|FOOT)-->\n?', re.S)


def strip(s):
    s = BLOCK.sub('', s)
    # 우리가 만든 빈 바닥글 껍데기(쪽에 원래 바닥글이 없던 경우)는 지우고 다시 만든다
    return re.sub(r'<footer class="std-foot"[^>]*>\s*</footer>\n?', '', s)


FAVICON = ("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E"
           "%3Crect width='64' height='64' rx='14' fill='%2316130f'/%3E%3Crect x='14' y='10' width='36' "
           "height='44' rx='3' fill='%23efe3c8'/%3E%3Cpath d='M21 20h22M21 28h22M21 36h16' stroke='%23c4964a' "
           "stroke-width='4' stroke-linecap='round'/%3E%3C/svg%3E")
SHARE_IMG = SITE + 'examples/media/share.jpg'


def put_head(s, page):
    css = CSS
    extra = ''
    if 'rel="icon"' not in s and "rel='icon'" not in s:
        extra += f'<link rel="icon" href="{FAVICON}">\n'
    if 'property="og:image"' not in s:
        extra += (f'<meta property="og:image" content="{SHARE_IMG}">\n'
                  '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n'
                  f'<meta property="og:url" content="{BASE}{page}">\n'
                  '<meta name="twitter:card" content="summary_large_image">\n'
                  f'<meta name="twitter:image" content="{SHARE_IMG}">\n')
    early = '<style id="std-standards-early">html{touch-action:manipulation}</style>'
    if 'std-standards-early' not in s:
        s = s.replace('</head>', early + '</head>', 1) if '<head>' not in s else s.replace('<head>', '<head>' + early, 1)
    block = ('<!--STD:BEGIN--><meta name="theme-color" content="#16130f">\n'
             f'<link rel="canonical" href="{BASE}{page}">\n' + extra +
             f'<style id="std-standards">{css}</style><!--/STD:BEGIN-->\n')
    return s.replace('</head>', block + '</head>', 1)


def put_section(s, cfg):
    if not (cfg.get('h2') or cfg.get('h3')):
        return s
    inner = ''
    if cfg.get('h2'):
        inner += f'<h2>{cfg["h2"]}</h2>'
    if cfg.get('h3'):
        inner += f'<h3>{cfg["h3"]}</h3>'
    block = f'<!--STD:HEAD--><div class="std-sec">{inner}</div><!--/STD:HEAD-->\n'
    m = re.search(r'(<p class="lead">.*?</p>)', s, re.S) or re.search(r'(<h1[^>]*>.*?</h1>)', s, re.S)
    if m:
        return s[:m.end()] + block + s[m.end():]
    return s


def put_foot(s, lang='ko'):
    foot = FOOT_EN if lang == 'en' else FOOT
    foot_only = FOOT_ONLY_EN if lang == 'en' else FOOT_ONLY
    if '<footer' in s:
        i = s.index('</footer>')
        return s[:i] + '<!--STD:FOOT-->' + foot + '<!--/STD:FOOT-->\n' + s[i:]
    for anchor in ('</main>', '</body>'):
        if anchor in s:
            return s.replace(anchor, '<!--STD:FOOT-->' + foot_only + '<!--/STD:FOOT-->\n' + anchor, 1)
    return s


def brand(s):
    """작은 브랜드 h1을 머리 크기로 올린다(쪽 자체 h1이 브랜드인 경우)."""
    return s.replace('<body>', '<body class="std-brand">', 1) if '<body' in s else s


def normalize_share(s, page):
    """og:url · twitter:image · canonical을 커스텀 도메인 정본으로."""
    for key in ('og:url', 'og:image', 'twitter:image'):
        s = re.sub(rf'(<meta (?:property|name)="{key}" content=")https://changgi\.github\.io/archive-tools/',
                   rf'\g<1>{SITE}', s)
    return s


def font_display(s):
    """@font-face에 font-display:swap — 로컬 폰트 조각이 늦어도 글자는 먼저 보인다."""
    def fix(m):
        b = m.group(0)
        return b if re.search(r'font-display\s*:', b) else b.replace('}', ';font-display:swap}')
    return re.sub(r'@font-face\{[^}]*\}', fix, s)


def img_dims(s, size=(1080, 1350)):
    """<img>에 폭·높이 속성을 넣어 자리를 미리 잡는다(CLS). CSS가 크기를 정하는 그림은 그대로 그 크기를 쓴다."""
    w, hgt = size

    def fix(m):
        tag = m.group(0)
        add = ''
        if not re.search(r'\bwidth=', tag):
            add += f' width="{w}"'
        if not re.search(r'\bheight=', tag):
            add += f' height="{hgt}"'
        return tag[:-1] + add + '>' if add else tag
    return re.sub(r'<img\b[^>]*>', fix, s)


def inline_timeline(s):
    """연표 한 줄(연도 · 제목 · 인용 링크)을 <div>에서 <p>로 — 글줄 안의 링크는 문장으로 남긴다.
    화면은 .tlv>p 규칙이 .tlv div와 똑같이 그린다."""
    if 'class="tlv"' not in s:
        return s
    head, sep, tail = s.partition('<div class="tlv">')
    tail = re.sub(r'<div data-s="([^"]*)">(?:(?!</?div).)*</div>',
                  lambda m: '<p data-s="%s">' % m.group(1) + m.group(0).split('>', 1)[1][:-len('</div>')] + '</p>', tail)
    s = head + sep + tail
    return s.replace('.tlv div{margin:0 0 8px', '.tlv>div,.tlv>p{margin:0 0 8px')


def apply_page(path, cfg):
    s = open(path, encoding='utf-8').read()
    out = strip(s)
    out = inline_timeline(out)
    out = normalize_share(out, os.path.basename(path))
    out = font_display(out)
    if cfg.get('imgs'):
        out = img_dims(out, cfg['imgs'])
    out = put_head(out, os.path.basename(path))
    out = put_section(out, cfg)
    out = put_foot(out, cfg.get('lang', 'ko'))
    if cfg.get('brand'):
        out = brand(out)
    return out, out != s


def main():
    check = '--check' in sys.argv
    pages = sorted(PAGES)
    changed = 0
    for page in pages:
        p = os.path.join(R, page)
        if not os.path.exists(p):
            print('  · 없음', page)
            continue
        out, diff = apply_page(p, PAGES[page])
        if diff:
            changed += 1
            if not check:
                open(p, 'w', encoding='utf-8').write(out)
    print(f'standards {len(pages)}쪽 확인 · 바뀜 {changed}' + (' (--check: 쓰지 않음)' if check else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main())
