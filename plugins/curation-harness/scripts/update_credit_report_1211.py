#!/usr/bin/env python3
"""credit_report.json 갱신 — 8차(2026-12-11 2차 투입·v1.3 배포) 반영.

실측 기준: 2026-12-11 15:57 KST 빌더 모니터링(30일 조회)
  총 자원 사용료 1,193,018원 · 잔여 6,982원 · 실행 5,786회 · 실패 0건
  모델 호출 176,765,967 토큰 · 컴퓨팅 218.8시간 · 이용 릴리즈 1.3
"""
import json

P = "/workspace/bma500k/at/presentation/data/credit_report.json"
PH = "/workspace/bma500k/at/presentation/data/phases_1211.json"
d = json.load(open(P, encoding="utf-8"))
ph = json.load(open(PH, encoding="utf-8"))["phases"]
FT = json.load(open("/workspace/bma500k/at/presentation/data/phases_1211.json", encoding="utf-8"))["finalize_verdicts"]
RK = json.load(open(PH, encoding="utf-8"))["recheck"]
R = json.load(open("/workspace/bma500k/at/presentation/data/lacuna_rounds_500k.json", encoding="utf-8"))
DR = json.load(open("/workspace/bma500k/at/presentation/data/doc_review_500k.json", encoding="utf-8"))
T, V = R["totals"], R["totals"]["verdicts"]

SPENT, RESERVE, CALLS = 1193018, 6982, 5786
TOKENS, HOURS = 176765967, 218.8
TODAY_SPENT, TODAY_CALLS = 412514, 2019
PER_CALL = round(TODAY_SPENT / TODAY_CALLS)

d["title"] = "「2026 비 마이 에이전트」 지원 크레딧 활용 성과 리포트"
d["subtitle"] = f"1,200,000원 풀 가운데 {SPENT:,}원으로 {CALLS:,}회를 호출했고, {RESERVE:,}원이 남았습니다"
d["updated_at"] = "2026-12-11T15:57:00+09:00"
d["updated_label"] = "2026-12-11 15:57 KST"
d["update_note"] = (
    "8차 — 2026-12-11 14:05~15:57 '전수 확장 투입' 반영. 어젯밤 도달했던 월 토큰 한도가 풀린 뒤 "
    f"① 문서 3중 대조를 154→{DR['totals']['documents']}건 전수로 완주(오늘 594건 추가) "
    f"② 전시 편 큐레이션 검증 {ph['episode_check']['documents']}편 전수(2단계 {ph['episode_check']['calls']}회) "
    f"③ 빈칸 고난도 4~5라운드 {ph['deep_r4r5']['documents']}건(재반론·최종 검증 {ph['deep_r4r5']['calls']}회) "
    f"④ 빈칸 최종 확정·전시·수업용 소개·질문·주의 {ph['finalize_r6']['documents']}건({ph['finalize_r6']['calls']}회) "
    f"⑤ 1차에서 지적이 나온 문서 {RK['documents']}건 독립 재검증({ph['doc_recheck']['calls']}회, 1차 지적 재현 {RK['first_flag_reproduced']}건·철회 {RK['first_flag_cleared']}건)을 실호출로 완주했습니다. "
    f"같은 날 Agent v1.3(플랫폼 내 MCP 1.3.1)을 릴리즈·배포하고 시나리오 3종과 심사 예상 20문항을 실호출해 20/20 HTTP 200을 확인했습니다. "
    f"수치는 15:57 모니터링 실측(집행 {SPENT:,}원 · 실행 {CALLS:,}회 · 실패 0 · 잔여 {RESERVE:,}원)입니다. "
    "잔여가 심사 예비분(15,000~20,000원)보다 낮아진 것은 마지막 재검증 단계에서 실제 호출 단가가 추정(145원)보다 높았기(264원) 때문이며, 그대로 남겨 두고 추가 호출을 멈췄습니다."
)
d["totals"].update({
    "spent_min": SPENT, "spent_max": SPENT, "reserve_min": RESERVE, "reserve_max": RESERVE,
    "spent_pct_min": round(SPENT / 1200000 * 100, 1), "spent_pct_max": round(SPENT / 1200000 * 100, 1),
    "reserve_pct_min": round(RESERVE / 1200000 * 100, 1), "reserve_pct_max": round(RESERVE / 1200000 * 100, 1),
    "calls_total": CALLS, "calls_attempted_min": CALLS, "calls_attempted_max": CALLS,
})
d["observed_balance"] = {
    "krw": RESERVE, "at": "2026-12-11 15:57 KST",
    "note": (f"빌더 모니터링(30일 조회)에서 직접 확인한 실측 잔액입니다. 총 자원 사용료 {SPENT:,}원 · 실행 {CALLS:,}회 · 실패 0건 · "
             f"모델 호출 {TOKENS:,}토큰(컴퓨팅 {HOURS}시간)이 같은 화면에 표시됩니다. 고객별 이용 현황의 이용 릴리즈는 1.3입니다."),
}
d["program"]["builder"] = "Be My Agent Builder (Agent v1.3 · 릴리즈 16416e37 · MCP 1.3.1)"
d["efficiency"] = [
    {"label": "8차 콜 1건", "value": f"약 {PER_CALL}원", "note": f"{TODAY_SPENT:,}원 ÷ {TODAY_CALLS:,}콜 (실측 구간 차액)"},
    {"label": "심사 호출 여력", "value": f"약 {RESERVE // 207}회", "note": f"{RESERVE:,}원 ÷ 전 회차 평균 약 207원"},
    {"label": "집행률", "value": f"{SPENT / 1200000 * 100:.1f}%", "note": f"{SPENT:,}원 ÷ 1,200,000원 · {RESERVE:,}원({RESERVE / 1200000 * 100:.2f}%) 남음"},
] + d["efficiency"]

