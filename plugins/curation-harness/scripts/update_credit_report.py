#!/usr/bin/env python3
"""credit_report.json 갱신 — 7차(50만 원 투입 실증) 반영. 23:15 모니터링 실측 기준."""
import json

P = "/workspace/bma500k/at/presentation/data/credit_report.json"
d = json.load(open(P, encoding="utf-8"))
R = json.load(open("/workspace/bma500k/at/presentation/data/lacuna_rounds_500k.json", encoding="utf-8"))
DR = json.load(open("/workspace/bma500k/at/presentation/data/doc_review_500k.json", encoding="utf-8"))
T, V = R["totals"], R["totals"]["verdicts"]

SPENT, RESERVE, CALLS = 756885, 443115, 3762
d["title"] = "「2026 비 마이 에이전트」 지원 크레딧 활용 성과 리포트"
d["subtitle"] = f"1,200,000원 풀 가운데 {SPENT:,}원으로 {CALLS:,}회를 호출했고, {RESERVE:,}원이 남았습니다"
d["updated_at"] = "2026-12-10T23:15:00+09:00"
d["updated_label"] = "2026-12-10 23:15 KST"
d["update_note"] = (
    "9차 — 2026-12-10 22:36~23:20 '고난도 빈칸 3라운드 교차검증·문서 3중 대조' 투입 반영. "
    f"□ 있는 사료 {T['documents']}건 전수에 R1 후보→R2 역사·문맥 반론→R3 최종 합의를 돌려 {T['agent_calls']}회, "
    f"문서 {DR['totals']['documents']}건 3중 대조 {DR['totals']['documents']}회를 실호출로 완주했습니다(도구 호출 {T['tool_calls_in_agent']:,}회). "
    "수치는 23:15 모니터링 실측(집행 756,885원 · 실행 3,762회 · 실패 0 · 잔여 443,115원)입니다. "
    "같은 시각 직후 플랫폼의 '운영자 제공 모델' 월 토큰 한도에 도달해 두 엔드포인트가 500을 돌려주어 작업이 중단됐고, "
    "남은 문서 대조·편 검증은 하네스에 대기 상태로 남아 있습니다."
)
d["totals"].update({
    "spent_min": SPENT, "spent_max": SPENT, "reserve_min": RESERVE, "reserve_max": RESERVE,
    "spent_pct_min": round(SPENT / 1200000 * 100, 1), "spent_pct_max": round(SPENT / 1200000 * 100, 1),
    "reserve_pct_min": round(RESERVE / 1200000 * 100, 1), "reserve_pct_max": round(RESERVE / 1200000 * 100, 1),
    "calls_total": CALLS, "calls_attempted_min": CALLS, "calls_attempted_max": CALLS,
})
d["observed_balance"] = {
    "krw": RESERVE, "at": "2026-12-10 23:15 KST",
    "note": ("빌더 모니터링 대시보드에서 2026-12-10 23:15에 직접 확인한 실측 잔액입니다. "
             "총 자원 사용료 756,885원 · 실행 3,762회 · 실패 0건 · 모델 호출 114,804,266토큰(컴퓨팅 151.6시간)이 같은 화면에 표시됩니다. "
             "5분 뒤 같은 대시보드에서 정상 실행이 시작되지 않고 500('이번 달 workspace 운영자 제공 모델 토큰 한도에 도달')이 돌아왔습니다."),
}
# 보존 라운드(R6)는 잔액을 따라간다
for r in d["rounds"]:
    if r["id"] == "R6":
        r.update({
            "krw_min": RESERVE, "krw_max": RESERVE,
            "summary": f"2026-12-10 23:15 모니터링 실측 잔액입니다. 12-10 추가 지원으로 한도가 1,200,000원 풀이 된 뒤 두 차례 투입(제출 점검·7차 검증)을 거친 뒤의 몫입니다.",
            "detail": (f"1,200,000원 풀에서 실측 집행 {SPENT:,}원을 뺀 값입니다. 다만 23:20 플랫폼의 '운영자 제공 모델' 월 토큰 한도에 도달해, "
                       "크레딧이 남아 있어도 한도가 조정되기 전에는 호출이 500으로 거절됩니다."),
        })
d["rounds"].append({
    "id": "R9", "no": "⑦", "bucket": "spent", "name": "7차 — 고난도 빈칸 3라운드 교차검증·문서 3중 대조",
    "period": "2026-12-10 22:36~23:20", "calls": 727, "calls_label": "573+154회",
    "krw_min": 155441, "krw_max": 155441, "basis": "실측(구간 차액)", "status": "완료 · 이후 토큰 한도로 중단",
    "summary": (f"□ 있는 사료 {T['documents']}건 전수에 R1 후보→R2 역사·문맥 반론→R3 최종 합의를 돌려 {T['agent_calls']}회, "
                f"문서 {DR['totals']['documents']}건의 원문↔판독↔번역 3중 대조 {DR['totals']['documents']}회를 실제 호출로 완주했습니다. "
                f"도구 호출 {T['tool_calls_in_agent']:,}회 · 자리 판정 {T['judged_slots']}개(채택 {V['채택']}·유보 {V['유보']}·미해결 {V['미해결']}) · 게이트 {T['gate_pass']}/{T['gate_total']} · 도구 커버리지 13/13."),
    "detail": ("22:30 실측 601,444원 → 23:15 실측 756,885원의 차액 155,441원(호출당 평균 약 214원). "
               "23:20 워크스페이스 '운영자 제공 모델' 월 토큰 한도에 도달해 나머지 문서 대조와 편(203개) 검증은 시작하지 못했고, "
               "하네스는 중단 지점에서 이어 쓰도록 남겨 두었습니다."),
    "evidence_label": "검증 데이터 · 모니터링 실측", "evidence": "data/lacuna_rounds_500k.json",
})
d["metrics"].insert(0, {
    "value": str(T["documents"]), "unit": "건", "label": "빈칸 3라운드 교차검증",
    "sub": f"{T['agent_calls']}회 · 자리 판정 {T['judged_slots']} · 채택 {V['채택']}·유보 {V['유보']}·미해결 {V['미해결']} (⑦)",
})
d["metrics"].insert(1, {
    "value": str(DR["totals"]["documents"]), "unit": "건", "label": "문서 3중 대조",
    "sub": f"원문↔판독↔번역 · 어긋남 없음 {DR['totals']['clean']} · 지적 {DR['totals']['with_findings']} (⑦)",
})
d["timeline"] += [
    {"at": "12-10 22:36", "title": "7차 — 3라운드 교차검증 착수", "detail": "□ 사료 191건 전수 · R1 후보→R2 반론→R3 합의", "amount": "—"},
    {"at": "12-10 23:15", "title": "모니터링 실측", "detail": "집행 756,885원 · 실행 3,762회 · 실패 0 · 잔여 443,115원", "amount": "누적 756,885원"},
    {"at": "12-10 23:20", "title": "플랫폼 토큰 한도 도달", "detail": "‘운영자 제공 모델’ 월 한도 — v1.2·v1.0 모두 500", "amount": "—"},
]
d["history"].append({
    "at": "2026-12-10 23:15", "label": "7차 반영",
    "detail": f"3라운드 {T['agent_calls']}회 + 대조 {DR['totals']['documents']}회 · 집행 {SPENT:,}원 · 잔여 {RESERVE:,}원 · 실패 0",
})
json.dump(d, open(P, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("updated", d["subtitle"])
