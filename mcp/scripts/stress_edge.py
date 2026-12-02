#!/usr/bin/env python3
"""archive-tools MCP 엣지케이스 · 응답속도 스트레스 점검.

까다로운 입력을 실제 엔드포인트에 던져 (1) 어떤 안내가 돌아오는지, (2) 도구별 응답 시간
(min/median/p95)을 잰다. 계약(19/19 · 골든 15/15)은 건드리지 않고, 안내 문구만 봐서
불친절한 곳을 찾는 것이 목적이다.

  python3 mcp/scripts/stress_edge.py --url https://archive-tools-mcp.vercel.app/api/mcp
  python3 mcp/scripts/stress_edge.py --repeat 15 --json-out mcp/scripts/stress_result.json
  python3 mcp/scripts/stress_edge.py --skip-live     # aks_manifest 실시간 호출 빼기

종료 코드: 엣지케이스 중 '안내 없음/모호'가 하나라도 있으면 1, 전부 친절하면 0.
(응답 시간은 참고값으로만 찍고 실패로 세지 않는다 — 네트워크에 따라 달라진다.)
"""
import argparse
import json
import statistics
import sys
import time
import urllib.error
import urllib.request

LIMIT = 23800


def post(url, payload, timeout=120):
    data = json.dumps(payload).encode()
    req = urllib.request.Request(url, data=data, method='POST', headers={
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'MCP-Protocol-Version': '2025-06-18',
    })
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode('utf-8', 'replace'), time.time() - t0
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8', 'replace'), time.time() - t0


def parse(body):
    s = body.strip()
    if s.startswith('{'):
        return json.loads(s)
    out = []
    for blk in s.split('\n\n'):
        for line in blk.splitlines():
            if line.startswith('data:'):
                out.append(json.loads(line[5:].strip()))
    return out[-1] if out else {}


class Client:
    def __init__(self, url):
        self.url = url
        self.ident = 0
        self.init()

    def rpc(self, method, params):
        self.ident += 1
        st, body, dt = post(self.url, {'jsonrpc': '2.0', 'id': self.ident, 'method': method, 'params': params})
        msg = parse(body) if body else {}
        return st, msg, dt

    def init(self):
        st, msg, _ = self.rpc('initialize', {'protocolVersion': '2025-06-18', 'capabilities': {},
                                             'clientInfo': {'name': 'stress', 'version': '1.0'}})
        if 'error' in msg:
            raise SystemExit(f'initialize 실패: HTTP {st} {msg["error"]}')
        self.server = (msg.get('result') or {}).get('serverInfo') or {}

    def call(self, tool, args):
        st, msg, dt = self.rpc('tools/call', {'name': tool, 'arguments': args})
        rec = {'tool': tool, 'args': args, 'http': st, 'ms': round(dt * 1000), 'bytes': 0,
               'isError': False, 'text': '', 'error': '', 'status': ''}
        if 'error' in msg:
            err = msg['error']
            rec['error'] = f'{err.get("code")}: {err.get("message")}'
            rec['status'] = 'rpc-error'
            return rec
        res = msg.get('result') or {}
        txt = '\n'.join(c.get('text', '') for c in res.get('content', []) if c.get('type') == 'text')
        rec['text'] = txt
        rec['bytes'] = len(txt.encode())
        rec['isError'] = bool(res.get('isError'))
        rec['status'] = 'isError' if rec['isError'] else 'ok'
        return rec


def show(rec, n=170):
    body = rec['error'] or rec['text']
    return ' '.join(body.split())[:n]


