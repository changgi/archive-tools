#!/usr/bin/env python3
"""archive-tools MCP 운영 엔드포인트 — 동시 부하(15병렬)와 비정상 요청(퍼징) 점검.

  python3 mcp/scripts/load_fuzz.py
  python3 mcp/scripts/load_fuzz.py --url https://archive-tools-mcp.vercel.app/api/mcp --parallel 15 --rounds 3
  python3 mcp/scripts/load_fuzz.py --json-out mcp/scripts/load_fuzz_result.json

1) 부하: curation_search · curation_item · curation_stats · health 를 섞어 15개를 동시에 보냅니다.
   모두 HTTP 200 · JSON-RPC 오류 0건이어야 하고, 응답 시간 p50/p95를 잽니다.
2) 퍼징: 깨진 JSON · 없는 메서드 · 없는 도구 · 10KB 질의 · 잘못된 Content-Type/Accept ·
   이상한 id/params · 배치 · 깊은 중첩 · 깨진 UTF-8 등을 보냅니다. 서버가 500으로 죽지 않고
   4xx 또는 JSON-RPC 오류(-32xxx)로 답하면 통과입니다. 마지막에 정상 호출로 서버가 살아 있는지 봅니다.

종료 코드: 5xx·무응답·서버 다운이 하나라도 있으면 1.
"""
import argparse, asyncio, json, ssl, statistics, sys, time, urllib.error, urllib.request

DEFAULT_URL = 'https://archive-tools-mcp.vercel.app/api/mcp'
HEAD = {
    'Content-Type': 'application/json',
    'Accept': 'application/json, text/event-stream',
    'MCP-Protocol-Version': '2025-06-18',
    'User-Agent': 'archive-tools-load-fuzz/1.0 (+https://github.com/changgi/archive-tools)',
}


def parse(body):
    s = (body or '').strip()
    if not s:
        return None
    if s.startswith('{') or s.startswith('['):
        try:
            return json.loads(s)
        except json.JSONDecodeError:
            return None
    out = []
    for blk in s.split('\n\n'):
        for line in blk.splitlines():
            if line.startswith('data:'):
                try:
                    out.append(json.loads(line[5:].strip()))
                except json.JSONDecodeError:
                    pass
    return out[-1] if out else None


def send(url, raw, headers=None, method='POST', timeout=60):
    """raw는 bytes 또는 dict. 상태·본문·소요(ms)를 돌려줍니다."""
    data = raw if isinstance(raw, bytes) else json.dumps(raw, ensure_ascii=False).encode()
    req = urllib.request.Request(url, data=data if method == 'POST' else None, method=method,
                                 headers=headers or HEAD)
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode('utf-8', 'replace'), (time.time() - t0) * 1000, dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8', 'replace'), (time.time() - t0) * 1000, dict(e.headers)
    except Exception as e:  # noqa: BLE001
        return 0, f'{type(e).__name__}: {e}', (time.time() - t0) * 1000, {}


def rpc(method, params, ident=1):
    body = {'jsonrpc': '2.0', 'method': method, 'params': params}
    if ident is not None:
        body['id'] = ident
    return body


INIT = rpc('initialize', {'protocolVersion': '2025-06-18', 'capabilities': {},
                          'clientInfo': {'name': 'load-fuzz', 'version': '1.0'}}, 1)

CALLS = [
    ('curation_search', {'query': '혼서'}),
    ('curation_search', {'query': '안동', 'limit': 5}),
    ('curation_item', {'id': 'EP.17#1'}),
    ('curation_item', {'id': 'EP.124#2', 'part': 'story'}),
    ('curation_stats', {}),
    ('health', {}),
    ('curation_lacuna', {'id': 'EP.02#2'}),
    ('curation_lacuna', {'ep': '145'}),
]


async def one_load(url, sem, tool, args, idx):
    loop = asyncio.get_running_loop()
    async with sem:
        st, body, ms, _ = await loop.run_in_executor(None, send, url, rpc('tools/call', {'name': tool, 'arguments': args}, idx))
    msg = parse(body)
    err = ''
    if isinstance(msg, dict) and 'error' in msg:
        err = f"{msg['error'].get('code')}: {str(msg['error'].get('message'))[:80]}"
    iserr = bool(isinstance(msg, dict) and (msg.get('result') or {}).get('isError'))
    return {'tool': tool, 'args': args, 'http': st, 'ms': round(ms), 'bytes': len(body.encode()),
            'rpc_error': err, 'tool_error': iserr}


