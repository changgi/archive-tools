#!/usr/bin/env python3
"""라이브 GitHub Pages 사이트(https://changgi.github.io/archive-tools/)의 내부 링크·이미지·JSON 참조를
비동기로 전수 크롤링해 실제 HTTP 상태를 확인합니다.

  python3 tools/live_link_crawl.py                 # 기본: 루트·발표·예제·203편 전부
  python3 tools/live_link_crawl.py --json out.json # 결과를 JSON으로 저장
  python3 tools/live_link_crawl.py --concurrency 6 --timeout 40

- 로컬에 있는 편 폴더(examples/*/index.html · exhibit.html)와 루트·발표 페이지를 씨앗으로 삼고,
  페이지에서 발견한 내부 링크를 따라가며(href·src·srcset·poster·data-*·meta og:image·fetch()·CSS url()) 모읍니다.
- 같은 출처(changgi.github.io/archive-tools/) 안의 주소만 확인합니다. 바깥 주소는 개수만 셉니다.
- GitHub Pages는 짧은 시간에 몰리면 404/503을 돌려주므로(같은 주소가 한 건씩이면 200),
  200이 아닌 응답은 쉬어 가며 세 번까지 다시 물어보고, 그래도 아니면 실패로 남깁니다.
- 200이 아닌 응답을 모두 모아 보이고, 하나라도 있으면 종료 코드 1.
"""
import argparse, asyncio, glob, json, os, re, sys, time, urllib.parse

import aiohttp

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://changgi.github.io/archive-tools/'
ORIGIN = 'https://changgi.github.io'
PATH_PREFIX = '/archive-tools/'
UA = 'archive-tools-linkcheck/1.0 (+https://github.com/changgi/archive-tools)'

ATTR_RE = re.compile(r'''(?:href|src|poster|data-src|data-href|data-url|data-bg|action)\s*=\s*["']([^"']+)["']''', re.I)
SRCSET_RE = re.compile(r'''srcset\s*=\s*["']([^"']+)["']''', re.I)
META_RE = re.compile(r'''<meta[^>]+(?:property|name)\s*=\s*["'](?:og:image|og:url|twitter:image)["'][^>]*>''', re.I)
CONTENT_RE = re.compile(r'''content\s*=\s*["']([^"']+)["']''', re.I)
FETCH_RE = re.compile(r'''fetch\(\s*["'`]([^"'`]+)["'`]''')
CSSURL_RE = re.compile(r'''url\(\s*["']?([^"')]+)["']?\s*\)''')


def seeds():
    """크롤링 씨앗 — 루트, 발표 페이지, 예제 상단, 편 폴더 203편의 index·exhibit·handout, 따라하기 사이트."""
    out = [BASE, BASE + 'examples/', BASE + 'presentation/', BASE + 'presentation/index.html', BASE + 'index.html', BASE + '404.html']
    for f in sorted(glob.glob(os.path.join(ROOT, 'examples', '*.html'))):
        out.append(BASE + 'examples/' + os.path.basename(f))
    for f in sorted(glob.glob(os.path.join(ROOT, 'presentation', '*.html'))):
        out.append(BASE + 'presentation/' + os.path.basename(f))
    for pat in ('index.html', 'exhibit.html', 'handout.html', 'proof.html'):
        for d in sorted(glob.glob(os.path.join(ROOT, 'examples', '*', pat))):
            out.append(BASE + os.path.relpath(d, ROOT).replace(os.sep, '/'))
    for d in sorted(glob.glob(os.path.join(ROOT, 'examples', 'tutorial', 'site', '**', '*.html'), recursive=True)):
        out.append(BASE + os.path.relpath(d, ROOT).replace(os.sep, '/'))
    return out


def normalize(url, page):
    """상대 주소를 절대 주소로. 같은 출처가 아니면 'EXTERNAL', 볼 것이 아니면 None."""
    u = urllib.parse.urljoin(page, url.strip())
    sp = urllib.parse.urlsplit(u)
    if sp.scheme not in ('http', 'https'):
        return None
    u = urllib.parse.urlunsplit((sp.scheme, sp.netloc, sp.path, sp.query, ''))
    if f'{sp.scheme}://{sp.netloc}' != ORIGIN:
        return 'EXTERNAL'
    if sp.path == '/archive-tools':
        u = ORIGIN + PATH_PREFIX
    if not sp.path.startswith(PATH_PREFIX):
        return None
    return u


def refs_from_html(html, page):
    found = set()
    for h in ATTR_RE.findall(html):
        found.add(h)
    for ss in SRCSET_RE.findall(html):
        for part in ss.split(','):
            cand = part.strip().split(' ')[0]
            if cand:
                found.add(cand)
    for tag in META_RE.findall(html):
        for c in CONTENT_RE.findall(tag):
            found.add(c)
    for h in FETCH_RE.findall(html):
        found.add(h)
    for h in CSSURL_RE.findall(html):
        found.add(h)
    # 자바스크립트가 값을 채우는 틀(${i.f}, {{ }}, 'a'+b)은 실제 주소가 아니므로 뺍니다.
    # base64 데이터 URI 조각(+ · %23)도 주소가 아니므로 뺍니다.
    clean = set()
    for h in found:
        if re.search(r'[{}]', h) or h.startswith('$') or '+' in h or '%23' in h or len(h) > 300:
            continue
        clean.add(h)
    return clean