# (이름, 도구, 인자, 기대 — 돌아온 본문/오류에서 확인할 조각들, 'any')
CASES = [
    # ── 없는 편 · 없는 문서 ───────────────────────────────────────────
    ('없는 편 EP.999 (검색)', 'curation_search', {'episode': 'EP.999'},
     ['찾지 못했습니다', '1~200'], 'all'),
    ('없는 편 EP.999 (편 상세)', 'curation_episode', {'episode': 'EP.999'},
     ['찾지 못했습니다', '1~200'], 'all'),
    ('편 번호 0', 'curation_episode', {'episode': '0'}, ['찾지 못했습니다'], 'all'),
    ('편 번호 음수', 'curation_episode', {'episode': '-3'}, ['찾지 못했습니다'], 'all'),
    ('없는 문서 EP.999#1', 'curation_item', {'id': 'EP.999#1'}, ['찾지 못했습니다', 'curation_search'], 'all'),
    ('문서 id 빈 문자열', 'curation_item', {'id': ''}, ['찾지 못했습니다', '형식'], 'all'),
    ('문서 id 공백', 'curation_item', {'id': '   '}, ['찾지 못했습니다'], 'all'),
    ('문서 id 이상한 값', 'curation_item', {'id': 'G002+AKS+NOPE'}, ['찾지 못했습니다'], 'all'),
    ('문서 id 소문자 ep.1#1', 'curation_item', {'id': 'ep.1#1'}, ['EP.01#1'], 'all'),
    ('편 안의 없는 순서 EP.01#99', 'curation_item', {'id': 'EP.01#99'}, ['찾지 못했습니다'], 'all'),
    # ── 빈 · 공백 · 특수문자 질의 ─────────────────────────────────────
    ('빈 질의 (필터만)', 'curation_search', {'query': ''}, ['큐레이션 검색'], 'all'),
    ('공백만 질의', 'curation_search', {'query': '   '}, ['큐레이션 검색'], 'all'),
    ('탭·줄바꿈 질의', 'curation_search', {'query': '\t\n  \n'}, ['큐레이션 검색'], 'all'),
    ('특수문자 질의', 'curation_search', {'query': '!!!@@@###$$$'}, ['없습니다'], 'all'),
    ('정규식 메타문자 질의', 'curation_search', {'query': '.*+?[](){}|\\'}, ['없습니다'], 'all'),
    ('SQL 비슷한 질의', 'curation_search', {'query': "' OR 1=1--"}, ['하나라도 든 문서'], 'all'),
    ('이모지 질의', 'curation_search', {'query': '😀📜'}, ['없습니다'], 'all'),
    ('아주 긴 질의(400자)', 'curation_search', {'query': '가' * 400}, ['질의가 깁니다'], 'all'),
    ('없는 유형', 'curation_search', {'type': '없는유형'}, ['없습니다'], 'all'),
    ('연도 뒤집힘 2000→1500', 'curation_search', {'year_from': 2000, 'year_to': 1500}, ['거꾸로'], 'all'),
    ('연도 범위 밖 3000', 'curation_search', {'year_from': 3000}, ['범위를 벗어나', '2100'], 'all'),
    ('연도 소수 1500.5', 'curation_search', {'year_from': 1500.5}, ['정수로 주세요'], 'all'),
    ('limit 0', 'curation_search', {'query': '고신', 'limit': 0}, ['범위를 벗어나', '1'], 'all'),
    # ── 한자 · 한글 혼용 ─────────────────────────────────────────────
    ('한자 질의 婚書', 'curation_search', {'query': '婚書'}, ['婚書'], 'all'),
    ('한글 질의 혼서', 'curation_search', {'query': '혼서'}, ['혼서'], 'all'),
    ('한자·한글 혼용 "婚書 혼서"', 'curation_search', {'query': '婚書 혼서'}, ['혼서'], 'all'),
    ('한자 낱자 婚', 'curation_search', {'query': '婚'}, ['婚'], 'all'),
    ('인물 한자 질의 李彦迪', 'curation_people', {'query': '李彦迪'}, ['이언적', '찾지'], 'any'),
    # ── 24KB 한도 · part 나눠 받기 ────────────────────────────────────
    ('part=99 (허용 밖)', 'curation_item', {'id': 'EP.01#1', 'part': '99'}, ['part는', 'reading'], 'all'),
    ('part 대문자 ALL', 'curation_item', {'id': 'EP.01#1', 'part': 'ALL'}, ['■ 판독', '■ 이야기'], 'all'),
    ('part=" story " (공백·소문자)', 'curation_item', {'id': 'EP.01#1', 'part': ' story '}, ['■ 이야기'], 'all'),
    ('part=reading', 'curation_item', {'id': 'EP.01#1', 'part': 'reading'}, ['■ 원문'], 'all'),
    ('max_chars 10000 (상한 밖)', 'curation_item', {'id': 'EP.01#1', 'max_chars': 10000},
     ['범위를 벗어나', '6000'], 'all'),
    ('max_chars 400 (하한)', 'curation_item', {'id': 'EP.01#1', 'max_chars': 400}, ['■ 판독'], 'all'),
    ('가장 큰 응답 — 인물 60명(17.6KB)', 'curation_people', {'query': '', 'limit': 60}, ['인물', '문서'], 'all'),
    # ── 실시간 aks_* ────────────────────────────────────────────────
    ('aks_catalog 없는 분류', 'aks_catalog', {'group': '없는분류'}, ['없습니다', '분류'], 'all'),
    ('aks_find 빈 이름', 'aks_find', {'query': ''}, ['찾지 못했습니다', 'aks_catalog'], 'all'),
    ('aks_find 공백 이름', 'aks_find', {'query': '   '}, ['찾지 못했습니다', 'aks_catalog'], 'all'),
    ('aks_manifest 이름 없음', 'aks_manifest', {}, ['name 또는 data_url'], 'all'),
    ('aks_manifest 없는 소장처', 'aks_manifest', {'name': '없는소장처XYZ'}, ['찾지 못했습니다', 'aks_find'], 'all'),
    ('aks_manifest 잘못된 정규식', 'aks_manifest', {'name': '독락당', 'match': '['}, ['정규식', '읽을 수 없습니다'], 'all'),
    ('aks_manifest 외부 data_url', 'aks_manifest', {'data_url': 'https://example.com/'}, ['archive.aks.ac.kr', 'data_url'], 'all'),
    # ── 문서 유형 사전 · 통계 · 헬스 ──────────────────────────────────
    ('doc_type 빈 질의', 'doc_type', {'query': ''}, ['찾지 못했습니다', '고신'], 'all'),
    ('doc_type 한자 婚書', 'doc_type', {'query': '婚書'}, ['혼서', '찾지'], 'any'),
    ('doc_type 자모 ㅁㄴㅇ', 'doc_type', {'query': 'ㅁㄴㅇ'}, ['찾지 못했습니다', 'curation_search'], 'all'),
    ('health 그대로', 'health', {}, ['데이터 지문'], 'all'),
    # ── 빈칸(□) 추정 ─────────────────────────────────────────────
    ('curation_lacuna 인자 없음', 'curation_lacuna', {}, ['빈칸(□) 추정', 'curation_lacuna(id='], 'all'),
    ('curation_lacuna 없는 문서', 'curation_lacuna', {'id': 'EP.999#1'}, ['찾지 못했습니다', '1~200'], 'all'),
    ('curation_lacuna 빈칸 없는 문서', 'curation_lacuna', {'id': 'EP.17#1'}, ['없습니다', 'field="read"'], 'all'),
    ('curation_lacuna 없는 편', 'curation_lacuna', {'ep': 'EP.999'}, ['찾지 못했습니다'], 'all'),
    ('curation_lacuna field=99', 'curation_lacuna', {'id': 'EP.02#2', 'field': '99'}, ['field는', 'original'], 'all'),
    ('curation_lacuna field 대문자', 'curation_lacuna', {'id': 'EP.02#2', 'field': 'ORIGINAL'}, ['二十⟦□⟧行'], 'all'),
    ('curation_lacuna max_candidates=9', 'curation_lacuna', {'id': 'EP.02#2', 'max_candidates': 9},
     ['범위를 벗어나', '5'], 'all'),
    ('curation_lacuna 가장 큰 문서', 'curation_lacuna', {'id': 'EP.06#7'}, ['빈칸', '원문 이미지'], 'all'),
    # ── 빈칸(□) 추정 — 여러 문서 일괄(ids=) ────────────────────────
    ('ids 3건 일괄', 'curation_lacuna', {'ids': 'EP.02#2,EP.39#1,EP.184#1'},
     ['빈칸 일괄 조회', '요청 3건', '합계:'], 'all'),
    ('ids 배열로', 'curation_lacuna', {'ids': ['EP.02#2', 'EP.145#1']}, ['빈칸 일괄 조회', '요청 2건'], 'all'),
    ('ids 모르는 ID 섞임', 'curation_lacuna', {'ids': 'EP.02#2,EP.999#9'},
     ['찾지 못한 ID', 'EP.999#9'], 'all'),
    ('ids 전부 모르는 ID', 'curation_lacuna', {'ids': 'EP.999#9,XX'},
     ['찾지 못한 ID'], 'all'),
    ('ids □ 없는 문서만', 'curation_lacuna', {'ids': 'EP.01#1,EP.01#2'}, ['□ 없음', '□ 없는 문서'], 'all'),
    ('ids 공백만(무시)', 'curation_lacuna', {'ids': '   '}, ['빈칸(□) 추정', 'curation_lacuna(id='], 'all'),
    ('ids max_docs=0(최소 1)', 'curation_lacuna', {'ids': 'EP.02#2,EP.39#1', 'max_docs': 0},
     ['최소값', '요청 2건'], 'all'),
    ('ids 중복·구분자 섞임', 'curation_lacuna', {'ids': 'EP.02#2; EP.02#2\nEP.39#1'},
     ['요청 2건', '빈칸 일괄 조회'], 'all'),
    ('ids + id 함께(단건 우선)', 'curation_lacuna', {'id': 'EP.02#2', 'ids': 'EP.39#1'},
     ['二十⟦□⟧行', '빈칸 1자리'], 'all'),
    # ── 빈칸(□) 추정 — 임의 텍스트(text=) ──────────────────────────
    ('text 공백만', 'curation_lacuna', {'text': '   '}, ['text가 비었습니다', '예:'], 'all'),
    ('text 줄바꿈·탭만', 'curation_lacuna', {'text': '\n\t  \n'}, ['text가 비었습니다'], 'all'),
    ('text □ 없음', 'curation_lacuna', {'text': '陰曆八月二十行 景孝殿忌辰祭'}, ['□(빈칸)가 없습니다', '□로 바꿔'], 'all'),
    ('text 2,001자(상한 초과)', 'curation_lacuna', {'text': '□' * 2001}, ['2,000자까지입니다', '2,001자'], 'all'),
    ('text 2,000자(상한 바로 아래)', 'curation_lacuna', {'text': '陰曆八月二十□行' + '景孝殿忌辰祭親行時' * 60},
     ['직접 입력', '빈칸'], 'all'),
    ('text □만 있음', 'curation_lacuna', {'text': '□□□'}, ['직접 입력', '원문 □ 불변'], 'all'),
    ('text 이모지·기호 섞임', 'curation_lacuna', {'text': '😀□📜 !!'}, ['직접 입력', '원문 □ 불변'], 'all'),
    ('text 여러 줄', 'curation_lacuna', {'text': '崇禎紀元後四乙卯三月□日\n嘉善大夫行龍驤衛副護軍鄭□'},
     ['직접 입력', '2자리'], 'all'),
    ('text + 없는 문서 id', 'curation_lacuna', {'id': 'EP.999#1', 'text': '兼□□使'},
     ['찾지 못했습니다', '1~200'], 'all'),
    ('text + 있는 문서 id (id 우선)', 'curation_lacuna', {'id': 'EP.02#2', 'text': '兼□□使'},
     ['二十⟦□⟧行', 'id·ep를 먼저'], 'all'),
    ('text + doc_type 모르는 유형', 'curation_lacuna', {'text': '兼□□使爲差定事', 'doc_type': '없는유형'},
     ['직접 입력', '유형 없는유형'], 'all'),
    ('text + field=read(무시해도 안전)', 'curation_lacuna', {'text': '兼□□使爲差定事', 'field': 'read'},
     ['직접 입력'], 'all'),
]

