#!/usr/bin/env python3
"""라이브 페이지를 실제 브라우저로 열어 **화면이 실제로 불러오는 모든 자원**의 응답을 확인합니다.

  python3 tools/live_browser_crawl.py                  # 203편 전시·편 페이지 + 발표·예제 상단
  python3 tools/live_browser_crawl.py --only 203       # 203편 폴더만
  python3 tools/live_browser_crawl.py --json out.json  # 결과 저장
  pip install playwright && python3 -m playwright install chromium

HTTP 크롤러(tools/live_link_crawl.py)는 HTML에 적힌 주소를 따라가지만, 이 점검은 자바스크립트가
계산해 넣는 그림(3D 전시관 액자·갤러리 표지 등)까지 잡습니다. 같은 출처(창기님 GitHub Pages)에서
400 이상이거나 요청 자체가 실패한 자원을 모으고, 바깥 출처(한국고문서자료관 등) 실패는 따로 셉니다.
종료 코드: 같은 출처 실패가 하나라도 있으면 1.
"""
from __future__ import annotations

import argparse, asyncio, glob, json, os, sys, time

from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://changgi.github.io/archive-tools/'
HOST = 'changgi.github.io'


def pages(only: str) -> list[tuple[str, str]]:
    """(이름, 주소) 목록 — 로컬 저장소에 있는 페이지를 라이브 주소로 바꿉니다."""
    out: list[tuple[str, str]] = []
    if only in ('203', 'all'):
        for f in sorted(glob.glob(os.path.join(ROOT, 'examples', '*', 'index.html'))):
            out.append((os.path.relpath(f, ROOT), BASE + os.path.relpath(f, ROOT).replace(os.sep, '/')))
        for f in sorted(glob.glob(os.path.join(ROOT, 'examples', '*', 'exhibit.html'))):
            out.append((os.path.relpath(f, ROOT), BASE + os.path.relpath(f, ROOT).replace(os.sep, '/')))
    if only in ('top', 'all'):
        out += [(p, BASE + p) for p in ('', 'examples/', 'presentation/', 'presentation/index.html',
                                        'presentation/3d.html', 'presentation/gallery-3d.html', 'presentation/deck.html',
                                        'presentation/3d-classic.html', 'presentation/archive_tools_3d_presentation.html')]
        for f in sorted(glob.glob(os.path.join(ROOT, 'examples', '*.html'))):
            rel = os.path.relpath(f, ROOT).replace(os.sep, '/')
            out.append((rel, BASE + rel))
        for f in sorted(glob.glob(os.path.join(ROOT, 'presentation', '*.html'))):
            rel = os.path.relpath(f, ROOT).replace(os.sep, '/')
            out.append((rel, BASE + rel))
    seen, uniq = set(), []
    for name, url in out:
        if url not in seen:
            seen.add(url)
            uniq.append((name, url))
    return uniq


async def check_page(browser, name: str, url: str, wait_ms: int) -> dict:
    ctx = await browser.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=1)
    page = await ctx.new_page()
    bad, seen = [], set()
    ext = {'n': 0, 'bad': []}

    def on_response(r):
        u = r.url
        if u.startswith('data:') or u.startswith('blob:'):
            return
        seen.add(u)
        if HOST not in u:
            ext['n'] += 1
            if r.status >= 400:
                ext['bad'].append([r.status, u])
            return
        if r.status >= 400:
            bad.append([r.status, u])

    def on_failed(req):
        u = req.url
        if u.startswith('data:') or u.startswith('blob:') or HOST not in u:
            return
        bad.append([0, u + '  (' + (req.failure or 'failed') + ')'])

    page.on('response', on_response)
    page.on('requestfailed', on_failed)
    try:
        await page.goto(url, wait_until='load', timeout=60000)
        # lazy 이미지가 실제로 불리도록 끝까지 훑습니다.
        for _ in range(8):
            await page.evaluate('window.scrollBy(0, Math.max(window.innerHeight, 700))')
            await page.wait_for_timeout(180)
        await page.wait_for_timeout(wait_ms)
    except Exception as e:  # noqa: BLE001
        bad.append([-1, f'{url}  (페이지 열기 실패: {type(e).__name__})'])
    await ctx.close()
    return {'page': name, 'url': url, 'requests': len(seen), 'external': ext['n'], 'bad': bad, 'external_bad': ext['bad'][:5]}


async def main(args):
    todo = pages(args.only)
    if args.offset:
        todo = todo[args.offset:]
    if args.limit:
        todo = todo[:args.limit]
    print(f'페이지 {len(todo)}쪽 · 동시 {args.concurrency}', flush=True)
    results, t0 = [], time.time()
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
        sem = asyncio.Semaphore(args.concurrency)

        async def run(name, url):
            async with sem:
                r = await check_page(browser, name, url, args.wait)
                results.append(r)
                if len(results) % 20 == 0:
                    print(f'  {len(results)}/{len(todo)} · {time.time() - t0:.0f}s', flush=True)
                return r

        await asyncio.gather(*[run(n, u) for n, u in todo])
        await browser.close()

    results.sort(key=lambda r: r['page'])
    total_req = sum(r['requests'] for r in results)
    bad_pages = [r for r in results if r['bad']]
    bad_items = [[r['page'], s, u] for r in results for s, u in r['bad']]
    summary = {
        'checked_at': time.strftime('%Y-%m-%dT%H:%M:%S%z'),
        'pages': len(results),
        'requests': total_req,
        'external_requests': sum(r['external'] for r in results),
        'bad_pages': len(bad_pages),
        'bad_items': len(bad_items),
        'failures': bad_items,
    }
    print()
    print(f"RESULT: 페이지 {len(results)}쪽 · 요청 {total_req:,}건 · 실패 {len(bad_items)}건 (실패 페이지 {len(bad_pages)}쪽)")
    for p, s, u in bad_items[:80]:
        print(f'  {s}  {u}   ← {p}')
    if args.json:
        json.dump(summary, open(args.json, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('JSON:', args.json)
    return 1 if bad_items else 0


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', choices=['203', 'top', 'all'], default='all')
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--offset', type=int, default=0)
    ap.add_argument('--concurrency', type=int, default=4)
    ap.add_argument('--wait', type=int, default=800)
    ap.add_argument('--json', default='')
    a = ap.parse_args()
    sys.exit(asyncio.run(main(a)))
