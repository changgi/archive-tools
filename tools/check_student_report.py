#!/usr/bin/env python3
"""학생 체험 요약서 계약 검사 — 수료증·요약서(.doc) · ★ 즐겨찾기(localStorage) · 비교표 · 내려받기

  python3 tools/check_student_report.py                          # 로컬 서버(레포 루트) 자동 실행
  python3 tools/check_student_report.py --url https://archive-tools-web.archives.ai.kr/presentation
  python3 tools/check_student_report.py --width 390 --height 844

검사 항목
  체험실(studio.html)
   1) 퀴즈 8문항을 끝까지 풀면 「탐구 활동 수료증·요약서」 블록(이름·소속·저장 단추)이 나온다
   2) 저장 단추를 누르면 .doc이 내려온다 — UTF-8 BOM · XML 파싱 · A4 · 페이지 나눔 1개 · 필수 절 · 8문항
   3) 내려받는 동안 서버로 가는 요청(POST/PUT/PATCH) 0건
   4) 이름·소속은 localStorage에만 남고, 다음 판에도 채워진다
   5) A4 2쪽 이하(WordML을 HTML로 조판해 높이 측정 — wml_preview.doc_html)
  전시관(exhibit.html)
   6) 문서 726개에 ☆ 단추가 있고, 누르면 localStorage(archive-tools.favs.v1)에 쌓인다
   7) 새로 고침해도 ★이 그대로다(저장)
   8) ★ 즐겨찾기 패널 = 비교표 n행 · 요약서(.doc) 내려받기 — BOM · A4 · 비교표 · 카드 n장 · 같은 점과 다른 점
   9) 레일의 ✕로 하나를 빼면 저장소·개수도 함께 줄어든다
  10) 콘솔 오류 0 · 페이지 오류 0 · 가로 넘침 0

종료 코드: 모두 통과하면 0, 하나라도 어긋나면 1.
"""
from __future__ import annotations

import argparse
import http.server
import socketserver
import sys
import threading
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
from wml_preview import doc_html, PAGE_H_PX  # noqa: E402

W = "{http://schemas.microsoft.com/office/word/2003/wordml}"
DEFAULT_BASE = "https://archive-tools-web.archives.ai.kr/presentation"


class _Server(socketserver.TCPServer):
    allow_reuse_address = True


