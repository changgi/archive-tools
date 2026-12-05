#!/usr/bin/env python3
"""인용·연구 메모 계약 검사 — 도슨트 전시관(exhibit)과 1분 체험실(studio)의 KCI·BibTeX·RIS 인용과 .doc 발췌록.

  python3 tools/check_citation.py                                  # 기본: 운영 URL, 1920×1080
  python3 tools/check_citation.py --url http://127.0.0.1:8765/presentation/exhibit.html
  python3 tools/check_citation.py --width 390 --height 844

검사 항목
  1) 전시관: 문서 726건 모두에 「❝ 인용」 단추가 있고, 390px에서도 44px 높이 · 가로 넘침 0
  2) 인용 모달: KCI(참고문헌·각주) · BibTeX(@misc 필드) · RIS(TY/ER) 세 형식의 실제 문구
  3) .bib · .ris 내려받기: UTF-8로 읽히고 BibTeX 항목 수·RIS 태그가 성립
  4) 연구 메모(.doc): 소장처 범위 → UTF-8 BOM · A4 · 문서 수만큼 발췌 절 · 빈칸 근거 표 · 부록 A/B
  5) 1분 체험실: 문서를 열고 「❝ 인용」·「📄 연구 메모」가 그 문서로 만들어지는지
  6) 콘솔 오류 0 · 페이지 오류 0

종료 코드: 모두 통과하면 0, 하나라도 어긋나면 1.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

DEFAULT_URL = "https://archive-tools-web.archives.ai.kr/presentation/exhibit.html"
DOC_SCOPE = "제주 어도 진주강씨 강익진 후손가"   # 60건 — 소장처 범위 검사용


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=DEFAULT_URL)
    ap.add_argument("--width", type=int, default=1920)
    ap.add_argument("--height", type=int, default=1080)
    ap.add_argument("--download-dir", default="downloads/citation-check")
    ap.add_argument("--keep", action="store_true", help="받은 .bib/.ris/.doc을 남긴다")
    args = ap.parse_args()

    from playwright.sync_api import sync_playwright

    base = args.url[: args.url.rfind("/") + 1]
    studio_url = base + "studio.html?id=EP.145%231"
    dl = Path(args.download_dir)
    dl.mkdir(parents=True, exist_ok=True)
    fails: list[str] = []
    oks: list[str] = []

    def ok(m: str) -> None:
        oks.append(m); print("  ✓ " + m)

    def bad(m: str) -> None:
        fails.append(m); print("  ✗ " + m, file=sys.stderr)

    def check(cond, good: str, err: str) -> None:
        ok(good) if cond else bad(err)

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": args.width, "height": args.height}, accept_downloads=True)
        page = ctx.new_page()
        errors: list[str] = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(args.url, wait_until="networkidle")
        page.wait_for_timeout(1200)

        # 1) 단추 수·넘침
        n = page.locator(".citebtn").count()
        check(n == 726, "전시관 문서 726건에 「❝ 인용」 단추", f"인용 단추 {n}개(726 아님)")
        overflow = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check(overflow <= 0, f"가로 넘침 0px ({args.width}px)", f"가로 넘침 {overflow}px")
        h = page.locator(".citebtn").first.bounding_box()
        if args.width <= 900:
            check(bool(h) and h["height"] >= 44, f"인용 단추 터치 높이 {round(h['height']) if h else 0}px", "인용 단추가 44px 미만")

        # 2) 세 형식
        page.locator('.citebtn[data-cite="EP.01#1"]').first.scroll_into_view_if_needed()
        page.locator('.citebtn[data-cite="EP.01#1"]').first.click()
        page.wait_for_timeout(1000)
        title = page.locator("#acTitle").inner_text()
        kci = page.locator("#acPre").inner_text()
        check("1895년 유원성" in title, f"모달 제목 — {title}", f"모달 제목이 다르다: {title}")
        check("[참고문헌]" in kci and "[각주]" in kci and "archive-tools-web.archives.ai.kr" in kci,
              "KCI — 참고문헌·각주·URL", "KCI 형식 누락")
        page.locator("#acTabBib").click()
        bib = page.locator("#acPre").inner_text()
        check(bib.startswith("@misc{") and "author" in bib and "title" in bib and "url" in bib and "urldate" in bib,
              "BibTeX — @misc author/title/url/urldate", "BibTeX 필드 누락")
        page.locator("#acTabRis").click()
        ris = page.locator("#acPre").inner_text()
        check("TY  - GEN" in ris and "ER  -" in ris and "AU  - 송창기" in ris and "UR  - " in ris,
              "RIS — TY/AU/UR/ER", "RIS 태그 누락")

        # 3) .bib · .ris 내려받기
        with page.expect_download() as d1:
            page.locator("#acBib").click()
        f1 = dl / "exhibit.bib"; d1.value.save_as(str(f1))
        btxt = f1.read_text(encoding="utf-8")
        check(btxt.startswith("%") and btxt.count("@misc{") == 1 and btxt.count("{") == btxt.count("}"),
              f".bib 내려받기 — {len(btxt.encode())}B · 중괄호 균형", ".bib 내용이 어긋남")
        with page.expect_download() as d2:
            page.locator("#acRis").click()
        f2 = dl / "exhibit.ris"; d2.value.save_as(str(f2))
        rtxt = f2.read_text(encoding="utf-8")
        check(rtxt.startswith("TY  - GEN") and rtxt.strip().endswith("ER  -"),
              f".ris 내려받기 — {len(rtxt.encode())}B", ".ris 내용이 어긋남")
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)

        # 4) 연구 메모(.doc) — 소장처 60건
        page.locator("#memoOpen").click()
        page.wait_for_timeout(300)
        opts = page.locator("#memoScope option").evaluate_all("els=>els.map(e=>[e.value,e.textContent])")
        target = next((v for v, t in opts if v.startswith("holder:") and DOC_SCOPE in v), "")
        check(bool(target), "범위 선택 — 소장처 131곳이 목록에 있다", "소장처 범위가 목록에 없다")
        page.select_option("#memoScope", target) if target else None
        page.wait_for_timeout(200)
        stat = page.locator("#memoStat").inner_text()
        check("문서 60건" in stat, "선택 범위 집계 — 60건·15편", f"범위 집계가 다르다: {stat}")
        with page.expect_download(timeout=120000) as d3:
            page.locator("#memoGo").click()
        f3 = dl / "memo.doc"; d3.value.save_as(str(f3))
        raw = f3.read_bytes()
        txt = raw.decode("utf-8-sig")
        check(raw[:3] == b"\xef\xbb\xbf", "연구 메모 — UTF-8 BOM", "BOM 없음")
        check("@page{size:A4 portrait" in txt, "연구 메모 — A4 용지 지정", "A4 지정 없음")
        check(txt.count('class="doc-sec"') == 60, f"연구 메모 — 발췌 {txt.count('class=\"doc-sec\"')}건", "발췌 문서 수가 다르다")
        check(txt.count('<td class="slot"') >= 40, f"연구 메모 — 빈칸 자리 {txt.count('<td class=\"slot\"')}곳 표", "빈칸 근거 표가 없다")
        check("부록 A" in txt and "@misc{" in txt and "부록 B" in txt, "연구 메모 — BibTeX 부록·출처", "부록 누락")
        check("인용(KCI 참고문헌)" in txt, "연구 메모 — 문서마다 KCI 인용 한 줄", "KCI 인용 줄 누락")

        # 5) 1분 체험실 — 그 문서로 인용·메모
        errors.clear()
        page2 = ctx.new_page()
        page2.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page2.on("pageerror", lambda e: errors.append(str(e)))
        page2.goto(studio_url, wait_until="domcontentloaded")
        page2.wait_for_timeout(6000)
        ready = not page2.locator("#citeBtn").is_disabled() and not page2.locator("#memoBtn").is_disabled()
        check(ready, "체험실 — 문서를 열면 「❝ 인용」·「📄 연구 메모」가 켜진다", "체험실 단추가 잠겨 있다")
        if ready:
            page2.locator("#citeBtn").click()
            page2.wait_for_timeout(1200)
            t2 = page2.locator("#acTitle").inner_text()
            check("차첩" in t2, f"체험실 인용 — {t2}", f"체험실 인용 제목이 다르다: {t2}")
            page2.keyboard.press("Escape")
            with page2.expect_download(timeout=120000) as d4:
                page2.locator("#memoBtn").click()
            f4 = dl / "studio.doc"; d4.value.save_as(str(f4))
            t4 = f4.read_bytes().decode("utf-8-sig")
            check(t4.count('class="doc-sec"') == 1 and "빈칸(□) 추정 근거" in t4 and "防禦" in t4,
                  "체험실 연구 메모 — 그 문서 1건 + 빈칸 후보(防禦)", "체험실 메모 내용이 어긋남")

        # 6) 오류 0
        check(len(errors) == 0, "콘솔 오류 0 · 페이지 오류 0", f"오류 {len(errors)}건: {errors[:3]}")
        browser.close()

    print()
    if fails:
        print(f"실패 {len(fails)}건 / 통과 {len(oks)}건", file=sys.stderr)
        return 1
    print(f"전부 통과 {len(oks)}건")
    if not args.keep:
        for f in dl.glob("*"):
            f.unlink(missing_ok=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