# (이름, method, params, 기대 — 본문/오류에서 찾을 조각들, 'all'|'any')
# 프롬프트·리소스도 도구와 같은 HTTP 경로를 타지만 실패 방식이 다르다 — 없는 이름·필수 인자 누락이
# 서버 오류(500)가 아니라 JSON-RPC 오류/한국어 안내로 끝나야 한다.
METHOD_CASES = [
    ('prompts/list 인자 없이', 'prompts/list', {}, ['lacuna-verify', 'archive-cross-check'], 'all'),
    ('prompts/get 설정한 프롬프트 4종', 'prompts/get', {'name': 'lacuna-verify', 'arguments': {}},
     ['curation_lacuna', '미확정 참고용'], 'all'),
    ('prompts/get episode-curation 인자 없음', 'prompts/get', {'name': 'episode-curation', 'arguments': {}},
     ['아직 주제가 없습니다', 'curation_search'], 'all'),
    ('prompts/get 없는 프롬프트', 'prompts/get', {'name': '없는프롬프트', 'arguments': {}},
     ['not found', 'Unknown', 'Invalid', '-32602'], 'any'),
    ('prompts/get 필수 인자 누락(lineage-trace)', 'prompts/get', {'name': 'lineage-trace', 'arguments': {}},
     ['Invalid', 'required', 'person', '-32602'], 'any'),
    ('prompts/get 잘못된 인자 형식', 'prompts/get', {'name': 'archive-cross-check', 'arguments': {'doc': 123}},
     ['Invalid', 'expected', 'EP.', '-32602'], 'any'),
    ('resources/list 인자 없이', 'resources/list', {}, ['archive://corpus/overview', 'archive://lacuna/methodology'], 'all'),
    ('resources/read 없는 uri', 'resources/read', {'uri': 'archive://nope/none'},
     ['not found', 'Resource', '-32002'], 'any'),
    # SDK는 uri를 소문자로 맞춰 찾는다 — 통신 규약상 오류가 아니라 정상 응답이 오는 것이 맞다
    ('resources/read uri 대소문자 섞임', 'resources/read', {'uri': 'ARCHIVE://corpus/overview'},
     ['코퍼스 개요', '도구 13종'], 'all'),
]


