#!/usr/bin/env python3
"""편 폴더 입구(index.html) — 편 폴더 주소로 들어오면 전시 웹페이지(exhibit.html)로 넘깁니다.

MCP 응답(`curation_episode`의 「갤러리」)과 갤러리는 편 폴더 주소
  https://changgi.github.io/archive-tools/examples/<편>/
을 링크로 주는데, GitHub Pages는 폴더에 index.html이 없으면 404를 냅니다. 전시는 exhibit.html이라
편 폴더 주소는 전 편 404였습니다(2026-11-29 확인 — EP.01 · EP.17 · EP.142 모두 404, exhibit.html은 200).

  python3 tools/series/gallery_index.py            # 없던 곳 · 달라진 곳만 다시 씀
  python3 tools/series/gallery_index.py --check    # 하나라도 빠졌거나 달라졌으면 종료 코드 1 (CI)

한 장(약 0.6KB)짜리 안내문이라 자바스크립트가 없어도 meta refresh로 넘어가고, 검색 결과에는
전시(exhibit.html)만 남깁니다(noindex · canonical). 내용이 늘 같아 폴더 이름만 알면 다시 만들 수
있으므로 기록 꾸러미(record.json)의 파생물로는 세지 않습니다 — studio.py가 이 표시를 보고 건너뜁니다.
"""
import os, subprocess, sys

import _paths as P

EX = os.path.join(P.REPO, 'examples')
STUB = '''<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="generator" content="archive-tools/gallery-index">
<title>전시 웹페이지로 이동 — 고문서 한 장</title>
<link rel="canonical" href="exhibit.html">
<meta name="robots" content="noindex, follow">
<meta http-equiv="refresh" content="0; url=exhibit.html">
<script>location.replace('exhibit.html' + location.hash);</script>
</head>
<body>
<p>전시 웹페이지로 이동합니다. 바로 열리지 않으면 <a href="exhibit.html">전시 웹페이지</a>를 눌러 주세요.</p>
<p><a href="../">갤러리로</a></p>
</body>
</html>
'''


def folders():
    """전시(exhibit.html)가 있는 편 폴더 이름 — 실제 파일을 먼저 보고, 하나도 없으면(저장소를 일부만 받은 경우 · 뼈대) 저장소에 든 목록을 봄"""
    have = sorted(d for d in os.listdir(EX) if os.path.isfile(os.path.join(EX, d, 'exhibit.html'))) if os.path.isdir(EX) else []
    if have: return have
    try:
        out = subprocess.run(['git', '-C', P.REPO, 'ls-files', '-z', '--', 'examples/*/exhibit.html'],
                             capture_output=True, check=True).stdout.decode('utf-8')
        names = sorted({p.split('/')[1] for p in out.split('\0')
                        if p.count('/') == 2 and p.endswith('/exhibit.html')})
        if names: return names
    except (OSError, subprocess.CalledProcessError):
        pass
    sys.exit(f'예시 폴더에서 exhibit.html을 찾지 못했습니다: {EX}')


def main():
    check = '--check' in sys.argv
    bad, n = [], 0
    for d in folders():
        p = os.path.join(EX, d, 'index.html')
        have = None
        if os.path.exists(p):
            with open(p, encoding='utf-8', errors='replace') as fh: have = fh.read()
        if have == STUB:
            n += 1; continue
        if check:
            bad.append(f'{d}{"" if have is None else " (내용 다름)"}'); continue
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'w', encoding='utf-8', newline='\n') as fh: fh.write(STUB)
        n += 1
    if check:
        print(f'편 폴더 입구: {n}곳 확인 · 빠졌거나 달라진 곳 {len(bad)}곳')
        for d in bad[:20]: print(f'  ✗ {d}')
        sys.exit(1 if bad else 0)
    print(f'편 폴더 입구 index.html: {n}곳 (없던 곳 · 달라진 곳만 다시 씀)')


if __name__ == '__main__':
    main()