def pct(xs, p):
    xs = sorted(xs)
    if not xs:
        return 0
    k = max(0, min(len(xs) - 1, int(round((p / 100) * (len(xs) - 1)))))
    return xs[k]


def fuzz_cases():
    big = '가' * 1024 * 10  # 10KB(UTF-8로 30KB)
    return [
        ('깨진 JSON 바디', b'{"jsonrpc":"2.0","id":1,"method":"tools/list",', HEAD, 'POST'),
        ('빈 바디', b'', HEAD, 'POST'),
        ('JSON-RPC 아닌 JSON', b'{"hello":"world"}', HEAD, 'POST'),
        ('없는 메서드', rpc('tools/nonexistent', {}, 2), HEAD, 'POST'),
        ('없는 도구 이름', rpc('tools/call', {'name': 'no_such_tool', 'arguments': {}}, 3), HEAD, 'POST'),
        ('10KB 초대형 질의', rpc('tools/call', {'name': 'curation_search', 'arguments': {'query': big}}, 4), HEAD, 'POST'),
        ('잘못된 Content-Type(text/plain)', rpc('tools/list', {}, 5),
         {'Content-Type': 'text/plain', 'Accept': 'application/json, text/event-stream'}, 'POST'),
        ('Accept: text/html', rpc('tools/list', {}, 6),
         {'Content-Type': 'application/json', 'Accept': 'text/html'}, 'POST'),
        ('jsonrpc 필드 없음', {'id': 7, 'method': 'tools/list', 'params': {}}, HEAD, 'POST'),
        ('id가 객체', {'jsonrpc': '2.0', 'id': {'a': 1}, 'method': 'tools/list', 'params': {}}, HEAD, 'POST'),
        ('params가 문자열', {'jsonrpc': '2.0', 'id': 8, 'method': 'tools/list', 'params': 'nope'}, HEAD, 'POST'),
        ('배치(배열) 요청', [rpc('tools/list', {}, 9), rpc('health', {}, 10)], HEAD, 'POST'),
        ('깊은 중첩 params', {'jsonrpc': '2.0', 'id': 11, 'method': 'tools/call',
                              'params': {'name': 'health', 'arguments': json.loads('[' * 120 + ']' * 120)}}, HEAD, 'POST'),
        ('깨진 UTF-8 바이트', b'{"jsonrpc":"2.0","id":12,"method":"tools/call","params":{"name":"curation_search","arguments":{"query":"\xff\xfe"}}}', HEAD, 'POST'),
        ('GET 메서드', None, HEAD, 'GET'),
        ('DELETE 메서드', None, HEAD, 'DELETE'),
        ('256KB 쓰레기 바디', b'"' + b'a' * 262144 + b'"', HEAD, 'POST'),
        ('null 파라미터', {'jsonrpc': '2.0', 'id': 13, 'method': 'tools/call', 'params': None}, HEAD, 'POST'),
        ('arguments 없음', {'jsonrpc': '2.0', 'id': 14, 'method': 'tools/call', 'params': {'name': 'health'}}, HEAD, 'POST'),
    ]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--url', default=DEFAULT_URL)
    ap.add_argument('--parallel', type=int, default=15)
    ap.add_argument('--rounds', type=int, default=3)
    ap.add_argument('--json-out', default='')
    a = ap.parse_args()

    print(f'endpoint: {a.url}')
    st, body, ms, _ = send(a.url, INIT)
    msg = parse(body)
    server = ((msg or {}).get('result') or {}).get('serverInfo') if isinstance(msg, dict) else None
    print(f'initialize: HTTP {st} · {ms:.0f}ms · server={server}')
    if st != 200:
        print('initialize 실패 — 부하 점검을 멈춥니다.', file=sys.stderr)
        return 1

    # ── 1) 동시 부하 ────────────────────────────────────────────────
    async def load():
        sem = asyncio.Semaphore(a.parallel)
        rows = []
        # 예열 — 첫 버스트의 콜드스타트(1초대)를 측정값에 섞지 않으려고 한 판 먼저 돌립니다.
        warm = [CALLS[i % len(CALLS)] for i in range(a.parallel)]
        await asyncio.gather(*[one_load(a.url, sem, t, g, 1 + i) for i, (t, g) in enumerate(warm)])
        print(f'  예열 {a.parallel}건 완료', flush=True)
        for r in range(a.rounds):
            batch = [CALLS[(r * a.parallel + i) % len(CALLS)] for i in range(a.parallel)]
            got = await asyncio.gather(*[one_load(a.url, sem, t, g, 1000 + r * 100 + i) for i, (t, g) in enumerate(batch)])
            rows += got
            print(f'  부하 {r + 1}/{a.rounds}: {len(got)}건 동시 · HTTP 200 {sum(1 for x in got if x["http"] == 200)}건'
                  f' · 최대 {max(x["ms"] for x in got)}ms', flush=True)
            await asyncio.sleep(0.5)
        return rows

    rows = asyncio.run(load())
    times = [r['ms'] for r in rows]
    ok200 = sum(1 for r in rows if r['http'] == 200)
    rpc_err = [r for r in rows if r['rpc_error'] or r['tool_error']]
    print()
    print(f'[부하] 요청 {len(rows)}건 · HTTP 200 {ok200}건({ok200 / len(rows) * 100:.0f}%)'
          f' · p50 {pct(times, 50)}ms · p95 {pct(times, 95)}ms · 최대 {max(times)}ms'
          f' · RPC/도구 오류 {len(rpc_err)}건')
    by_tool = {}
    for r in rows:
        by_tool.setdefault(r['tool'], []).append(r['ms'])
    for t, xs in by_tool.items():
        print(f'    {t:<17} n={len(xs):<3} p50 {pct(xs, 50):>5}ms  p95 {pct(xs, 95):>5}ms  최대 {max(xs):>5}ms')

    # ── 2) 퍼징 ────────────────────────────────────────────────────
    print('\n[퍼징] 비정상 요청 — 500(크래시) 없이 4xx·JSON-RPC 오류로 답해야 통과')
    fuzz_rows = []
    for name, body, headers, method in fuzz_cases():
        st, text, ms, _ = send(a.url, body, headers, method, timeout=90)
        msg = parse(text)
        rpc_err = msg.get('error') if isinstance(msg, dict) else None
        code = (rpc_err or {}).get('code')
        note = ''
        if rpc_err:
            note = f"JSON-RPC {code}: {str(rpc_err.get('message'))[:70]}"
        elif isinstance(msg, dict) and msg.get('result') is not None:
            note = '정상 응답(관대하게 받음)'
        elif st >= 400:
            note = (text or '').strip().replace('\n', ' ')[:70]
        ok = st != 0 and st < 500
        fuzz_rows.append({'case': name, 'http': st, 'ms': round(ms), 'ok': ok, 'note': note})
        print(f"  {'PASS' if ok else 'FAIL'}  {name:<28} HTTP {st:<3} {ms:>6.0f}ms  {note}")

    # ── 3) 퍼징 뒤 서버 생존 ───────────────────────────────────────
    st, body, ms, _ = send(a.url, rpc('tools/call', {'name': 'health', 'arguments': {}}, 999))
    msg = parse(body)
    alive = st == 200 and isinstance(msg, dict) and 'result' in msg
    print(f"\n[생존] 퍼징 뒤 health 호출: HTTP {st} · {ms:.0f}ms · {'정상' if alive else '실패'}")

    fuzz_fail = [r for r in fuzz_rows if not r['ok']]
    load_bad = ok200 != len(rows) or rpc_err
    print()
    print(f"RESULT: 부하 {'PASS' if not load_bad else 'FAIL'} · 퍼징 {len(fuzz_rows) - len(fuzz_fail)}/{len(fuzz_rows)} PASS · 생존 {'PASS' if alive else 'FAIL'}")
    if a.json_out:
        json.dump({'checked_at': time.strftime('%Y-%m-%dT%H:%M:%S%z'), 'url': a.url, 'server': server,
                   'parallel': a.parallel, 'rounds': a.rounds,
                   'load': {'requests': len(rows), 'http200': ok200, 'p50_ms': pct(times, 50),
                            'p95_ms': pct(times, 95), 'max_ms': max(times),
                            'rpc_errors': rpc_err, 'by_tool': {t: {'n': len(xs), 'p50': pct(xs, 50), 'p95': pct(xs, 95), 'max': max(xs)} for t, xs in by_tool.items()}},
                   'fuzz': fuzz_rows, 'alive_after_fuzz': alive},
                  open(a.json_out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('JSON:', a.json_out)
    return 0 if (not load_bad and not fuzz_fail and alive) else 1


if __name__ == '__main__':
    sys.exit(main())
