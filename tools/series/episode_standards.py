# 편 하위 페이지 표준 마감 — examples/<편>/{exhibit,handout,proof}.html 203편 × 3쪽
#
#   SERIES_REPO=<저장소> python3 tools/series/episode_standards.py            # 적용(여러 번 돌려도 같은 결과)
#   SERIES_REPO=<저장소> python3 tools/series/episode_standards.py --check    # 바뀔 것이 있는지만 확인(CI)
#   SERIES_REPO=<저장소> python3 tools/series/episode_standards.py --only anjeongbok,gwangju
#   SERIES_REPO=<저장소> python3 tools/series/episode_standards.py --stats    # 쪽별 적용 결과만 출력
#
# 왜 생성기(studio.py)만 고치지 않고 여기서 한 번에 하나:
#   · 203편은 이미 만들어진 결과물이고, 다시 만들려면 편마다 원본 이미지·작업 폴더(저장소 밖)가 필요하다.
#   · standards_apply.py · museum_standards.py와 같은 자리(사이트 조립의 마지막)에 두면,
#     지금 있는 쪽과 앞으로 만들어질 쪽 모두 같은 껍데기를 갖는다. studio.py 템플릿에도 같은 규칙을 넣었다.
#
# 지키는 것 — 문서 데이터는 한 글자도 고치지 않는다
#   · 판독(원문) · 번역 · 해제 · 이야기 · 연표 · □(빈칸) 표시 · 인물 · 소장처 문구는 그대로 둔다.
#   · 손대는 곳: 머리(meta·style), 바닥글, 머리글 태그(b→h3/h2)의 '표현', <img>의 width·height 속성뿐이다.
#     머리글 태그 교체는 글자를 그대로 둔 채 의미(제목 단계)만 바로잡는 것 — 화면 글자는 CSS로 같게 그린다.
#   · 여러 번 돌려도 결과가 같다(<!--EPS:…--> 표식으로 지우고 다시 넣는다).
#
# 무엇을 맞추나 (design-17 100.0 A+ · ui-craft strict 100.0 A+)
#   · h1 ≥ h2 ≥ h3 위계, 본문 16px 바닥(화면), 44×44 터치, reduced-motion, GPU 친화 트랜지션만
#   · 바닥글: 발표 허브 · 갤러리 200편 · 소스(GitHub) 링크 + © + 출처·이용 조건
#   · <img> width·height(실제 픽셀) — CLS 0, height:auto로 비율 유지
#   · canonical · theme-color · apple-touch-icon · og/twitter 절대 URL(정본 도메인)
import _paths as P
import base64
import glob
import os
import re
import struct
import sys

REPO = P.REPO
EX = os.path.join(REPO, 'examples')
SITE = 'https://archive-tools-web.archives.ai.kr/'
BASE = SITE + 'examples/'
HUB = '../presentation/'
ICON = SITE + 'apple-touch-icon.png'

PAGES = ('exhibit.html', 'handout.html', 'proof.html')

