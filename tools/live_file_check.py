#!/usr/bin/env python3
"""저장소에 있는 파일 목록을 그대로 라이브 주소로 바꿔 전수 확인합니다(배포 누락 찾기).

  python3 tools/live_file_check.py --prefix examples/ presentation/
  python3 tools/live_file_check.py --sample 200 --seed 7 --json out.json
  python3 tools/live_file_check.py --list .ana/head_examples.txt --json out.json

`git ls-tree`로 HEAD의 파일 목록을 받아(한글 경로 포함) 비동기로 HTTP 상태를 확인합니다.
GitHub Pages는 몰리면 404를 섞어 돌려주므로 200이 아닌 응답은 쉬어 가며 세 번 다시 묻습니다.
종료 코드: 200이 아닌 파일이 하나라도 있으면 1.
"""
import argparse, asyncio, json, random, subprocess, sys, time, urllib.parse

import aiohttp

ROOT = '.'
HOST = 'https://changgi.github.io/archive-tools/'
UA = 'archive-tools-filecheck/1.0 (+https://github.com/changgi/archive-tools)'


def git_files(prefixes):
    out = subprocess.run(['git', '-c', 'core.quotePath=false', 'ls-tree', '-r', '--name-only', 'HEAD'],
                         capture_output=True, text=True, check=True).stdout.split('\n')
    return [f for f in out if f and any(f.startswith(p) for p in prefixes)]


async def check(session, path, sem, timeout, tries=4):
    url = HOST + urllib.parse.quote(path)
    last = None
    for attempt in range(tries):
        async with sem:
            for method in ('HEAD', 'GET'):
                try:
                    async with session.request(method, url, allow_redirects=True,
                                               timeout=aiohttp.ClientTimeout(total=timeout)) as r:
                        last = r.status
                        if r.status == 200:
                            return path, 200, str(r.url)
                        if method == 'HEAD':
                            continue
                except Exception as e:  # noqa: BLE001
                    last = type(e).__name__
        await asyncio.sleep(1.0 * (attempt + 1))
    return path, last, url


async def main(args):
    files = [l.strip() for l in open(args.list) if l.strip()] if args.list else git_files(args.prefix or ['examples/'])
    if args.sample:
        random.seed(args.seed)
        files = random.sample(files, min(args.sample, len(files)))
    sem = asyncio.Semaphore(args.concurrency)
    conn = aiohttp.TCPConnector(limit=args.concurrency * 2, ttl_dns_cache=300)
    headers = {'User-Agent': UA, 'Accept-Encoding': 'gzip, deflate'}
    bad, t0 = [], time.time()
    print(f'파일 {len(files):,}개 확인 시작 (동시 {args.concurrency})', flush=True)
    async with aiohttp.ClientSession(connector=conn, headers=headers) as s:
        for i in range(0, len(files), 300):
            chunk = files[i:i + 300]
            got = await asyncio.gather(*[check(s, f, sem, args.timeout) for f in chunk])
            bad += [(f, st) for f, st, _ in got if st != 200]
            print(f'  {min(i + 300, len(files)):,}/{len(files):,} · 실패 {len(bad)} · {time.time() - t0:.0f}s', flush=True)
    print()
    print(f'RESULT: {len(files) - len(bad):,}/{len(files):,} HTTP 200 · 실패 {len(bad)}건')
    for f, st in bad[:60]:
        print(f'  {st}  {f}')
    if args.json:
        json.dump({'checked_at': time.strftime('%Y-%m-%dT%H:%M:%S%z'), 'files': len(files),
                   'ok': len(files) - len(bad), 'failures': [[f, st] for f, st in bad]},
                  open(args.json, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('JSON:', args.json)
    return 1 if bad else 0


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--list', default='')
    ap.add_argument('--prefix', nargs='*', default=['examples/'])
    ap.add_argument('--sample', type=int, default=0)
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--concurrency', type=int, default=10)
    ap.add_argument('--timeout', type=float, default=30)
    ap.add_argument('--json', default='')
    a = ap.parse_args()
    sys.exit(asyncio.run(main(a)))
