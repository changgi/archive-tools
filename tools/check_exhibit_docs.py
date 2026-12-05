#!/usr/bin/env python3
"""도슨트 전시관 계약 검사 — 분포 막대 726건 · 코스/활동지 .doc · 콘솔 오류 · 가로 넘침.

  python3 tools/check_exhibit_docs.py                         # 기본: 운영 URL, 1920×1080
  python3 tools/check_exhibit_docs.py --url http://127.0.0.1:8765/presentation/exhibit.html
  python3 tools/check_exhibit_docs.py --width 390 --height 844 --shot-dir browser/exhibit-390

검사 항목
  1) 분포 데이터: 문서 726 · 시대 6칸 합 726 · 유형 9계열 합 726 · 소장처 131
  2) 막대 3개(시대·유형·소장처)와 범례·핵심 수치가 실제로 그려졌는지
  3) 필터(?holder=)에서 막대가 다시 세어지고 「전체 726건으로」가 뜨는지
  4) 테마 코스 → 📦 코스 패키지(.doc) 다운로드: UTF-8 BOM · XML 파싱 · 5개 장 · A4
  5) 📚 활동지(.doc) 다운로드도 그대로 되는지(회귀)
  6) 콘솔 오류 0 · 페이지 오류 0 · 가로 넘침 0

종료 코드: 모두 통과하면 0, 하나라도 어긋나면 1.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.parse
import xml.etree.ElementTree as ET
from pathlib import Path

DEFAULT_URL = "https://archive-tools-web.archives.ai.kr/presentation/exhibit.html"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=DEFAULT_URL)
    ap.add_argument("--width", type=int, default=1920)
    ap.add_argument("--height", type=int, default=1080)
    ap.add_argument("--shot-dir", default="browser/exhibit-docs")
    ap.add_argument("--download-dir", default="downloads/exhibit-docs")
    ap.add_argument("--keep", action="store_true", help="내려받은 .doc을 남긴다")
    args = ap.parse_args()

    from playwright.sync_api import sync_playwright

    shot_dir = Path(args.shot_dir)
    dl_dir = Path(args.download_dir)
    shot_dir.mkdir(parents=True, exist_ok=True)
    dl_dir.mkdir(parents=True, exist_ok=True)
    fails: list[str] = []
    oks: list[str] = []

    def ok(m: str) -> bool:
        oks.append(m)
        print("  ✓ " + m)
        return True

    def bad(m: str) -> bool:
        fails.append(m)
        print("  ✗ " + m, file=sys.stderr)
        return True

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": args.width, "height": args.height},
                                  accept_downloads=True)
        page = ctx.new_page()
        console: list[str] = []
        pageerrors: list[str] = []
        page.on("console", lambda m: console.append(f"{m.type}: {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: pageerrors.append(str(e)))

        print(f"▶ {args.url} @ {args.width}×{args.height}")
        page.goto(args.url, wait_until="load", timeout=60000)
        page.wait_for_function("() => window.AT_DOCENT && window.AT_DOCENT.docs()", timeout=30000)
        page.wait_for_selector("#distCard .dbar", timeout=30000)
        page.wait_for_function("() => document.querySelectorAll('#distCard .dbar').length === 3", timeout=30000)

        # 1) 분포 데이터
        dist = page.evaluate("() => window.AT_DOCENT.dist()")
        if not dist:
            bad("분포 JSON을 불러오지 못했습니다")
        else:
            m = dist["meta"]
            m["documents"] == 726 and ok(f"문서 {m['documents']}건") or bad(f"문서 {m['documents']} ≠ 726")
            m["episodes"] == 200 and ok(f"편 {m['episodes']}") or bad(f"편 {m['episodes']} ≠ 200")
            m["holders"] == 131 and ok(f"소장처 {m['holders']}곳") or bad(f"소장처 {m['holders']} ≠ 131")
            m["types"] == 179 and ok(f"문서유형 {m['types']}종") or bad(f"유형 {m['types']} ≠ 179")
            len(dist["docs"]) == 726 and ok("문서별 매핑 726") or bad(f"문서 매핑 {len(dist['docs'])} ≠ 726")
            sum(e["count"] for e in dist["eras"]) == 726 and ok("시대 6칸 합 726") or bad("시대 합계 오류")
            sum(g["count"] for g in dist["groups"]) == 726 and ok("유형 9계열 합 726") or bad("계열 합계 오류")
            sum(h["c"] for h in dist["holders"]) == 726 and ok("소장처 합 726") or bad("소장처 합계 오류")
            m["span"] == [1403, 2000] and ok("연대 1403–2000") or bad(f"연대 {m['span']}")

        # 2) 막대·수치
        segs = page.evaluate("() => [...document.querySelectorAll('#distCard .dbar')].map(b => b.children.length)")
        segs == [6, 9, 7] and ok(f"막대 조각 {segs} (시대6·유형9·소장처7)") or bad(f"막대 조각 {segs} ≠ [6,9,7]")
        flexsums = page.evaluate("() => [...document.querySelectorAll('#distCard .dbar')].map(b => [...b.children].reduce((s, e) => s + parseFloat(e.style.flex), 0))")
        flexsums == [726, 726, 726] and ok("막대 누적 726·726·726") or bad(f"막대 누적 {flexsums} ≠ [726,726,726]")
        first_type = page.evaluate("() => (document.querySelectorAll('#distCard .dlegend')[1]?.querySelector('span')||{}).textContent || ''")
        ("277" in first_type and "38%" in first_type) and ok("유형 1위 임명·왕명 277건 38%") or bad(f"유형 1위 표시 이상 — {first_type!r}")
        nsum = page.evaluate("() => (document.querySelector('#distCard .dsum')||{}).textContent || ''")
        ("726" in page.inner_text("#distCard")) and ok("핵심 수치 726 표시") or bad("카드에 726이 없습니다")
        bool(re.search(r"가장 많은 시대는 .+건\(", nsum)) and ok("요약 문장 표시") or bad("요약 문장이 없습니다")
        legends = page.evaluate("() => document.querySelectorAll('#distCard .dlegend span').length")
        legends == 22 and ok("범례 22항목(6+9+7)") or bad(f"범례 {legends} ≠ 22")

        # 전체 페이지 가로 넘침
        ov = page.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth")
        ov <= 0 and ok("가로 넘침 0") or bad(f"가로 넘침 {ov}px")
        page.screenshot(path=str(shot_dir / f"exhibit-{args.width}-top.png"))
        page.screenshot(path=str(shot_dir / f"exhibit-{args.width}-full.png"), full_page=True)

        # 3) 필터에서 다시 세기
        holder = dist["holders"][0]["n"] if dist else ""
        q = urllib.parse.urlencode({"holder": holder})
        page.goto(f"{args.url}?{q}", wait_until="load", timeout=60000)
        page.wait_for_selector("#distCard .dbar", timeout=30000)
        page.wait_for_function("() => document.querySelectorAll('#distCard .dbar').length === 3", timeout=30000)
        now = page.inner_text("#distCard .dnow")
        res = page.evaluate("() => [...document.querySelectorAll('#distCard .dbar')].map(b => b.children.length)")
        (("지금 화면" in now) and (f"{dist['holders'][0]['c']}건" in now)) and ok(f"필터 분포: {now.splitlines()[0][:48]}") or bad(f"필터 분포 표시 오류 — {now!r}")
        page.is_visible("#dReset") and ok("「전체 726건으로」 버튼 표시") or bad("초기화 버튼이 없습니다")
        fsum = page.evaluate("() => [...document.querySelectorAll('#distCard .dbar')].map(b => [...b.children].reduce((s, e) => s + parseFloat(e.style.flex), 0))")
        hcount = dist["holders"][0]["c"] if dist else 0
        fsum == [hcount, hcount, hcount] and ok(f"필터 막대 누적 {hcount}건") or bad(f"필터 막대 누적 {fsum} ≠ {hcount}")
        page.click("#dReset")
        page.wait_for_function("() => !document.querySelector('#dReset')", timeout=10000)
        page.inner_text("#counts") and ok(f"초기화 뒤 {page.inner_text('#counts')}") or bad("초기화 실패")

        # 4) 코스 패키지 .doc
        page.click("#courses button")
        page.wait_for_selector("#course.on #courseDoc", timeout=10000)
        course_title = page.inner_text("#course h2")
        with page.expect_download(timeout=30000) as dl:
            page.click("#courseDoc")
        course_dl = dl.value
        cpath = dl_dir / course_dl.suggested_filename
        course_dl.save_as(cpath)
        raw = cpath.read_bytes()
        raw.startswith(b"\xef\xbb\xbf") and ok("코스 .doc UTF-8 BOM") or bad("코스 .doc에 BOM이 없습니다")
        text = raw.decode("utf-8-sig")
        try:
            ET.fromstring(text)
            ok("코스 .doc XML 파싱 성공")
        except ET.ParseError as e:
            bad(f"코스 .doc XML 오류: {e}")
        for need in ["1. 코스 개요", "2. 수록 고문서 목록", "3. 정거장별 1분 도슨트", "4. 학생용 퀴즈", "5. 교사용", "w:pgSz"]:
            (need in text) and ok(f"코스 .doc 포함: {need}") or bad(f"코스 .doc 누락: {need}")
        ("726" in text) and ok("코스 .doc 범위 726건 표기") or bad("코스 .doc에 726건 표기가 없습니다")
        re.search(r"고문서한장_코스수업패키지_코스\d{2}_.+_\d{8}\.doc$", course_dl.suggested_filename) \
            and ok(f"파일명 {course_dl.suggested_filename}") or bad(f"파일명 형식: {course_dl.suggested_filename}")
        len(raw) > 20000 and ok(f"코스 .doc {len(raw):,} bytes") or bad(f"코스 .doc {len(raw):,} bytes (너무 작음)")

        # 5) 활동지 .doc 회귀
        page.click("#btnWs")
        page.wait_for_selector("#wsCard.on #wsStudent", timeout=15000)
        with page.expect_download(timeout=30000) as dl2:
            page.click("#wsStudent")
        ws_dl = dl2.value
        wpath = dl_dir / ws_dl.suggested_filename
        ws_dl.save_as(wpath)
        wraw = wpath.read_bytes()
        wraw.startswith(b"\xef\xbb\xbf") and ok("활동지 .doc UTF-8 BOM") or bad("활동지 .doc에 BOM이 없습니다")
        try:
            ET.fromstring(wraw.decode("utf-8-sig"))
            ok("활동지 .doc XML 파싱 성공")
        except ET.ParseError as e:
            bad(f"활동지 .doc XML 오류: {e}")

        # 6) 콘솔·페이지 오류
        (len(console) == 0) and ok("콘솔 오류 0") or bad(f"콘솔 오류 {len(console)}: " + " | ".join(console[:4]))
        (len(pageerrors) == 0) and ok("페이지 오류 0") or bad(f"페이지 오류 {len(pageerrors)}: " + " | ".join(pageerrors[:4]))

        with open(shot_dir / f"summary-{args.width}.json", "w", encoding="utf-8") as f:
            json.dump({"url": args.url, "width": args.width, "height": args.height,
                       "ok": oks, "fails": fails, "console": console, "pageerrors": pageerrors,
                       "overflows": ov, "course": course_title,
                       "course_doc": course_dl.suggested_filename,
                       "worksheet_doc": ws_dl.suggested_filename}, f, ensure_ascii=False, indent=1)
        browser.close()

    if not args.keep:
        for p_ in dl_dir.glob("*.doc"):
            p_.unlink(missing_ok=True)
    print(f"\n{'통과' if not fails else '실패'} — {len(oks)}개 확인, {len(fails)}개 결함 · 스크린샷 {shot_dir}")
    return 0 if not fails else 1


if __name__ == "__main__":
    raise SystemExit(main())