async def fetch(session, url, sem, timeout, method='GET', tries=3):
    """200이 나올 때까지(최대 tries) 다시 물어봅니다. GitHub Pages는 몰리면 404/503을 돌려줍니다."""
    last = (None, 'no-attempt', b'', url)
    for attempt in range(tries):
        async with sem:
            try:
                async with session.request(method, url, allow_redirects=True,
                                           timeout=aiohttp.ClientTimeout(total=timeout)) as r:
                    body = await r.read() if (method == 'GET' and r.status == 200) else b''
                    last = (r.status, r.headers.get('content-type', ''), body, str(r.url))
                    if r.status == 200:
                        return last
            except Exception as e:  # noqa: BLE001
                last = (None, type(e).__name__, b'', url)
        await asyncio.sleep(0.8 * (attempt + 1))
    return last


async def main(args):
    sem = asyncio.Semaphore(args.concurrency)
    connector = aiohttp.TCPConnector(limit=args.concurrency * 2, ttl_dns_cache=300)
    headers = {'User-Agent': UA, 'Accept-Encoding': 'gzip, deflate'}
    seen_pages, seen_assets, seen_external = set(), set(), set()
    found_on, results = {}, {}
    queue = sorted(set(seeds()))
    async with aiohttp.ClientSession(connector=connector, headers=headers) as session:
        # 1단계: 페이지를 따라가며 참조를 모읍니다.
        while queue:
            batch, queue = queue[:args.batch], queue[args.batch:]
            todo = [u for u in batch if u not in seen_pages]
            seen_pages.update(todo)
            got = await asyncio.gather(*[fetch(session, u, sem, args.timeout) for u in todo])
            for url, (status, ctype, body, final) in zip(todo, got):
                results[url] = {'status': status, 'type': ctype, 'final': final}
                if status != 200 or not body:
                    continue
                text = body.decode('utf-8', 'replace')
                if 'html' in ctype.lower() or url.endswith('/') or url.endswith('.html'):
                    for ref in refs_from_html(text, url):
                        n = normalize(ref, url)
                        if not n:
                            continue
                        if n == 'EXTERNAL':
                            seen_external.add(ref)
                            continue
                        found_on.setdefault(n, url)
                        if urllib.parse.urlsplit(n).path.endswith('.css'):
                            seen_assets.add(n)
                        elif re.search(r'(?:/|\.html?)$', urllib.parse.urlsplit(n).path):
                            if n not in seen_pages:
                                queue.append(n)
                        else:
                            seen_assets.add(n)
                elif 'css' in ctype.lower():
                    for ref in CSSURL_RE.findall(text):
                        n = normalize(ref, url)
                        if not n or n == 'EXTERNAL':
                            continue
                        found_on.setdefault(n, url)
                        seen_assets.add(n)
        # 2단계: 페이지·자원의 상태를 확인합니다(HEAD, 안 되면 GET).
        assets = sorted(seen_assets - set(results))
        print(f'페이지 {len(seen_pages)}쪽 · 자원 {len(assets)}개 확인 중…', flush=True)
        for i in range(0, len(assets), args.batch):
            chunk = assets[i:i + args.batch]
            got = await asyncio.gather(*[fetch(session, u, sem, args.timeout, 'HEAD', tries=1) for u in chunk])
            retry = []
            for url, (status, ctype, body, final) in zip(chunk, got):
                if status == 200:
                    results[url] = {'status': status, 'type': ctype, 'final': final}
                else:
                    retry.append(url)   # HEAD를 막는 서버·일시 오류 → GET으로 다시
            got2 = await asyncio.gather(*[fetch(session, u, sem, args.timeout, 'GET', tries=3) for u in retry])
            for url, (status, ctype, body, final) in zip(retry, got2):
                results[url] = {'status': status, 'type': ctype, 'final': final}
            print(f'  {min(i + args.batch, len(assets))}/{len(assets)}', flush=True)

    bad = {u: dict(v, found_on=found_on.get(u, '(씨앗)')) for u, v in results.items() if v['status'] != 200}
    ok = len(results) - len(bad)
    summary = {
        'checked_at': time.strftime('%Y-%m-%dT%H:%M:%S%z'),
        'base': BASE,
        'pages_crawled': len(seen_pages),
        'assets_checked': len(assets),
        'urls_checked': len(results),
        'ok': ok,
        'failed': len(bad),
        'external_links_seen': len(seen_external),
        'failures': dict(sorted(bad.items())),
    }
    print()
    print(f"RESULT: {ok}/{len(results)} HTTP 200 · 실패 {len(bad)}건 · 페이지 {len(seen_pages)}쪽 · 자원 {len(assets)}개 · 바깥 링크 {len(seen_external)}종")
    for u, v in sorted(bad.items())[:80]:
        print(f"  {v['status']}  {u.replace(BASE, '')}   ← {v['found_on'].replace(BASE, '')}")
    if args.json:
        with open(args.json, 'w', encoding='utf-8') as f:
            json.dump(summary, f, ensure_ascii=False, indent=1)
        print('JSON:', args.json)
    return 1 if bad else 0


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--concurrency', type=int, default=8)
    ap.add_argument('--batch', type=int, default=24)
    ap.add_argument('--timeout', type=float, default=40)
    ap.add_argument('--json', default='')
    a = ap.parse_args()
    sys.exit(asyncio.run(main(a)))
