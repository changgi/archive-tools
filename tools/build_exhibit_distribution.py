#!/usr/bin/env python3
"""전시관 「726건 코퍼스 시대·유형·소장처 분포」 데이터를 만든다.

  python3 tools/build_exhibit_distribution.py            # 쓰기
  python3 tools/build_exhibit_distribution.py --check    # 기존 파일과 같은지만 확인

입력  mcp/data/curation.json  (편 203·문서 748 — 그중 「고문서 한 장」 연재 726건)
출력  presentation/data/opus55_distribution.json

문서마다 [시대, 유형, 소장처, 연도] 네 정수를 담아 두어, 전시관이 지금 화면의
필터 결과(편·태그·소장처·검색어)만으로 분포를 다시 셀 수 있게 한다.
시대는 세기 경계(1600·1700·1800·1900)로 나누고, 유형 179종은 9계열로 묶는다.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter, OrderedDict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "mcp" / "data" / "curation.json"
OUT = ROOT / "presentation" / "data" / "opus55_distribution.json"
TOTAL = 726

# ── 시대 ────────────────────────────────────────────────────────────────
# 1600년 이전은 1403~1599년(63건)이라 한 칸으로 묶는다.
ERAS = [
    ("1600년 이전", "1403–1599년에 쓰인 문서"),
    ("17세기", "1600–1699년에 쓰인 문서"),
    ("18세기", "1700–1799년에 쓰인 문서"),
    ("19세기", "1800–1899년에 쓰인 문서"),
    ("1900년 이후", "1900–2000년에 쓰인 문서"),
    ("연대 미상", "연도가 남아 있지 않은 문서"),
]


def era_index(year) -> int:
    if not year:
        return 5
    y = int(year)
    if y < 1600:
        return 0
    if y < 1700:
        return 1
    if y < 1800:
        return 2
    if y < 1900:
        return 3
    return 4


# ── 문서유형 179종 → 9계열 ──────────────────────────────────────────────
# 이름 하나하나를 계열에 넣는다(접두어 규칙이 아니라 명시 목록). 목록에 없는
# 유형은 조용히 사라지지 않고 「기타」로 남으며, --check가 그 수를 보고한다.
GROUPS = [
    ("임명·왕명", "고신·관고·차첩·유지·교지 — 벼슬과 왕의 명령", [
        "고신", "관고", "차첩", "교지", "추증교지", "증직교지", "증시교지",
        "사패교지", "노비사패교지", "공명첩", "급마첩", "배지", "녹패", "지패",
        "칙명", "칙유", "유지", "유서", "포금유서", "유서등초", "윤음", "교서",
        "공신교서", "호성공신교서", "적개공신교서", "왕세자관례교서", "시호교지",
        "시호서경완의", "사여모", "조사첩", "산직차출문서", "해유관", "포폄제목",
        "효유서", "사성록", "비답", "시호망단자", "천망문기", "암행어사 봉서",
    ]),
    ("과거·시험", "홍패·백패·시권 — 과거 합격증과 답안", [
        "홍패", "백패", "시권", "회방",
    ]),
    ("청원·소송", "소지·소장·발괄·완문·입안 — 관아에 올린 청원과 다툼", [
        "소지", "소장", "발괄", "완문", "입안", "계후입안", "중수임안", "전령",
        "등장", "상서", "표문", "청원서", "고소장", "죄인상송장", "고목",
        "변무록", "남명선생청무소본초", "남명종향소문", "남명선생종향소축",
        "신당구기가거문", "인증서", "명령서", "보고서",
    ]),
    ("호적·신분", "준호구·호구단자·족보 — 사람과 집안의 명부", [
        "준호구", "호구단자", "족보단자", "호적표", "호적",
        "호적소정식조례성책", "양아록", "병산서원노비안", "사조단자",
    ]),
    ("토지·재산", "분재기·별급·명문 — 논밭과 재산의 이동", [
        "분재기", "별급문기", "명문", "화회문기", "가사매매명문", "허여명문",
        "토지소유권보존증명신청", "산판소유권신청서", "지적보고",
        "국유산양여원", "저당권일부포기증서", "매도계약서", "차용증",
        "남계서원전답양안", "남계서원전답양안등서", "헌답기",
        "문간공위토추급결안", "문간공위토사실영초건", "전장기", "전여기",
        "제주지방금융조합정관", "학교 기금 장부", "환곡분급성책", "민유산림약도", "산도",
    ]),
    ("혼인·의례", "혼서·택일기·납폐·홀기 — 혼례와 제사의 절차", [
        "혼서", "납폐서", "납폐", "장사택일기", "혼례택일기", "성조택일기",
        "입댁택일기", "홀기", "혼례홀기", "치제문", "제수단자", "단자",
        "사주단자", "연길",
    ]),
    ("편지·기록", "편지·간찰·망기·일기 — 사람 사이에 오간 글", [
        "편지", "간찰", "언간", "망기", "기일록", "복장기", "수기",
        "어찰유서첩", "피봉", "우편엽서", "엽서", "서목", "품목",
        "임난창의록", "농암양세시첩", "후삼국연의", "여헌선생수찰",
    ]),
    ("서원·향촌", "절목·완의·통문·상량문 — 서원·마을의 규칙과 건축", [
        "절목", "감시절목", "항리각등진상구폐절목", "삼동방폐절목",
        "월소엄금절목", "상하가양리수의성절목", "잠녀무곽잡곽혁파절목",
        "영목제복포무혁파절목", "황우혁파설치본전절목", "원규", "원생록",
        "향약문", "완의", "통문", "계", "계안", "계초", "동계절목책",
        "사계고왕록", "경로회안", "봉안록", "병산서원기사", "임청각중수기사",
        "중건록", "중수의연록", "서원건치도", "남계서원문루상량문",
        "상대계첩도", "남계서원완문", "옥천사청련암만일계책", "양현재절목",
        "중수기", "중건기", "신건문", "공덕문", "상량문", "상량시집사록",
        "주식방문",
    ]),
    ("기타", "위 계열에 들지 않는 희귀·복합 유형", []),
]

TYPE_TO_GROUP = {}
for gi, (_label, _desc, names) in enumerate(GROUPS):
    for n in names:
        if n in TYPE_TO_GROUP:
            raise SystemExit(f"유형 「{n}」이 두 계열에 들어 있습니다")
        TYPE_TO_GROUP[n] = gi


def build() -> dict:
    data = json.loads(SRC.read_text(encoding="utf-8"))
    episodes = OrderedDict((e["ep"], e) for e in data["episodes"])
    docs = []
    for d in data["docs"]:
        ep = d.get("ep") or ""
        if not ep.startswith("EP."):
            continue  # 연재 이전 22건은 전시관 726건에 들지 않는다
        docs.append(d)
    docs.sort(key=lambda d: (int(d["ep"][3:]), int(d.get("o") or 0)))

    holders = [h for h, _ in Counter(episodes[d["ep"]]["holder"] for d in docs).most_common()]
    holder_ix = {h: i for i, h in enumerate(holders)}

    type_count = Counter(d.get("type") or "미상" for d in docs)
    types = []
    for name, cnt in sorted(type_count.items(), key=lambda kv: (-kv[1], kv[0])):
        gi = TYPE_TO_GROUP.get(name, len(GROUPS) - 1)
        types.append({"n": name, "g": gi, "c": cnt})
    type_ix = {t["n"]: i for i, t in enumerate(types)}

    docmap = OrderedDict()
    for d in docs:
        key = f"{d['ep']}#{d.get('o')}"
        docmap[key] = [
            era_index(d.get("year")), type_ix[d.get("type") or "미상"],
            holder_ix[episodes[d["ep"]]["holder"]], int(d.get("year") or 0),
        ]

    era_count = Counter(v[0] for v in docmap.values())
    group_count = Counter(t["g"] for t in types for _ in range(t["c"]))
    years = [d["year"] for d in docs if d.get("year")]

    out = {
        "meta": {
            "title": "고문서 한 장 726건 — 시대·유형·소장처 분포",
            "source": "mcp/data/curation.json · 「고문서 한 장」 연재 726건",
            "generated_at": "2026-12-05",
            "documents": len(docmap),
            "episodes": len({d["ep"] for d in docs}),
            "holders": len(holders),
            "types": len(types),
            "span": [min(years), max(years)],
            "no_year": sum(1 for d in docs if not d.get("year")),
            "note": "시대는 세기 경계(1600·1700·1800·1900)·연대 미상 6칸, 유형 179종은 9계열. 문서별 [시대, 유형, 소장처, 연도]로 지금 화면의 필터 결과를 다시 셉니다.",
        },
        "eras": [
            {"label": label, "desc": desc, "count": era_count.get(i, 0)}
            for i, (label, desc) in enumerate(ERAS)
        ],
        "groups": [
            {"label": label, "desc": desc, "count": group_count.get(i, 0)}
            for i, (label, desc, _names) in enumerate(GROUPS)
        ],
        "types": types,
        "holders": [{"n": h, "c": Counter(episodes[d["ep"]]["holder"] for d in docs)[h]} for h in holders],
        "docs": docmap,
    }
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="기존 JSON과 같은지 확인만 한다")
    args = ap.parse_args()

    out = build()
    m = out["meta"]
    problems = []
    if m["documents"] != TOTAL:
        problems.append(f"문서 {m['documents']} ≠ {TOTAL}")
    if len(out["docs"]) != TOTAL:
        problems.append(f"문서 매핑 {len(out['docs'])} ≠ {TOTAL}")
    if sum(e["count"] for e in out["eras"]) != TOTAL:
        problems.append("시대 합계가 726이 아닙니다")
    if sum(g["count"] for g in out["groups"]) != TOTAL:
        problems.append("계열 합계가 726이 아닙니다")
    if sum(t["c"] for t in out["types"]) != TOTAL:
        problems.append("유형 합계가 726이 아닙니다")
    if m["holders"] != len(out["holders"]):
        problems.append("소장처 수가 맞지 않습니다")
    if any(len(v) != 4 for v in out["docs"].values()):
        problems.append("문서별 값이 [시대, 유형, 소장처, 연도]가 아닙니다")
    if m["episodes"] != 200:
        problems.append(f"편 {m['episodes']} ≠ 200")
    if m["span"] != [1403, 2000]:
        problems.append(f"연대 {m['span']} ≠ [1403, 2000]")

    print(f"문서 {m['documents']} · 편 {m['episodes']} · 소장처 {m['holders']} · 유형 {m['types']} → 계열 {len(out['groups'])}")
    print("시대  " + " · ".join(f"{e['label']} {e['count']}" for e in out["eras"]))
    print("계열  " + " · ".join(f"{g['label']} {g['count']}" for g in out["groups"]))
    other = [t["n"] for t in out["types"] if t["g"] == len(out["groups"]) - 1]
    print(f"기타 유형 {len(other)}종 {sum(t['c'] for t in out['types'] if t['g'] == len(out['groups']) - 1)}건: " + ", ".join(other))
    print(f"최다 소장처 " + ", ".join(f"{h['n']} {h['c']}" for h in out["holders"][:5]))

    if problems:
        for p in problems:
            print("✗ " + p, file=sys.stderr)
        return 1
    if args.check:
        if not OUT.exists():
            print(f"✗ {OUT} 가 없습니다", file=sys.stderr)
            return 1
        old = json.loads(OUT.read_text(encoding="utf-8"))
        if old != json.loads(json.dumps(out, ensure_ascii=False)):
            print("✗ 기존 분포 JSON과 다릅니다 — 다시 만들고 커밋하세요", file=sys.stderr)
            return 1
        print(f"✓ 기존 {OUT.relative_to(ROOT)} 와 같습니다")
        return 0

    text = json.dumps(out, ensure_ascii=False, indent=1) + "\n"
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8")
    print(f"✓ {OUT.relative_to(ROOT)} · {len(text.encode('utf-8')):,} bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