def latency_runs(c, per_tool, n, skip_live):
    reps = {
        'curation_search': ('curation_search', {'query': '이언적'}),
        'curation_item': ('curation_item', {'id': 'EP.01#1'}),
        'curation_episode': ('curation_episode', {'episode': 'EP.124'}),
        'curation_people': ('curation_people', {'query': '최진립'}),
        'curation_timeline': ('curation_timeline', {'year_from': 1592, 'year_to': 1598}),
        'curation_quotes': ('curation_quotes', {'query': '농사'}),
        'doc_type': ('doc_type', {'query': '홍패'}),
        'curation_stats': ('curation_stats', {}),
        'aks_catalog': ('aks_catalog', {'group': '문중', 'region': '경주'}),
        'aks_find': ('aks_find', {'query': '독락당'}),
        'health': ('health', {}),
        'curation_lacuna': ('curation_lacuna', {'id': 'EP.02#2'}),
        'aks_manifest': ('aks_manifest', {'name': '경주 옥산 여주이씨 독락당', 'limit': 10, 'pages': 0}),
    }
    out = {}
    for name, (tool, args) in reps.items():
        if name == 'aks_manifest' and skip_live:
            continue
        times = []
        for _ in range(n):
            r = c.call(tool, args)
            if r['error']:
                times.append(None)
                continue
            times.append(r['ms'])
        good = sorted(t for t in times if t is not None)
        if not good:
            out[name] = {'n': 0}
            continue
        k = max(1, int(round((len(good) - 1) * 0.95)))
        out[name] = {
            'n': len(good),
            'min': good[0],
            'median': int(statistics.median(good)),
            'p95': good[k],
            'max': good[-1],
        }
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--url', default='https://archive-tools-mcp.vercel.app/api/mcp')
    ap.add_argument('--repeat', type=int, default=15, help='도구별 응답시간 반복 횟수')
    ap.add_argument('--skip-live', action='store_true')
    ap.add_argument('--json-out', default='')
    ap.add_argument('--quiet', action='store_true')
    a = ap.parse_args()

    c = Client(a.url)
    print(f'endpoint: {a.url}')
    print(f'server  : {c.server.get("name")} / {c.server.get("version")}\n')

    rows = []
    bad = 0
    for label, tool, args, wants, mode in CASES:
        if a.skip_live and tool == 'aks_manifest':
            continue
        r = c.call(tool, args)
        hay = (r['error'] + ' ' + r['text'])
        hit = all(w in hay for w in wants) if mode == 'all' else any(w in hay for w in wants)
        # 잘린 흔적이 있으면 part 안내가 함께 있어야 한다
        overflow = '한도로 잘림' in r['text'] or '24KB' in r['text']
        ok = hit and (not overflow or 'part' in r['text']) and r['bytes'] <= LIMIT
        rows.append({'label': label, 'tool': tool, 'args': args, 'ok': ok, 'http': r['http'],
                     'status': r['status'], 'ms': r['ms'], 'bytes': r['bytes'], 'sample': show(r)})
        if not ok:
            bad += 1
        print(f'{"PASS" if ok else "FAIL"}  {label:34s} {r["ms"]:>5}ms {r["bytes"]:>6}B  {show(r, 120)}')

    # 프롬프트·리소스 — prompts/list·get, resources/list·read 도 같은 방식으로 엣지를 본다
    for label, method, params, wants, mode in METHOD_CASES:
        st, msg, dt = c.rpc(method, params)
        if 'error' in msg:
            hay = f'{msg["error"].get("code")} {msg["error"].get("message")}'
            status = 'rpc-error'
        elif method == 'prompts/get':
            res = msg.get('result') or {}
            hay = '\n'.join(m.get('content', {}).get('text', '') for m in res.get('messages', []))
            status = 'ok'
        elif method == 'resources/read':
            res = msg.get('result') or {}
            hay = '\n'.join(cn.get('text', '') for cn in res.get('contents', []))
            status = 'ok'
        else:
            res = msg.get('result') or {}
            hay = json.dumps(res, ensure_ascii=False)
            status = 'ok'
        hit = all(w in hay for w in wants) if mode == 'all' else any(w in hay for w in wants)
        ok = hit and st == 200
        rows.append({'label': label, 'tool': method, 'args': params, 'ok': ok, 'http': st,
                     'status': status, 'ms': round(dt * 1000), 'bytes': len(hay.encode()),
                     'sample': ' '.join(hay.split())[:170]})
        if not ok:
            bad += 1
        print(f'{"PASS" if ok else "FAIL"}  {label:34s} {round(dt * 1000):>5}ms {len(hay.encode()):>6}B  '
              f'{" ".join(hay.split())[:120]}')

    print(f'\n— 응답 시간 (도구별 {a.repeat}회 · ms)')
    lat = latency_runs(c, None, a.repeat, a.skip_live)
    print(f'{"도구":18s} {"n":>3} {"min":>6} {"median":>7} {"p95":>6} {"max":>6}')
    for name, s in lat.items():
        if not s.get('n'):
            print(f'{name:18s} {0:>3}  — 오류로 측정 못 함')
            continue
        print(f'{name:18s} {s["n"]:>3} {s["min"]:>6} {s["median"]:>7} {s["p95"]:>6} {s["max"]:>6}')

    if a.json_out:
        with open(a.json_out, 'w', encoding='utf-8') as fh:
            json.dump({'endpoint': a.url, 'cases': rows, 'latency': lat}, fh, ensure_ascii=False, indent=1)
        print('\njson:', a.json_out)
    n_ok = sum(1 for r in rows if r['ok'])
    print(f'\nRESULT: {"PASS" if not bad else "FAIL"} — 엣지케이스 {n_ok}/{len(rows)}건 · 모호한 안내 {bad}건')
    sys.exit(0 if not bad else 1)


if __name__ == '__main__':
    main()