d["rounds"].append({
    "id": "R10", "no": "⑧", "bucket": "spent", "name": "8차 — 전수 확장·v1.3 배포·심사 모의",
    "period": "2026-12-11 14:05~15:57", "calls": TODAY_CALLS, "calls_label": f"{TODAY_CALLS:,}회",
    "krw_min": TODAY_SPENT, "krw_max": TODAY_SPENT, "basis": "실측(구간 차액)", "status": "완료",
    "summary": (f"문서 3중 대조 {DR['totals']['documents']}건 전수 · 편 검증 {ph['episode_check']['documents']}편 · "
                f"4~5라운드 {ph['deep_r4r5']['documents']}건 · 최종 확정 {ph['finalize_r6']['documents']}건 · 지적 문서 재검증 {RK['documents']}건. "
                f"같은 날 Agent v1.3(MCP 1.3.1) 검수 통과·배포, 시나리오 3종 + 심사 예상 20문항 실호출 20/20 HTTP 200."),
    "detail": (f"14:15 실측 419,496원 → 15:57 실측 6,982원의 차액 {TODAY_SPENT:,}원(호출당 평균 약 {PER_CALL}원). "
               "단계별 완주: 문서 대조 748/748 · 편 검증 203/203 · 4~5라운드 191/191 · 최종 확정 191/191 · 재검증 90/135. "
               f"재검증은 잔여가 예비분에 근접해 90건에서 멈췄습니다(1차 지적 재현 {RK['first_flag_reproduced']}건·철회 {RK['first_flag_cleared']}건)."),
    "evidence_label": "검증 데이터 · 모니터링 실측", "evidence": "data/doc_review_500k.json",
})
d["metrics"] = [
    {"value": str(DR["totals"]["documents"]), "unit": "건", "label": "문서 3중 대조 (전수)",
     "sub": f"원문↔판독↔번역 · 어긋남 없음 {DR['totals']['clean']} · 지적 {DR['totals']['with_findings']} (⑧)"},
    {"value": str(ph["episode_check"]["documents"]), "unit": "편", "label": "전시 편 큐레이션 검증 (전수)",
     "sub": f"구성·문서 + 유형·분포 2단계 {ph['episode_check']['calls']}회 (⑧)"},
    {"value": str(ph["deep_r4r5"]["documents"]), "unit": "건", "label": "빈칸 4~5라운드 재반론",
     "sub": f"R4 재반론 → R5 최종 검증 {ph['deep_r4r5']['calls']}회 (⑧)"},
    {"value": str(ph["finalize_r6"]["documents"]), "unit": "건", "label": "빈칸 최종 확정·수업 문장",
     "sub": f"자리별 판정 + 전시·수업용 소개·질문·주의 {ph['finalize_r6']['calls']}회 (⑧)"},
    {"value": str(RK["documents"]), "unit": "건", "label": "지적 문서 독립 재검증",
     "sub": f"1차 지적으로 재현 {RK['first_flag_reproduced']} · 철회 {RK['first_flag_cleared']} (⑧)"},
] + d["metrics"][2:]

d["timeline"] += [
    {"at": "12-11 14:05", "title": "토큰 한도 해제 확인", "detail": "v1.0·v1.2 /health 200 · 시나리오 3종 200", "amount": "—"},
    {"at": "12-11 14:16", "title": "Agent v1.3 편집·릴리즈", "detail": "MCP 1.2.0 → 플랫폼 내 1.3.1(13도구) 전환 · 릴리즈 1.3 생성", "amount": "—"},
    {"at": "12-11 14:54", "title": "v1.3 검수 통과·배포", "detail": "운영 중 · claude-opus-5-5 + hosted:archive-tools@1.3.1", "amount": "—"},
    {"at": "12-11 14:59", "title": "전수 확장 투입", "detail": "문서 대조 748 전수 · 편 검증 203 전수", "amount": "누적 923,364원"},
    {"at": "12-11 15:35", "title": "4~5라운드·최종 확정 완주", "detail": "191건 × 2단계 × 2회 = 764회", "amount": "누적 1,104,548원"},
    {"at": "12-11 15:52", "title": "심사 예상 20문항 실호출", "detail": "v1.3 엔드포인트 20/20 HTTP 200 · 평균 20.4초", "amount": "누적 1,167,085원"},
    {"at": "12-11 15:57", "title": "모니터링 실측", "detail": f"집행 {SPENT:,}원 · 실행 {CALLS:,}회 · 실패 0 · 잔여 {RESERVE:,}원 · 릴리즈 1.3", "amount": f"누적 {SPENT:,}원"},
]
d["history"].append({
    "at": "2026-12-11 15:57", "label": "8차 반영",
    "detail": (f"문서 대조 {DR['totals']['documents']} · 편 {ph['episode_check']['documents']} · 4~5라운드 {ph['deep_r4r5']['documents']} · "
               f"최종 확정 {ph['finalize_r6']['documents']} · 재검증 {RK['documents']} · v1.3 배포 · 집행 {SPENT:,}원 · 잔여 {RESERVE:,}원"),
})
json.dump(d, open(P, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("updated", d["subtitle"])