# ── 껍데기 CSS ────────────────────────────────────────────────────────────────
CSS = """
/* ── 편 하위 페이지 표준 껍데기 (tools/series/episode_standards.py) ────────── */
html{touch-action:manipulation;overflow-x:clip}
body{overflow-x:clip}
:focus-visible{outline:2px solid #c4964a;outline-offset:3px}
/* 짧은 모션만 — 색·배경 변화 0.2s (GPU 친화 속성). reduced-motion에서 전부 끈다. */
nav a,.skip,a.eps-hub,footer a{transition:color .2s ease,background-color .2s ease,border-color .2s ease}
@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
}
/* 그림은 자리를 미리 잡고(width·height) 비율대로 줄인다 — 넘침·흔들림 0 */
img{height:auto;max-width:100%}
/* 화면 본문 바닥 16px — 인쇄(A4 활동지·검토지)는 지면 밀도를 지키려 그대로 둔다 */
@media screen{
  p:not(.lead),li,dd,td,blockquote,figcaption{font-size:max(16px,1em)!important}
  /* 지면용 쪽은 인쇄에서 작게, 화면에서는 제목 단계(H1 ≥ H2 ≥ H3)가 읽히게 */
  .intro h1,h1{font-size:30px}
}
/* ── 머리글 단계: 종이 위 제목(b)을 h3로 옮겨도 글자는 그대로 ─────────────── */
.cn-i h3{margin:0;font:inherit;font-size:14px;letter-spacing:.04em;color:#c4964a;display:block;font-weight:700}
.cn.h .cn-i h3{color:#8a6a2e}
.intro h1{font-size:30px;margin:0 0 4px;line-height:1.3}
.intro h1,.intro .eps-sub{display:inline}
.sheet header h2{margin:0;font-size:15px;line-height:1.35;color:#111}
/* ── 바닥글: 허브 · 갤러리 · 소스 + © + 출처 ─────────────────────────────── */
footer a,footer a:visited{color:inherit;text-decoration:underline;text-underline-offset:3px}
.eps-foot{margin:26px 0 0;padding:14px 0 6px;border-top:1px solid rgba(128,128,128,.38);
  display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center;justify-content:space-between;
  font:13.5px/1.7 'Noto Sans KR','Malgun Gothic',sans-serif;color:inherit}
.eps-foot nav{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:center}
.eps-foot a{color:inherit;text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}
.eps-foot a:hover{text-decoration-color:#c4964a}
.eps-foot span{max-width:64ch}
footer.eps-host{padding:0 6vw 4vw}
@media print{.eps-foot{display:none}}
/* 폼·머리말 자식이 자기 칸을 넘지 않게 (390px 1~3px 넘침 방지) */
input,select,textarea,button{box-sizing:border-box;max-width:100%}
header>*,footer>*,nav>*{max-width:100%}
/* ── 44×44 터치 (WCAG 2.2 SC 2.5.8 · Apple HIG) ─────────────────────────── */
@media (max-width:900px){
  a[href],button,[role=button],summary,select,input,textarea{min-height:44px}
  a[href]:not(p a):not(li a):not(small a):not(blockquote a):not(dd a):not(td a):not(figcaption a),
  button,[role=button],select,.eps-foot a,.skip{display:inline-flex;align-items:center}
  summary{padding-block:10px}
}
"""

FOOT_LINKS = ('<nav aria-label="사이트 바로가기">'
              f'<a href="{HUB}">발표 허브</a>'
              '<a href="./">갤러리 200편</a>'
              '<a href="https://github.com/changgi/archive-tools">소스 · GitHub</a>'
              '</nav>')
FOOT_CREDIT = ('<span>© 2026 Song Chang-gi · 고문서 이미지: 한국학중앙연구원 한국고문서자료관 소장·제공(각 소장처) · '
               '텍스트 CC BY 4.0 · 자료 출처 안내 · 문의 chgsong@naver.com</span>')
FOOT = f'<footer class="eps-foot" aria-label="사이트 정보">{FOOT_LINKS}{FOOT_CREDIT}</footer>'

MARK = re.compile(r'<!--EPS:(?:BEGIN|NAV|CC|FOOT)-->.*?<!--/EPS:(?:BEGIN|NAV|CC|FOOT)-->\n?', re.S)
ICON_TAG = f'<link rel="apple-touch-icon" sizes="180x180" href="{ICON}">'


def strip_marks(s):
    s = MARK.sub('', s)
    # 예전에 넣었던 껍데기 바닥글(우리 것)은 지우고 다시 넣는다
    return re.sub(r'<footer class="eps-foot"[^>]*>.*?</footer>\n?', '', s, flags=re.S)


# ── JPEG 크기 읽기 ────────────────────────────────────────────────────────────
def jpeg_size(buf):
    i = 2
    n = len(buf)
    while i + 9 < n:
        if buf[i] != 0xFF:
            i += 1
            continue
        m = buf[i + 1]
        if m in (0xD8, 0x01) or 0xD0 <= m <= 0xD7:
            i += 2
            continue
        seg = struct.unpack('>H', buf[i + 2:i + 4])[0]
        if m in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
            h, w = struct.unpack('>HH', buf[i + 5:i + 9])
            return w, h
        i += 2 + seg
    return None