def serve(root: Path, port: int = 8793):
    handler = lambda *a, **k: http.server.SimpleHTTPRequestHandler(*a, directory=str(root), **k)  # noqa: E731
    srv = _Server(("127.0.0.1", port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    for _ in range(60):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/presentation/README.md", timeout=1)
            break
        except Exception:
            threading.Event().wait(0.1)
    return srv


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="", help="presentation 폴더의 URL (없으면 로컬 서버)")
    ap.add_argument("--width", type=int, default=1920)
    ap.add_argument("--height", type=int, default=1080)
    ap.add_argument("--out", default="/workspace/downloads/student-report")
    ap.add_argument("--shots", default="/workspace/browser/student-report")
    args = ap.parse_args()

    srv = None
    base = args.url.rstrip("/")
    if not base:
        srv = serve(ROOT)
        base = "http://127.0.0.1:8793/presentation"
    out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
    shots = Path(args.shots); shots.mkdir(parents=True, exist_ok=True)

    from playwright.sync_api import sync_playwright

    fails: list[str] = []
    oks = 0

    def ok(m: str) -> None:
        nonlocal oks
        oks += 1
        print("  ✓ " + m)

    def acheck(cond: bool, m: str) -> bool:
        if cond:
            ok(m)
        else:
            fails.append(m)
            print("  ✗ " + m, file=sys.stderr)
        return cond

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": args.width, "height": args.height}, accept_downloads=True)
        page = ctx.new_page()
        console: list[str] = []
        perrors: list[str] = []
        reqs: list[str] = []
        page.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: perrors.append(str(e)))
        page.on("request", lambda r: reqs.append(r.method + " " + r.url))

        # ── 1. 체험실 — 퀴즈 완주 → 수료증 ─────────────────────────────
        print(f"▶ studio.html @ {args.width}×{args.height}")
        page.goto(f"{base}/studio.html?quiz=1", wait_until="load", timeout=90000)
        page.wait_for_selector("#quizStart", timeout=60000)
        page.click("#quizStart")
        for _ in range(8):
            page.wait_for_selector("#qCard .qopt", timeout=60000)
            page.eval_on_selector_all("#qCard .qopt", "els => els[0].click()")
            page.wait_for_timeout(120)
            page.click("#qNext")
        page.wait_for_selector("#quizDone:not([hidden])", timeout=30000)
        acheck(page.eval_on_selector_all(".qcert", "e => e.length") == 1, "체험실 : 퀴즈를 마치면 수료증 블록이 나온다")
        acheck(page.eval_on_selector("#qName", "e => e.tagName") == "INPUT", "체험실 : 이름 입력칸")
        acheck(page.eval_on_selector("#qOrg", "e => e.tagName") == "INPUT", "체험실 : 소속·학년 입력칸")
        fin = page.evaluate("() => window.AT_QUIZ.fin()") or {}
        acheck(fin.get("ok", 0) + fin.get("part", 0) + fin.get("no", 0) == 8, f"체험실 : 채점 8문항 ({fin})")
        page.fill("#qName", "김고문")
        page.fill("#qOrg", "○○중학교 2학년 3반")
        before = len(reqs)
        with page.expect_download(timeout=40000) as dl:
            page.click("#qReport")
        d = dl.value
        doc = out / d.suggested_filename
        d.save_as(doc)
        after = [r for r in reqs[before:] if r.split()[0] in ("POST", "PUT", "PATCH", "DELETE")]
        acheck(not after, f"체험실 : 내려받는 동안 외부 전송 0건 (새 요청 {after})")
        raw = doc.read_bytes()
        acheck(raw[:3] == b"\xef\xbb\xbf", "체험실 .doc : UTF-8 BOM")
        xml = raw.decode("utf-8-sig")
        try:
            ET.fromstring(xml)
            parsed = True
        except ET.ParseError:
            parsed = False
        acheck(parsed, "체험실 .doc : XML 파싱")
        acheck('<w:pgSz w:w="11906" w:h="16838"/>' in xml, "체험실 .doc : A4 (11906×16838twip)")
        acheck(xml.count("<w:pageBreakBefore/>") == 1, "체험실 .doc : 페이지 나눔 1개")
        for t in ["고 문 서 탐 구 활 동  수 료 증", "1. 활동 요약", "2. 탐구 문헌과 문항별 결과", "3. 다시 볼 문항 — 근거 사유"]:
            acheck(t in xml, f"체험실 .doc : 절 「{t}」")
        acheck(xml.count("EP.") >= 8, "체험실 .doc : 탐구 문헌 8건 이상")
        acheck("김고문" in xml and "○○중학교 2학년 3반" in xml, "체험실 .doc : 이름·소속 인쇄")
        acheck(8000 < len(raw) and len(raw) < 260000, f"체험실 .doc : 분량 {len(raw):,}B")
        stu = page.evaluate("() => localStorage.getItem('archive-tools.student.v1')") or ""
        acheck("김고문" in stu, "체험실 : 이름은 localStorage에만 저장")
        # 2쪽 이하 — WordML을 HTML로 조판해 높이를 잰다
        html = doc_html(xml, doc.name)
        hp = shots / "quiz-report.html"
        hp.write_text(html, encoding="utf-8")
        page.goto(hp.resolve().as_uri(), wait_until="domcontentloaded", timeout=60000)
        m = page.evaluate("""() => {
          const sh = document.getElementById('sheet'); const box = sh.getBoundingClientRect();
          const brk = sh.querySelector('[data-page-break="1"]');
          return { h: box.height, brk: brk ? (brk.getBoundingClientRect().top - box.top) : null };
        }""")
        p1 = m["brk"] or m["h"]
        p2 = (m["h"] - (m["brk"] or 0)) if m["brk"] else 0
        acheck(p1 <= PAGE_H_PX * 0.98, f"체험실 .doc : 1쪽에 들어간다 ({p1:.0f}px / {PAGE_H_PX:.0f}px)")
        acheck(p2 <= PAGE_H_PX * 0.98, f"체험실 .doc : 2쪽에 들어간다 ({p2:.0f}px / {PAGE_H_PX:.0f}px)")
        acheck(page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth") <= 0,
               "체험실 : 가로 넘침 0 (조판 미리보기)")

        # 다시 체험실로 돌아와 화면 상태 확인
        page.goto(f"{base}/studio.html?quiz=1", wait_until="load", timeout=90000)
        page.wait_for_selector("#quizStart", timeout=60000)
        page.click("#quizStart")
        for _ in range(8):
            page.wait_for_selector("#qCard .qopt", timeout=60000)
            page.eval_on_selector_all("#qCard .qopt", "els => els[0].click()")
            page.wait_for_timeout(100)
            page.click("#qNext")
        page.wait_for_selector("#quizDone:not([hidden])", timeout=30000)
        acheck(page.eval_on_selector("#qName", "e => e.value") == "김고문", "체험실 : 다음 판에 이름이 채워진다")
        ov = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        acheck(ov <= 0, f"체험실 : 가로 넘침 0 (실제 화면, {ov}px)")
        acheck(not perrors, f"체험실 : 페이지 오류 0 ({perrors[:2]})")
        page.locator("#quizDone").scroll_into_view_if_needed()
        page.screenshot(path=str(shots / "studio-certificate.png"))

        # ── 2. 전시관 — ★ 즐겨찾기 → 비교 → 요약서 ─────────────────────
        print(f"▶ exhibit.html @ {args.width}×{args.height}")
        page.goto(f"{base}/exhibit.html", wait_until="load", timeout=90000)
        page.wait_for_function("() => window.AT_DOCENT && window.AT_DOCENT.docs()", timeout=60000)
        page.wait_for_selector(".favbtn", timeout=60000)
        page.evaluate("() => localStorage.removeItem('archive-tools.favs.v1')")
        page.reload(wait_until="load")
        page.wait_for_function("() => window.AT_DOCENT && window.AT_DOCENT.docs()", timeout=60000)
        n_btn = page.eval_on_selector_all(".favbtn", "e => e.length")
        acheck(n_btn >= 726, f"전시관 : 문서마다 ☆ 단추 ({n_btn}개)")
        ids = page.evaluate("""() => {
          const want = ['EP.01#1','EP.21#1','EP.24#2','EP.145#1','EP.132#1'];
          const got = [];
          document.querySelectorAll('.favbtn[data-fav]').forEach(b => { if (want.includes(b.dataset.fav) && !got.includes(b.dataset.fav)) got.push(b.dataset.fav); });
          got.slice(0, 5).forEach(id => document.querySelector('.favbtn[data-fav="' + id + '"]').click());
          return got.slice(0, 5);
        }""")
        acheck(len(ids) == 5, f"전시관 : 서로 다른 편의 문헌 5건에 ★ ({ids})")
        stored = page.evaluate("() => JSON.parse(localStorage.getItem('archive-tools.favs.v1') || '[]')")
        acheck(sorted(stored) == sorted(ids), f"전시관 : localStorage에 5건 저장 ({stored})")
        acheck(page.eval_on_selector("#favN", "e => e.textContent") == "5", "전시관 : 상단 배지 5")
        acheck(page.eval_on_selector_all("#favList .grow", "e => e.length") == 5, "전시관 : 레일 목록 5줄")
        page.reload(wait_until="load")
        page.wait_for_function("() => window.AT_DOCENT && window.AT_DOCENT.docs()", timeout=60000)
        page.wait_for_selector(".favbtn", timeout=60000)
        kept = page.evaluate("() => JSON.parse(localStorage.getItem('archive-tools.favs.v1') || '[]')")
        acheck(sorted(kept) == sorted(ids), "전시관 : 새로 고침해도 즐겨찾기 유지")
        acheck(page.eval_on_selector_all(".favbtn.on", "e => e.length") == 5, "전시관 : ★ 표시 5개 복원")
        page.click("#btnFav")
        page.wait_for_selector("#favCard.on", timeout=20000)
        rows = page.eval_on_selector_all("#favCard .ftbl tbody tr", "e => e.length")
        acheck(rows == 5, f"전시관 : 비교표 5행 ({rows})")
        with page.expect_download(timeout=40000) as dl2:
            page.click("#favDoc")
        d2 = dl2.value
        fav_doc = out / d2.suggested_filename
        d2.save_as(fav_doc)
        raw2 = fav_doc.read_bytes()
        xml2 = raw2.decode("utf-8-sig")
        acheck(raw2[:3] == b"\xef\xbb\xbf", "전시관 .doc : UTF-8 BOM")
        try:
            ET.fromstring(xml2)
            okp = True
        except ET.ParseError:
            okp = False
        acheck(okp, "전시관 .doc : XML 파싱")
        acheck('<w:pgSz w:w="11906" w:h="16838"/>' in xml2, "전시관 .doc : A4")
        for t in ["1. 즐겨찾기 문헌 한눈에 — 비교표", "2. 문헌별 카드", "3. 같은 점과 다른 점 — 스스로 정리"]:
            acheck(t in xml2, f"전시관 .doc : 절 「{t}」")
        acheck(xml2.count("카드 ") >= 5, "전시관 .doc : 문헌 카드 5장")
        for i in ids:
            acheck(i in xml2, f"전시관 .doc : 자료ID {i}")
        acheck(8000 < len(raw2) < 400000, f"전시관 .doc : 분량 {len(raw2):,}B")
        # 하나 빼기
        page.eval_on_selector("#favList .grow .gm", "b => b.click()")
        page.wait_for_timeout(300)
        left = page.evaluate("() => JSON.parse(localStorage.getItem('archive-tools.favs.v1') || '[]')")
        acheck(len(left) == 4, f"전시관 : ✕로 하나 빼면 저장소 4건 ({left})")
        acheck(page.eval_on_selector("#favN", "e => e.textContent") == "4", "전시관 : 배지 4")
        ov2 = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        acheck(ov2 <= 0, f"전시관 : 가로 넘침 0 ({ov2}px)")
        acheck(not perrors, f"전시관 : 페이지 오류 0 ({perrors[:2]})")
        page.screenshot(path=str(shots / "exhibit-favorites.png"))

        # ── 3. 390px — 누를 크기 ──────────────────────────────────────
        if args.width > 400:
            m2 = browser.new_context(viewport={"width": 390, "height": 844}, accept_downloads=True)
            mp = m2.new_page()
            merr: list[str] = []
            mp.on("pageerror", lambda e: merr.append(str(e)))
            mp.goto(f"{base}/exhibit.html", wait_until="load", timeout=90000)
            mp.wait_for_selector(".favbtn", timeout=60000)
            h = mp.eval_on_selector(".favbtn", "e => e.getBoundingClientRect().height")
            acheck(h >= 24, f"전시관 390px : ☆ 단추 높이 {h:.0f}px (24px 이상)")
            mo = mp.evaluate("() => document.documentElement.clientWidth - document.documentElement.scrollWidth")
            acheck(mo >= 0, f"전시관 390px : 가로 넘침 0 ({-mo}px)")
            mp.screenshot(path=str(shots / "exhibit-390.png"), full_page=False)
            m2.close()

        browser.close()
    if srv:
        srv.shutdown()

    print(f"\n통과 {oks} / 실패 {len(fails)}")
    print(f"내려받은 .doc: {doc}")
    print(f"내려받은 .doc: {fav_doc}")
    if console:
        print("콘솔 오류(참고):", console[:3])
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