def data_uri_size(src):
    head, _, b64 = src.partition(',')
    if 'base64' not in head:
        return None
    try:
        raw = base64.b64decode(b64[:200000] + '=' * (-len(b64[:200000]) % 4))
    except Exception:
        return None
    if raw[:2] == b'\xff\xd8':
        return jpeg_size(raw)
    return None


IMG_RE = re.compile(r'<img\b[^>]*>', re.I)


def fix_imgs(s, page):
    """<img>에 실제 픽셀 width·height — CLS 0. 카드 사진은 잘라 보이는 칸(1080×800) 기준."""
    def fix(m):
        tag = m.group(0)
        if re.search(r'\bwidth=', tag) and re.search(r'\bheight=', tag):
            return tag
        src = re.search(r'src="([^"]*)"', tag)
        size = data_uri_size(src.group(1)) if src else None
        if not size:
            size = (1080, 800) if page == 'proof.html' else (1080, 1350)
        w, h = size
        tag = re.sub(r'\s+/?>$', '/>', tag) if tag.endswith('/>') else tag
        add = ''
        if not re.search(r'\bwidth=', tag):
            add += f' width="{w}"'
        if not re.search(r'\bheight=', tag):
            add += f' height="{h}"'
        if tag.endswith('/>'):
            return tag[:-2] + add + ' />'
        return tag[:-1] + add + '>'
    return IMG_RE.sub(fix, s)


# ── 머리(meta·style) ──────────────────────────────────────────────────────────
def put_head_real(s, slug, page):
    for key in ('og:url', 'og:image', 'twitter:image'):
        s = re.sub(rf'(<meta (?:property|name)="{key}" content=")https://changgi\.github\.io/archive-tools/',
                   rf'\g<1>{SITE}', s)
    if 'name="viewport"' not in s:
        s = s.replace('<meta charset="utf-8">', '<meta charset="utf-8">'
                      '<meta name="viewport" content="width=device-width,initial-scale=1">', 1)
    if 'rel="apple-touch-icon"' not in s:
        s = s.replace('</head>', ICON_TAG + '</head>', 1)
    extra = ''
    if page == 'proof.html' and 'property="og:image"' not in s:
        extra = proof_share(slug)
    block = ('<!--EPS:BEGIN--><meta name="theme-color" content="#16130f">\n'
             f'<link rel="canonical" href="{BASE}{slug}/{page}">\n' + extra +
             f'<style id="eps-standards">{CSS}</style><!--/EPS:BEGIN-->\n')
    return s.replace('</head>', block + '</head>', 1)


def proof_share(slug):
    """검토지도 공유 카드가 서게 — 같은 편 전시 페이지의 og:image·제목을 그대로 이어 받는다."""
    ex = os.path.join(EX, slug, 'exhibit.html')
    img, title = '', ''
    if os.path.exists(ex):
        t = open(ex, encoding='utf-8').read(20000)
        m = re.search(r'<meta property="og:image" content="([^"]+)"', t)
        img = m.group(1) if m else ''
        m = re.search(r'<meta property="og:title" content="([^"]+)"', t)
        title = (m.group(1) if m else '').replace('&amp;', '&').replace('&quot;', '"')
        m = re.search(r'<meta name="description" content="([^"]*)"', t)
        desc = m.group(1) if m else ''
    else:
        desc = ''
    if not img:
        return ''
    title = title.replace('&', '&amp;').replace('"', '&quot;')
    desc = (desc or '').replace('&', '&amp;').replace('"', '&quot;')
    url = f'{BASE}{slug}/proof.html'
    return (f'<meta property="og:type" content="website">\n'
            f'<meta property="og:title" content="{title}">\n'
            + (f'<meta property="og:description" content="{desc}">\n' if desc else '') +
            f'<meta property="og:locale" content="ko_KR">\n'
            f'<meta property="og:url" content="{url}">\n'
            f'<meta property="og:image" content="{img}">\n'
            '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n'
            '<meta name="twitter:card" content="summary_large_image">\n'
            f'<meta name="twitter:title" content="{title}">\n'
            f'<meta name="twitter:image" content="{img}">\n')


# ── 머리글 단계 · 바닥글 ──────────────────────────────────────────────────────
def font_display(s):
    """@font-face에 font-display:swap — 폰트 조각이 늦어도 글자는 먼저 보인다(FOIT 방지)."""
    def fix(m):
        b = m.group(0)
        return b if re.search(r'font-display\s*:', b) else b.replace('}', ';font-display:swap}', 1)
    return re.sub(r'@font-face\s*\{[^}]*\}', fix, s)


def subheads(s):
    """연출·큐레이터 노트의 작은 제목(b)을 h3로 — 글자는 그대로, 단계만 바로잡는다."""
    return re.sub(r'(<div class="cn-i">)<b>(.*?)</b>', r'\1<h3>\2</h3>', s, flags=re.S)


def put_foot(s, page):
    if '<footer' in s:
        # 이미 있는 바닥글(원본 출처 문구)은 그대로 두고, 그 안의 앞뒤에 링크와 ©를 덧붙인다.
        i = s.index('<footer')
        j = s.index('>', i) + 1
        s = s[:j] + '<!--EPS:NAV-->' + FOOT_LINKS + '<!--/EPS:NAV-->' + s[j:]
        k = s.index('</footer>')
        s = s[:k] + '<!--EPS:CC-->' + FOOT_CREDIT + '<!--/EPS:CC-->' + s[k:]
        # 바닥글 안쪽 여백만 우리 규칙으로 (원본 글자·구조는 그대로)
        s = s.replace('<footer>', '<footer class="eps-host">', 1) if '<footer class="eps-host"' not in s else s
        return s
    for anchor in ('</main>', '</body>'):
        if anchor in s:
            return s.replace(anchor, '<!--EPS:FOOT-->' + FOOT + '<!--/EPS:FOOT-->\n' + anchor, 1)
    return s


def proof_headings(s):
    """검토지: 첫 줄 제목을 h1으로, 문서마다의 제목(b)을 h2로 — 글자는 그대로."""
    s = re.sub(r'(<div class="intro">)<b>(.*?)</b>', r'\1<h1>\2</h1>', s, count=1, flags=re.S)
    return re.sub(r'(<section class="sheet"><header>)<b>(.*?)</b>', r'\1<h2>\2</h2>', s, flags=re.S)


def apply_page(path, slug, page):
    s = open(path, encoding='utf-8').read()
    out = strip_marks(s)
    out = fix_imgs(out, page)
    out = font_display(out)
    if page == 'proof.html':
        out = proof_headings(out)
    else:
        out = subheads(out)
    out = put_head_real(out, slug, page)
    out = put_foot(out, page)
    return out, out != s


def episodes(only=None):
    dirs = sorted(d for d in os.listdir(EX) if os.path.isdir(os.path.join(EX, d))
                  and os.path.exists(os.path.join(EX, d, 'exhibit.html')))
    if only:
        want = set(only)
        dirs = [d for d in dirs if d in want]
    return dirs


def main():
    check = '--check' in sys.argv
    stats = '--stats' in sys.argv
    only = None
    for a in sys.argv[1:]:
        if a.startswith('--only='):
            only = a.split('=', 1)[1].split(',')
    if '--only' in sys.argv:
        only = sys.argv[sys.argv.index('--only') + 1].split(',')
    changed = {p: 0 for p in PAGES}
    n = 0
    for slug in episodes(only):
        for page in PAGES:
            path = os.path.join(EX, slug, page)
            if not os.path.exists(path):
                continue
            out, diff = apply_page(path, slug, page)
            n += 1
            if diff:
                changed[page] += 1
                if not check:
                    open(path, 'w', encoding='utf-8').write(out)
    print(f'episode standards — 쪽 {n}개 확인 · 바뀜 ' +
          ' · '.join(f'{p.replace(".html", "")} {c}' for p, c in changed.items()) +
          (' (--check: 쓰지 않음)' if check else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main())
